import { type Message, type Role, MessageFlags } from 'discord.js';
import type { Command } from '../types/index.js';
import { UserError } from '../types/errors.js';
import type { Locale } from '../config/defaults.js';
import { getConfig } from '../db/repositories/guildConfigRepo.js';
import { t } from './i18n.js';
import { logger } from './logger.js';
import { card } from '../ui/cv2.js';
import { emo } from '../ui/emoji.js';
import { Colors } from '../ui/theme.js';

/** Errors and hints are noise in a busy channel, so they clean themselves up. */
export const NOTICE_TTL_MS = 10_000;

const OPTION = {
  SUB_COMMAND: 1,
  SUB_COMMAND_GROUP: 2,
  STRING: 3,
  INTEGER: 4,
  BOOLEAN: 5,
  USER: 6,
  CHANNEL: 7,
  ROLE: 8,
  NUMBER: 10,
} as const;

export interface JsonOption {
  name: string;
  type: number;
  required?: boolean;
  options?: JsonOption[];
}

/** Shell-like split: `"two words"` and `'x'` stay together. */
export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (const char of input) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) tokens.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current) tokens.push(current);
  return tokens;
}

export function parsePrefix(content: string, prefix: string): { name: string; args: string[] } | null {
  if (!prefix) return null;
  const trimmed = content.trimStart();
  if (trimmed.length <= prefix.length) return null;
  if (trimmed.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return null;
  const rest = trimmed.slice(prefix.length).trim();
  if (!rest) return null;
  const tokens = tokenize(rest);
  const name = tokens.shift();
  return name ? { name: name.toLowerCase(), args: tokens } : null;
}

const ALIEN_PREFIX = /^[!?.,;:$>#~\-+*/]/;

/**
 * Detects `!balance` style messages when the guild prefix is something else, so the bot can
 * answer with the real prefix instead of staying silent.
 */
export function wrongPrefixCommand(content: string, prefix: string): string | null {
  const trimmed = content.trimStart();
  if (!ALIEN_PREFIX.test(trimmed)) return null;
  if (trimmed.toLowerCase().startsWith(prefix.toLowerCase())) return null;
  const token = trimmed.split(/\s+/)[0] ?? '';
  const name = token.replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase();
  return name || null;
}

const TRUTHY = new Set(['true', 'yes', 'y', '1', 'on', 'bat', 'co', 'có']);
const FALSY = new Set(['false', 'no', 'n', '0', 'off', 'khong', 'không']);

function snowflake(raw: string, pattern: RegExp): string | null {
  const match = raw.match(pattern) ?? raw.match(/^(\d{5,25})$/);
  return match?.[1] ?? null;
}

export class PrefixOptions {
  private readonly values = new Map<string, unknown>();
  private subcommand: string | null = null;
  private group: string | null = null;

  set(name: string, value: unknown): void {
    this.values.set(name, value);
  }

  setSubcommand(name: string): void {
    this.subcommand = name;
  }

  setGroup(name: string): void {
    this.group = name;
  }

  getSubcommand(required = true): string {
    if (!this.subcommand && required) throw new UserError('prefix.error.missingSubcommand');
    return this.subcommand ?? '';
  }

  getSubcommandGroup(required = false): string | null {
    if (!this.group && required) throw new UserError('prefix.error.missingSubcommand');
    return this.group;
  }

  getString(name: string, required = false): string | null {
    const value = this.values.get(name);
    if (typeof value === 'string') return value;
    if (required) throw new UserError('prefix.error.missingOption', { option: name });
    return null;
  }

  getInteger(name: string, required = false): number | null {
    const value = this.values.get(name);
    if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
    if (required) throw new UserError('prefix.error.missingOption', { option: name });
    return null;
  }

  getNumber(name: string, required = false): number | null {
    return this.getInteger(name, required);
  }

  getBoolean(name: string, required = false): boolean | null {
    const value = this.values.get(name);
    if (typeof value === 'boolean') return value;
    if (required) throw new UserError('prefix.error.missingOption', { option: name });
    return null;
  }

  getUser(name: string, required = false): { id: string } | null {
    return this.as(name, 'object', required);
  }

  getMember(name: string, required = false): unknown {
    return this.as(name, 'object', required);
  }

  getChannel(name: string, required = false): unknown {
    return this.as(name, 'object', required);
  }

  getRole(name: string, required = false): Role | null {
    return this.as(name, 'object', required) as Role | null;
  }

  private as(name: string, kind: 'object', required: boolean): never | null {
    void kind;
    const value = this.values.get(name);
    if (value && typeof value === 'object') return value as never;
    if (required) throw new UserError('prefix.error.missingOption', { option: name });
    return null;
  }
}

async function resolveOne(
  option: JsonOption,
  raw: string,
  message: Message<true>,
): Promise<unknown> {
  switch (option.type) {
    case OPTION.STRING:
      return raw;
    case OPTION.INTEGER: {
      const parsed = Number(raw.replace(/[,._]/g, ''));
      if (!Number.isFinite(parsed)) throw new UserError('prefix.error.notNumber', { option: option.name });
      return Math.trunc(parsed);
    }
    case OPTION.NUMBER: {
      const parsed = Number(raw.replace(/,/g, '.'));
      if (!Number.isFinite(parsed)) throw new UserError('prefix.error.notNumber', { option: option.name });
      return parsed;
    }
    case OPTION.BOOLEAN: {
      const lowered = raw.toLowerCase();
      if (TRUTHY.has(lowered)) return true;
      if (FALSY.has(lowered)) return false;
      throw new UserError('prefix.error.notBoolean', { option: option.name });
    }
    case OPTION.USER: {
      const id = snowflake(raw, /^<@!?(\d+)>$/);
      const guild = message.guild as unknown as {
        members: { cache: { get(key: string): unknown }; fetch(key: string): Promise<unknown> };
      };
      const cached = id ? (guild.members.cache.get(id) as never) : null;
      const member = cached ?? (id ? await guild.members.fetch(id).catch(() => null) : null);
      if (!member) throw new UserError('prefix.error.notUser', { option: option.name });
      return member;
    }
    case OPTION.CHANNEL: {
      const id = snowflake(raw, /^<#(\d+)>$/);
      const guild = message.guild as unknown as {
        channels: { cache: { get(key: string): unknown }; fetch(key: string): Promise<unknown> };
      };
      const cached = id ? (guild.channels.cache.get(id) as never) : null;
      const channel = cached ?? (id ? await guild.channels.fetch(id).catch(() => null) : null);
      if (!channel) throw new UserError('prefix.error.notChannel', { option: option.name });
      return channel;
    }
    case OPTION.ROLE: {
      const id = snowflake(raw, /^<@&(\d+)>$/);
      const guild = message.guild as unknown as {
        roles: { cache: { get(key: string): unknown }; fetch(key: string): Promise<unknown> };
      };
      const cached = id ? (guild.roles.cache.get(id) as never) : null;
      const role = cached ?? (id ? await guild.roles.fetch(id).catch(() => null) : null);
      if (!role) throw new UserError('prefix.error.notRole', { option: option.name });
      return role;
    }
    default:
      return raw;
  }
}

/** Maps positional tokens onto the command's declared options. */
export async function resolveOptions(
  options: JsonOption[] | undefined,
  tokens: string[],
  message: Message<true>,
): Promise<PrefixOptions> {
  const result = new PrefixOptions();
  const queue = [...tokens];
  let declared = options ?? [];

  const head = declared[0];
  if (head && (head.type === OPTION.SUB_COMMAND || head.type === OPTION.SUB_COMMAND_GROUP)) {
    const name = queue.shift()?.toLowerCase();
    const match = declared.find((option) => option.name === name);
    if (!match) throw new UserError('prefix.error.missingSubcommand');
    if (match.type === OPTION.SUB_COMMAND_GROUP) {
      result.setGroup(match.name);
      declared = match.options ?? [];
      const subName = queue.shift()?.toLowerCase();
      const sub = declared.find((option) => option.name === subName);
      if (!sub) throw new UserError('prefix.error.missingSubcommand');
      result.setSubcommand(sub.name);
      declared = sub.options ?? [];
    } else {
      result.setSubcommand(match.name);
      declared = match.options ?? [];
    }
  }

  for (const option of declared) {
    const raw = queue.shift();
    if (raw === undefined) {
      if (option.required) throw new UserError('prefix.error.missingOption', { option: option.name });
      continue;
    }
    result.set(option.name, await resolveOne(option, raw, message));
  }

  return result;
}

type Payload = Record<string, unknown>;

/** Drops interaction-only flags (ephemeral) so a message channel accepts the payload. */
function channelSafe(payload: Payload): Payload {
  const next: Payload = { ...payload };
  const flags = next.flags;
  if (Array.isArray(flags)) {
    const kept = flags.filter((flag) => flag !== MessageFlags.Ephemeral);
    if (kept.length) next.flags = kept.reduce((acc: number, flag: number) => acc | flag, 0);
    else delete next.flags;
  } else if (typeof flags === 'number' && (flags & MessageFlags.Ephemeral) !== 0) {
    const masked = flags & ~MessageFlags.Ephemeral;
    if (masked) next.flags = masked;
    else delete next.flags;
  }
  delete next.ephemeral;
  return next;
}

/** Message-backed stand-in for a slash interaction so one handler serves both paths. */
export class PrefixInteraction {
  readonly commandName: string;
  readonly options: PrefixOptions;
  readonly user;
  readonly member;
  readonly guild;
  readonly guildId: string;
  readonly channel;
  readonly channelId: string;
  readonly client;
  readonly createdTimestamp: number;
  readonly memberPermissions;
  replied = false;
  deferred = false;
  private sent: Message<true> | null = null;

  constructor(message: Message<true>, commandName: string, options: PrefixOptions) {
    this.commandName = commandName;
    this.options = options;
    this.user = message.author;
    this.member = message.member;
    this.guild = message.guild;
    this.guildId = message.guildId;
    this.channel = message.channel;
    this.channelId = message.channelId;
    this.client = message.client;
    this.createdTimestamp = message.createdTimestamp;
    this.memberPermissions = message.member?.permissions ?? null;
  }

  /** A message cannot show a loading state, so show the typing indicator instead. */
  async deferReply(): Promise<void> {
    this.deferred = true;
    const channel = this.channel as { isSendable?: () => boolean; sendTyping?: () => Promise<unknown> };
    if (!channel.isSendable?.() || !channel.sendTyping) return;
    void channel.sendTyping().catch(() => null);
  }

  /** First payload becomes the reply, later ones edit it so animations keep one message. */
  private async deliver(payload: Payload): Promise<void> {
    if (!this.channel.isSendable()) {
      logger.warn({ command: this.commandName, channelId: this.channelId }, 'prefix reply dropped: channel not sendable');
      return;
    }
    const body = channelSafe(payload) as never;
    if (this.sent) {
      await this.sent.edit(body);
      return;
    }
    this.sent = (await this.channel.send(body)) as Message<true>;
  }

  async editReply(payload: Payload): Promise<void> {
    await this.deliver(payload);
  }

  async reply(payload: Payload): Promise<void> {
    this.replied = true;
    await this.deliver(payload);
  }

  async followUp(payload: Payload): Promise<void> {
    if (this.channel.isSendable()) await this.channel.send(channelSafe(payload) as never);
  }

  async deleteReply(): Promise<void> {
    await this.sent?.delete().catch(() => null);
    this.sent = null;
  }

  /** Removes the reply later; used for errors so a spam of typos does not pile up. */
  deleteAfter(ms = NOTICE_TTL_MS): void {
    if (this.sent) deleteLater(this.sent, ms);
  }
}

function deleteLater(message: { delete(): Promise<unknown> }, ms = NOTICE_TTL_MS): void {
  setTimeout(() => void message.delete().catch(() => null), ms).unref?.();
}

function notice(locale: Locale, body: string, color: number = Colors.error): Payload {
  return card({
    title: `${emo('warning')} ${t(locale, 'common.error.title')}`,
    lines: [body],
    color,
  }) as unknown as Payload;
}

export interface PrefixContext {
  command: Command;
  args: string[];
  prefix: string;
  locale?: Locale;
}

/** Runs a slash command handler from a `k`-prefixed message. */
export async function runPrefixCommand(message: Message<true>, ctx: PrefixContext): Promise<void> {
  const { command, args, prefix } = ctx;
  const locale = ctx.locale ?? (await getConfig(message.guildId)).locale;
  const client = message.client as typeof message.client & {
    cooldowns: { hit(userId: string, key: string, seconds: number): number; clear(userId: string, key: string): void };
  };

  const cooldown = command.cooldownSeconds ?? 3;
  const remaining = client.cooldowns.hit(message.author.id, command.data.name, cooldown);
  if (remaining > 0) {
    if (message.channel.isSendable()) {
      const sent = await message.channel.send(
        notice(locale, t(locale, 'common.error.cooldown', { seconds: remaining }), Colors.mod) as never,
      );
      deleteLater(sent);
    }
    return;
  }

  let options: PrefixOptions;
  try {
    const json = command.data.toJSON() as { options?: JsonOption[] };
    options = await resolveOptions(json.options, args, message);
  } catch (err) {
    if (err instanceof UserError) {
      client.cooldowns.clear(message.author.id, command.data.name);
      if (message.channel.isSendable()) {
        const sent = await message.channel.send(notice(locale, t(locale, err.localeKey, err.vars)) as never);
        deleteLater(sent);
      }
      return;
    }
    throw err;
  }

  const interaction = new PrefixInteraction(message, command.data.name, options);
  const started = Date.now();
  const watchdog = setTimeout(() => {
    logger.warn(
      { command: command.data.name, guildId: message.guildId, ms: Date.now() - started },
      'prefix command still running, the member is waiting',
    );
  }, 5000);
  watchdog.unref?.();

  try {
    await command.execute(interaction as never);
  } catch (err) {
    if (err instanceof UserError) {
      client.cooldowns.clear(message.author.id, command.data.name);
      await interaction.editReply(notice(locale, t(locale, err.localeKey, err.vars)));
      interaction.deleteAfter();
      return;
    }
    logger.error(
      { err, command: command.data.name, guildId: message.guildId, userId: message.author.id, prefix },
      'prefix command failed',
    );
    await interaction.editReply(notice(locale, t(locale, 'common.error.generic')));
    interaction.deleteAfter();
  } finally {
    clearTimeout(watchdog);
  }
}
