import { describe, expect, it } from 'vitest';
import { commands } from '../../src/generated/registry.js';
import { registerCommands } from '../../src/core/loader.js';
import { parsePrefix } from '../../src/core/prefix.js';
import type { Command } from '../../src/types/index.js';

describe('command aliases', () => {
  it('gives every command at least two short aliases', () => {
    const missing = commands.filter((c) => (c.aliases?.length ?? 0) < 2).map((c) => c.data.name);
    expect(missing).toEqual([]);
  });

  it('keeps every alias short, unique and free of command names', () => {
    const names = new Set(commands.map((c) => c.data.name));
    const seen = new Map<string, string>();
    for (const command of commands) {
      for (const alias of command.aliases ?? []) {
        expect(alias.length, `${command.data.name}:${alias}`).toBeLessThanOrEqual(4);
        expect(alias).toBe(alias.toLowerCase());
        expect(names.has(alias), `alias ${alias} shadows a command name`).toBe(false);
        expect(seen.get(alias), `alias ${alias} used twice`).toBeUndefined();
        seen.set(alias, command.data.name);
      }
    }
  });

  it('resolves an alias through the command registry', () => {
    const target: { commands: Map<string, Command> } = { commands: new Map() };
    registerCommands(target, commands);
    const parsed = parsePrefix('Kbj 100', 'k');
    expect(parsed?.name).toBe('bj');
    expect(target.commands.get(parsed!.name)?.data.name).toBe('blackjack');
    expect(target.commands.get('s')?.data.name).toBe('slots');
    expect(target.commands.get('b')?.data.name).toBe('balance');
  });
});
