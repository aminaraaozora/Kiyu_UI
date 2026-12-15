import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Dict = Record<string, string>;

function load(locale: 'vi' | 'en'): Dict {
  return JSON.parse(readFileSync(resolve('locales', `${locale}.json`), 'utf8')) as Dict;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

const vi = load('vi');
const en = load('en');

describe('locales', () => {
  it('stores flat dot keys only, because the loader does not walk nested objects', () => {
    for (const dict of [vi, en]) {
      const nested = Object.entries(dict).filter(([, value]) => typeof value !== 'string');
      expect(nested).toEqual([]);
    }
  });

  it('keeps the same key set in vi and en', () => {
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());
  });

  it('has a translation for every key the source asks for', () => {
    const missing = new Set<string>();
    const pattern = /\bt\(\s*[A-Za-z_$][\w$]*\s*,\s*'([a-z0-9_.]+)'/g;
    for (const file of sourceFiles(resolve('src'))) {
      const body = readFileSync(file, 'utf8');
      for (const match of body.matchAll(pattern)) {
        const key = match[1];
        if (key && !(key in vi)) missing.add(`${key} (${file.replace(resolve('.'), '')})`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
