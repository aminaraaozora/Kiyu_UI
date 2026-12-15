import { REST, Routes, type Client } from 'discord.js';
import { env } from '../config/env.js';
import { commands } from '../generated/registry.js';
import { logger } from './logger.js';

export interface SyncPlan {
  deploy: boolean;
  missing: string[];
  stale: string[];
  /** Commands that exist on both sides but whose options or description differ. */
  changed: string[];
}

interface RawOption {
  name: string;
  description?: string;
  type: number;
  required?: boolean;
  choices?: { name: string }[];
  options?: RawOption[];
}

interface RawCommand {
  name: string;
  description?: string;
  options?: RawOption[];
}

function optionSignature(option: RawOption): string {
  const choices = (option.choices ?? []).map((choice) => choice.name).join('|');
  const nested = (option.options ?? []).map(optionSignature).join(',');
  return `${option.name}#${option.type}#${option.required ? 1 : 0}#${option.description ?? ''}#${choices}#${nested}`;
}

function commandSignature(command: RawCommand): string {
  const options = (command.options ?? []).map(optionSignature).join(',');
  return `${command.name}#${command.description ?? ''}#${options}`;
}

/**
 * Compare the local commands with what Discord has registered. Options matter as much as
 * names: adding an option to an existing command (for example a `file` upload) is invisible
 * in Discord until the command is re-registered.
 */
export function planSync(local: readonly RawCommand[], remote: readonly RawCommand[]): SyncPlan {
  const remoteByName = new Map(remote.map((command) => [command.name, command]));
  const localNames = new Set(local.map((command) => command.name));

  const missing = local.filter((command) => !remoteByName.has(command.name)).map((command) => command.name);
  const stale = remote.filter((command) => !localNames.has(command.name)).map((command) => command.name);
  const changed = local
    .filter((command) => {
      const match = remoteByName.get(command.name);
      return match ? commandSignature(match) !== commandSignature(command) : false;
    })
    .map((command) => command.name);

  return {
    deploy: missing.length > 0 || stale.length > 0 || changed.length > 0,
    missing,
    stale,
    changed,
  };
}

export interface SyncResult extends SyncPlan {
  scope: 'guild' | 'global';
  registered: number;
}

/**
 * Keep Discord's command picker in step with the code. Without this a new command such as
 * `/say` stays invisible until someone runs `deploy-commands` by hand.
 */
export async function syncCommands(_client: Client): Promise<SyncResult> {
  const body = commands.map((command) => command.data.toJSON());
  const route = env.DEV_GUILD_ID
    ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID)
    : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
  const scope = env.DEV_GUILD_ID ? 'guild' : 'global';
  const rest = new REST().setToken(env.DISCORD_TOKEN);

  const remote = (await rest.get(route)) as { name: string }[];
  const plan = planSync(body, remote);
  const forced = env.FORCE_COMMAND_SYNC;

  if (plan.deploy || forced) {
    await rest.put(route, { body });
    logger.info({ scope, count: body.length, forced, ...plan }, 'slash commands re-registered');
  }

  return { ...plan, scope, registered: body.length };
}
