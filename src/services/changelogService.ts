import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { CHANGELOG, type ChangelogEntry } from '../generated/changelog.js';
import { logger } from '../core/logger.js';

const run = promisify(execFile);
const TTL_MS = 60_000;
const NOTES_PATH = resolve(process.cwd(), 'scripts', 'changelog-notes.json');

let cache: { at: number; list: ChangelogEntry[] } | null = null;

/** `feat(prefix): short aliases` -> `short aliases` */
function clean(subject: string): string {
  return subject.replace(/^\w+(\([^)]*\))?!?:\s*/, '').trim();
}

async function notes(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await readFile(NOTES_PATH, 'utf8')) as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * Read the live history so `/info` follows a push without a rebuild. The panel only
 * pulls code, so the generated file alone would freeze at whatever the bundle shipped.
 */
async function readGitLog(limit: number): Promise<ChangelogEntry[]> {
  const { stdout } = await run(
    'git',
    // Panels run the process as a different user than the checkout owner, which git
    // otherwise rejects as "dubious ownership".
    ['-c', 'safe.directory=*', 'log', '-n', String(limit), '--pretty=format:%h%x1f%ad%x1f%s%x1f%b%x1e', '--date=short'],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 3000 },
  );
  const translated = await notes();
  return stdout
    .split('\x1e')
    .filter((chunk) => chunk.trim().length > 0)
    .map((chunk) => {
      const [hash = '', date = '', subject = '', body = ''] = chunk.trim().split('\x1f');
      const fromBody = body.split('\n').find((line) => /^VI:\s*/i.test(line));
      return {
        hash,
        date,
        en: clean(subject),
        vi: translated[hash] ?? (fromBody ? fromBody.replace(/^VI:\s*/i, '').trim() : clean(subject)),
      };
    });
}

export async function recentCommits(limit = 5): Promise<ChangelogEntry[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.list.slice(0, limit);

  let list: ChangelogEntry[] = [];
  try {
    list = await readGitLog(Math.max(limit, 10));
  } catch (err) {
    logger.debug({ err }, 'git log unavailable, using the generated changelog');
  }
  if (list.length === 0) list = [...CHANGELOG];

  cache = { at: Date.now(), list };
  return list.slice(0, limit);
}
