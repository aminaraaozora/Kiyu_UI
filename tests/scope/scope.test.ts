import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const srcFiles = walk(join(ROOT, 'src')).filter((f) => f.endsWith('.ts'));
const commandFiles = walk(join(ROOT, 'src', 'commands')).filter((f) => f.endsWith('.ts'));

function commandName(content: string): string | null {
  const match = content.match(/new SlashCommandBuilder\(\)\s*\.setName\('([^']+)'\)/s);
  return match?.[1] ?? null;
}

const REQUIRED = [
  'balance', 'daily', 'give', 'leaderboard', 'coinflip', 'slots', 'blackjack',
  'level', 'levels', 'warn', 'warnings', 'delwarn', 'kick', 'ban', 'unban',
  'timeout', 'untimeout', 'purge', 'lock', 'unlock', 'slowmode', 'case',
  'ai', 'config', 'help', 'ping', 'stats',
];

const FORBIDDEN = [
  'pet', 'shop', 'buy', 'sell', 'hunt', 'battle', 'inventory', 'weapon',
  'lootbox', 'crate', 'quest', 'pray', 'curse', 'cookie', 'zoo', 'marriage', 'equip',
];

describe('scope guard: slash commands only', () => {
  it('has no web dashboard or HTTP server dependencies in src', () => {
    const forbidden = [/\bexpress\b/i, /\bfastify\b/i, /createServer\s*\(/, /dashboard/i, /\bkoa\b/i];
    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      for (const pattern of forbidden) {
        expect(pattern.test(content), `${relative(ROOT, file)} matches ${pattern}`).toBe(false);
      }
    }
  });

  it('parses message prefixes only through the per-guild config', () => {
    const prefixFile = readFileSync(join(ROOT, 'src', 'core', 'prefix.ts'), 'utf8');
    expect(prefixFile).toMatch(/export function parsePrefix/);
    expect(prefixFile).toMatch(/getConfig/);
    for (const file of srcFiles) {
      if (file.endsWith('prefix.ts')) continue;
      expect(readFileSync(file, 'utf8')).not.toMatch(/startsWith\(\s*(env\.)?PREFIX/i);
    }
    const handler = readFileSync(join(ROOT, 'src', 'events', 'messageCreate.ts'), 'utf8');
    expect(handler).toMatch(/parsePrefix\(message\.content, config\.prefix\)/);
  });

  it('uses no classic embeds anywhere', () => {
    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).not.toMatch(/EmbedBuilder|MessageEmbed/);
    }
  });

  it('keeps every command as a slash command with a default export', () => {
    expect(commandFiles.length).toBeGreaterThanOrEqual(30);
    for (const file of commandFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).toContain('new SlashCommandBuilder()');
      expect(content, file).toContain('satisfies Command');
      expect(content, file).toContain('export default');
    }
  });

  it('groups commands by category folder', () => {
    for (const file of commandFiles) {
      expect(relative(join(ROOT, 'src', 'commands'), file).split(/[\\/]/).length, file).toBe(2);
    }
  });

  it('registers every MVP command from the spec', () => {
    const names = new Set(
      commandFiles.map((f) => commandName(readFileSync(f, 'utf8'))).filter((n): n is string => Boolean(n)),
    );
    for (const name of REQUIRED) expect(names.has(name), name).toBe(true);
  });

  it('has no duplicate command names', () => {
    const names = commandFiles
      .map((f) => commandName(readFileSync(f, 'utf8')))
      .filter((n): n is string => Boolean(n));
    expect(new Set(names).size).toBe(names.length);
  });

  it('contains none of the forbidden gameplay commands', () => {
    for (const file of commandFiles) {
      const content = readFileSync(file, 'utf8');
      const name = commandName(content) ?? '';
      expect(FORBIDDEN.includes(name), name).toBe(false);
      expect(FORBIDDEN.includes(basename(file, '.ts')), file).toBe(false);
    }
  });
});

describe('scope guard: package metadata', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    scripts?: Record<string, string>;
  };

  it('declares no web framework dependency', () => {
    for (const name of ['express', 'fastify', 'koa', 'next', '@nestjs/core']) {
      expect(pkg.dependencies?.[name], name).toBeUndefined();
    }
  });

  it('ships the expected operational scripts', () => {
    for (const script of ['build', 'start', 'test', 'deploy:commands', 'emojis:sync']) {
      expect(pkg.scripts?.[script], script).toBeTruthy();
    }
  });
});
