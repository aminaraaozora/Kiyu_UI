import { describe, expect, it, vi } from 'vitest';
import {
  parsePrefix,
  PrefixOptions,
  resolveOptions,
  tokenize,
  wrongPrefixCommand,
} from '../../src/core/prefix.js';
import type { Message } from 'discord.js';

const fakeMessage = {} as Message<true>;

describe('tokenize', () => {
  it('splits on whitespace and keeps quoted phrases', () => {
    expect(tokenize('slots 100')).toEqual(['slots', '100']);
    expect(tokenize('say "xin chào cả nhà"')).toEqual(['say', 'xin chào cả nhà']);
    expect(tokenize("say 'a  b'")).toEqual(['say', 'a  b']);
  });
});

describe('parsePrefix', () => {
  it('matches only the configured prefix without a space', () => {
    expect(parsePrefix('k balance', 'k')).toEqual({ name: 'balance', args: [] });
    expect(parsePrefix('kbalance @me 5', 'k')).toEqual({ name: 'balance', args: ['@me', '5'] });
    expect(parsePrefix('k balance', 'k!')).toBeNull();
    expect(parsePrefix('!balance', 'k')).toBeNull();
    expect(parsePrefix('hello', 'k')).toBeNull();
    expect(parsePrefix('k', 'k')).toBeNull();
  });

  it('lowercases the command name', () => {
    expect(parsePrefix('k SLOTS 10', 'k')?.name).toBe('slots');
  });

  it('ignores the case of the prefix and leading spaces', () => {
    expect(parsePrefix('K balance', 'k')).toEqual({ name: 'balance', args: [] });
    expect(parsePrefix('  k balance', 'k')).toEqual({ name: 'balance', args: [] });
    expect(parsePrefix('k balance', 'K')).toEqual({ name: 'balance', args: [] });
  });
});

describe('resolveOptions', () => {
  const options = [
    { name: 'bet', type: 3, required: true },
    { name: 'times', type: 4 },
    { name: 'shout', type: 5 },
  ];

  it('maps positional tokens to declared options', async () => {
    const parsed = await resolveOptions(options, ['100', '3', 'yes'], fakeMessage);
    expect(parsed.getString('bet')).toBe('100');
    expect(parsed.getInteger('times')).toBe(3);
    expect(parsed.getBoolean('shout')).toBe(true);
  });

  it('throws a locale error when a required option is missing', async () => {
    await expect(resolveOptions(options, [], fakeMessage)).rejects.toMatchObject({
      localeKey: 'prefix.error.missingOption',
    });
  });

  it('throws when a number option is not numeric', async () => {
    await expect(resolveOptions(options, ['abc', 'x'], fakeMessage)).rejects.toMatchObject({
      localeKey: 'prefix.error.notNumber',
    });
  });

  it('reads subcommands before their options', async () => {
    const sub = [
      {
        name: 'add',
        type: 1,
        options: [{ name: 'amount', type: 4, required: true }],
      },
      { name: 'reset', type: 1 },
    ];
    const parsed = await resolveOptions(sub, ['add', '25'], fakeMessage);
    expect(parsed.getSubcommand()).toBe('add');
    expect(parsed.getInteger('amount')).toBe(25);
  });

  it('rejects unknown subcommands', async () => {
    await expect(
      resolveOptions([{ name: 'add', type: 1 }], ['nope'], fakeMessage),
    ).rejects.toMatchObject({ localeKey: 'prefix.error.missingSubcommand' });
  });

  it('returns null for optional options that were not supplied', () => {
    const empty = new PrefixOptions();
    expect(empty.getString('missing')).toBeNull();
    expect(empty.getInteger('missing')).toBeNull();
    expect(empty.getBoolean('missing')).toBeNull();
  });
});

describe('wrongPrefixCommand', () => {
  it('flags another common prefix in front of a real command', () => {
    expect(wrongPrefixCommand('!balance', 'k')).toBe('balance');
    expect(wrongPrefixCommand('.slots 100', 'k')).toBe('slots');
    expect(wrongPrefixCommand('$daily', 'k')).toBe('daily');
  });

  it('stays quiet for plain chat and for the configured prefix', () => {
    expect(wrongPrefixCommand('k balance', 'k')).toBeNull();
    expect(wrongPrefixCommand('hello there', 'k')).toBeNull();
    expect(wrongPrefixCommand('I like ! cake', 'k')).toBeNull();
  });
});

describe('PrefixInteraction delivery', () => {
  it('sends once and edits that message on later payloads', async () => {
    const { PrefixInteraction } = await import('../../src/core/prefix.js');
    const edit = vi.fn(async (): Promise<void> => undefined);
    const sent = { edit };
    const send = vi.fn(async (): Promise<typeof sent> => sent);
    const sendTyping = vi.fn(async (): Promise<void> => undefined);
    const message = {
      author: { id: 'u1' },
      member: null,
      guild: null,
      guildId: 'g1',
      channel: { isSendable: () => true, send, sendTyping },
      channelId: 'c1',
      client: {},
      createdTimestamp: Date.now(),
    } as never;

    const interaction = new PrefixInteraction(message as never, 'ping', new PrefixOptions());
    await interaction.deferReply();
    await interaction.editReply({ content: 'first' });
    await interaction.editReply({ content: 'second' });

    expect(send).toHaveBeenCalledTimes(1);
    expect(edit).toHaveBeenCalledTimes(1);
  });
});

describe('error notice lifetime', () => {
  it('removes the reply after the notice ttl', async () => {
    vi.useFakeTimers();
    const { PrefixInteraction, NOTICE_TTL_MS } = await import('../../src/core/prefix.js');
    const edit = vi.fn(async (): Promise<void> => undefined);
    const remove = vi.fn(async (): Promise<void> => undefined);
    const sent = { edit, delete: remove };
    const message = {
      author: { id: 'u1' },
      member: null,
      guild: null,
      guildId: 'g1',
      channel: { isSendable: () => true, send: async () => sent, sendTyping: async () => undefined },
      channelId: 'c1',
      client: {},
      createdTimestamp: Date.now(),
    } as never;

    const interaction = new PrefixInteraction(message as never, 'blackjack', new PrefixOptions());
    await interaction.editReply({ content: 'Thiếu tham số: bet' });
    interaction.deleteAfter();

    await vi.advanceTimersByTimeAsync(NOTICE_TTL_MS - 1);
    expect(remove).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(remove).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
