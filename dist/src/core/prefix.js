import { MessageFlags } from 'discord.js';
import { UserError } from '../types/errors.js';
import { getConfig } from '../db/repositories/guildConfigRepo.js';
import { t } from './i18n.js';
import { logger } from './logger.js';
import { card } from '../ui/cv2.js';
import { emo } from '../ui/emoji.js';
import { Colors } from '../ui/theme.js';
/** Errors and hints are noise in a busy channel, so they clean themselves up. */ export const NOTICE_TTL_MS = 10_000;
const OPTION = {
    SUB_COMMAND: 1,
    SUB_COMMAND_GROUP: 2,
    STRING: 3,
    INTEGER: 4,
    BOOLEAN: 5,
    USER: 6,
    CHANNEL: 7,
    ROLE: 8,
    NUMBER: 10
};
/** Shell-like split: `"two words"` and `'x'` stay together. */ export function tokenize(input) {
    const tokens = [];
    let current = '';
    let quote = null;
    for (const char of input){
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
export function parsePrefix(content, prefix) {
    if (!prefix) return null;
    const trimmed = content.trimStart();
    if (trimmed.length <= prefix.length) return null;
    if (trimmed.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return null;
    const rest = trimmed.slice(prefix.length).trim();
    if (!rest) return null;
    const tokens = tokenize(rest);
    const name = tokens.shift();
    return name ? {
        name: name.toLowerCase(),
        args: tokens
    } : null;
}
const ALIEN_PREFIX = /^[!?.,;:$>#~\-+*/]/;
/**
 * Detects `!balance` style messages when the guild prefix is something else, so the bot can
 * answer with the real prefix instead of staying silent.
 */ export function wrongPrefixCommand(content, prefix) {
    const trimmed = content.trimStart();
    if (!ALIEN_PREFIX.test(trimmed)) return null;
    if (trimmed.toLowerCase().startsWith(prefix.toLowerCase())) return null;
    const token = trimmed.split(/\s+/)[0] ?? '';
    const name = token.replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase();
    return name || null;
}
const TRUTHY = new Set([
    'true',
    'yes',
    'y',
    '1',
    'on',
    'bat',
    'co',
    'có'
]);
const FALSY = new Set([
    'false',
    'no',
    'n',
    '0',
    'off',
    'khong',
    'không'
]);
function snowflake(raw, pattern) {
    const match = raw.match(pattern) ?? raw.match(/^(\d{5,25})$/);
    return match?.[1] ?? null;
}
export class PrefixOptions {
    values = new Map();
    subcommand = null;
    group = null;
    set(name, value) {
        this.values.set(name, value);
    }
    setSubcommand(name) {
        this.subcommand = name;
    }
    setGroup(name) {
        this.group = name;
    }
    getSubcommand(required = true) {
        if (!this.subcommand && required) throw new UserError('prefix.error.missingSubcommand');
        return this.subcommand ?? '';
    }
    getSubcommandGroup(required = false) {
        if (!this.group && required) throw new UserError('prefix.error.missingSubcommand');
        return this.group;
    }
    getString(name, required = false) {
        const value = this.values.get(name);
        if (typeof value === 'string') return value;
        if (required) throw new UserError('prefix.error.missingOption', {
            option: name
        });
        return null;
    }
    getInteger(name, required = false) {
        const value = this.values.get(name);
        if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
        if (required) throw new UserError('prefix.error.missingOption', {
            option: name
        });
        return null;
    }
    getNumber(name, required = false) {
        return this.getInteger(name, required);
    }
    getBoolean(name, required = false) {
        const value = this.values.get(name);
        if (typeof value === 'boolean') return value;
        if (required) throw new UserError('prefix.error.missingOption', {
            option: name
        });
        return null;
    }
    getUser(name, required = false) {
        return this.as(name, 'object', required);
    }
    getMember(name, required = false) {
        return this.as(name, 'object', required);
    }
    getChannel(name, required = false) {
        return this.as(name, 'object', required);
    }
    getRole(name, required = false) {
        return this.as(name, 'object', required);
    }
    as(name, kind, required) {
        void kind;
        const value = this.values.get(name);
        if (value && typeof value === 'object') return value;
        if (required) throw new UserError('prefix.error.missingOption', {
            option: name
        });
        return null;
    }
}
async function resolveOne(option, raw, message) {
    switch(option.type){
        case OPTION.STRING:
            return raw;
        case OPTION.INTEGER:
            {
                const parsed = Number(raw.replace(/[,._]/g, ''));
                if (!Number.isFinite(parsed)) throw new UserError('prefix.error.notNumber', {
                    option: option.name
                });
                return Math.trunc(parsed);
            }
        case OPTION.NUMBER:
            {
                const parsed = Number(raw.replace(/,/g, '.'));
                if (!Number.isFinite(parsed)) throw new UserError('prefix.error.notNumber', {
                    option: option.name
                });
                return parsed;
            }
        case OPTION.BOOLEAN:
            {
                const lowered = raw.toLowerCase();
                if (TRUTHY.has(lowered)) return true;
                if (FALSY.has(lowered)) return false;
                throw new UserError('prefix.error.notBoolean', {
                    option: option.name
                });
            }
        case OPTION.USER:
            {
                const id = snowflake(raw, /^<@!?(\d+)>$/);
                const guild = message.guild;
                const cached = id ? guild.members.cache.get(id) : null;
                const member = cached ?? (id ? await guild.members.fetch(id).catch(()=>null) : null);
                if (!member) throw new UserError('prefix.error.notUser', {
                    option: option.name
                });
                return member;
            }
        case OPTION.CHANNEL:
            {
                const id = snowflake(raw, /^<#(\d+)>$/);
                const guild = message.guild;
                const cached = id ? guild.channels.cache.get(id) : null;
                const channel = cached ?? (id ? await guild.channels.fetch(id).catch(()=>null) : null);
                if (!channel) throw new UserError('prefix.error.notChannel', {
                    option: option.name
                });
                return channel;
            }
        case OPTION.ROLE:
            {
                const id = snowflake(raw, /^<@&(\d+)>$/);
                const guild = message.guild;
                const cached = id ? guild.roles.cache.get(id) : null;
                const role = cached ?? (id ? await guild.roles.fetch(id).catch(()=>null) : null);
                if (!role) throw new UserError('prefix.error.notRole', {
                    option: option.name
                });
                return role;
            }
        default:
            return raw;
    }
}
/** Maps positional tokens onto the command's declared options. */ export async function resolveOptions(options, tokens, message) {
    const result = new PrefixOptions();
    const queue = [
        ...tokens
    ];
    let declared = options ?? [];
    const head = declared[0];
    if (head && (head.type === OPTION.SUB_COMMAND || head.type === OPTION.SUB_COMMAND_GROUP)) {
        const name = queue.shift()?.toLowerCase();
        const match = declared.find((option)=>option.name === name);
        if (!match) throw new UserError('prefix.error.missingSubcommand');
        if (match.type === OPTION.SUB_COMMAND_GROUP) {
            result.setGroup(match.name);
            declared = match.options ?? [];
            const subName = queue.shift()?.toLowerCase();
            const sub = declared.find((option)=>option.name === subName);
            if (!sub) throw new UserError('prefix.error.missingSubcommand');
            result.setSubcommand(sub.name);
            declared = sub.options ?? [];
        } else {
            result.setSubcommand(match.name);
            declared = match.options ?? [];
        }
    }
    for (const option of declared){
        const raw = queue.shift();
        if (raw === undefined) {
            if (option.required) throw new UserError('prefix.error.missingOption', {
                option: option.name
            });
            continue;
        }
        result.set(option.name, await resolveOne(option, raw, message));
    }
    return result;
}
/** Drops interaction-only flags (ephemeral) so a message channel accepts the payload. */ function channelSafe(payload) {
    const next = {
        ...payload
    };
    const flags = next.flags;
    if (Array.isArray(flags)) {
        const kept = flags.filter((flag)=>flag !== MessageFlags.Ephemeral);
        if (kept.length) next.flags = kept.reduce((acc, flag)=>acc | flag, 0);
        else delete next.flags;
    } else if (typeof flags === 'number' && (flags & MessageFlags.Ephemeral) !== 0) {
        const masked = flags & ~MessageFlags.Ephemeral;
        if (masked) next.flags = masked;
        else delete next.flags;
    }
    delete next.ephemeral;
    return next;
}
/** Message-backed stand-in for a slash interaction so one handler serves both paths. */ export class PrefixInteraction {
    commandName;
    options;
    user;
    member;
    guild;
    guildId;
    channel;
    channelId;
    client;
    createdTimestamp;
    memberPermissions;
    replied = false;
    deferred = false;
    sent = null;
    constructor(message, commandName, options){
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
    /** A message cannot show a loading state, so show the typing indicator instead. */ async deferReply() {
        this.deferred = true;
        const channel = this.channel;
        if (!channel.isSendable?.() || !channel.sendTyping) return;
        void channel.sendTyping().catch(()=>null);
    }
    /** First payload becomes the reply, later ones edit it so animations keep one message. */ async deliver(payload) {
        if (!this.channel.isSendable()) {
            logger.warn({
                command: this.commandName,
                channelId: this.channelId
            }, 'prefix reply dropped: channel not sendable');
            return;
        }
        const body = channelSafe(payload);
        if (this.sent) {
            await this.sent.edit(body);
            return;
        }
        this.sent = await this.channel.send(body);
    }
    async editReply(payload) {
        await this.deliver(payload);
    }
    async reply(payload) {
        this.replied = true;
        await this.deliver(payload);
    }
    async followUp(payload) {
        if (this.channel.isSendable()) await this.channel.send(channelSafe(payload));
    }
    async deleteReply() {
        await this.sent?.delete().catch(()=>null);
        this.sent = null;
    }
    /** Removes the reply later; used for errors so a spam of typos does not pile up. */ deleteAfter(ms = NOTICE_TTL_MS) {
        if (this.sent) deleteLater(this.sent, ms);
    }
}
function deleteLater(message, ms = NOTICE_TTL_MS) {
    setTimeout(()=>void message.delete().catch(()=>null), ms).unref?.();
}
function notice(locale, body, color = Colors.error) {
    return card({
        title: `${emo('warning')} ${t(locale, 'common.error.title')}`,
        lines: [
            body
        ],
        color
    });
}
/** Runs a slash command handler from a `k`-prefixed message. */ export async function runPrefixCommand(message, ctx) {
    const { command, args, prefix } = ctx;
    const locale = ctx.locale ?? (await getConfig(message.guildId)).locale;
    const client = message.client;
    const cooldown = command.cooldownSeconds ?? 3;
    const remaining = client.cooldowns.hit(message.author.id, command.data.name, cooldown);
    if (remaining > 0) {
        if (message.channel.isSendable()) {
            const sent = await message.channel.send(notice(locale, t(locale, 'common.error.cooldown', {
                seconds: remaining
            }), Colors.mod));
            deleteLater(sent);
        }
        return;
    }
    let options;
    try {
        const json = command.data.toJSON();
        options = await resolveOptions(json.options, args, message);
    } catch (err) {
        if (err instanceof UserError) {
            client.cooldowns.clear(message.author.id, command.data.name);
            if (message.channel.isSendable()) {
                const sent = await message.channel.send(notice(locale, t(locale, err.localeKey, err.vars)));
                deleteLater(sent);
            }
            return;
        }
        throw err;
    }
    const interaction = new PrefixInteraction(message, command.data.name, options);
    const started = Date.now();
    const watchdog = setTimeout(()=>{
        logger.warn({
            command: command.data.name,
            guildId: message.guildId,
            ms: Date.now() - started
        }, 'prefix command still running, the member is waiting');
    }, 5000);
    watchdog.unref?.();
    try {
        await command.execute(interaction);
    } catch (err) {
        if (err instanceof UserError) {
            client.cooldowns.clear(message.author.id, command.data.name);
            await interaction.editReply(notice(locale, t(locale, err.localeKey, err.vars)));
            interaction.deleteAfter();
            return;
        }
        logger.error({
            err,
            command: command.data.name,
            guildId: message.guildId,
            userId: message.author.id,
            prefix
        }, 'prefix command failed');
        await interaction.editReply(notice(locale, t(locale, 'common.error.generic')));
        interaction.deleteAfter();
    } finally{
        clearTimeout(watchdog);
    }
}
