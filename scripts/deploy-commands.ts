import { REST, Routes } from 'discord.js';
import { assertRuntimeEnv, env } from '../src/config/env.js';
import { commands } from '../src/generated/registry.js';

interface Registered {
  name: string;
}

/**
 * Register every command with Discord. `--guild <id>` targets one guild (instant),
 * `--global` forces global registration even when DEV_GUILD_ID is set, `--clear`
 * wipes the scope first so removed commands disappear from the picker, and `--force`
 * re-pushes all of them even when Discord already looks up to date.
 */
async function main(): Promise<void> {
  assertRuntimeEnv();

  const argv = process.argv.slice(2);
  const guildIndex = argv.indexOf('--guild');
  const explicitGuild = guildIndex >= 0 ? argv[guildIndex + 1] : undefined;
  const scope = argv.includes('--global') ? undefined : (explicitGuild ?? env.DEV_GUILD_ID);
  const body = commands.map((command) => command.data.toJSON());
  const names = body.map((command) => command.name).sort();
  const route = scope
    ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, scope)
    : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
  const rest = new REST().setToken(env.DISCORD_TOKEN);

  const forced = argv.includes('--force');
  console.log(
    `deploying ${body.length} commands ${scope ? `to guild ${scope}` : 'globally'}${forced ? ' (forced)' : ''}`,
  );
  if (argv.includes('--clear')) {
    await rest.put(route, { body: [] });
    console.log('cleared the existing command list');
  }

  await rest.put(route, { body });

  const registered = (await rest.get(route)) as Registered[];
  const registeredNames = registered.map((item) => item.name).sort();
  console.log(`registered ${registeredNames.length} commands: ${registeredNames.join(' ')}`);

  // The PUT above replaces the whole list, so anything stale is already gone from Discord.
  const stale = registeredNames.filter((name) => !names.includes(name));
  if (stale.length > 0) console.log(`dropped ${stale.length} stale commands: ${stale.join(' ')}`);

  const missing = names.filter((name) => !registeredNames.includes(name));
  if (missing.length > 0) {
    console.error(`missing after deploy: ${missing.join(' ')}`);
    process.exitCode = 1;
    return;
  }
  console.log('all commands registered — reload Discord (Ctrl+R) to see them');
}

main().catch((err: unknown) => {
  console.error('command deployment failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
