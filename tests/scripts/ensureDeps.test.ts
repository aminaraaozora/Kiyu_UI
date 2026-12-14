import { describe, expect, it, vi } from 'vitest';

const spawnSync = vi.fn();

vi.mock('node:child_process', () => ({ spawnSync: (...args: unknown[]) => spawnSync(...args) }));

// Plain ESM script, deliberately outside the TypeScript build.
// @ts-expect-error - no type declarations for .mjs helpers
const { ensureDependencies } = (await import('../../scripts/ensure-deps.mjs')) as {
  ensureDependencies: () => boolean;
};

describe('ensureDependencies', () => {
  it('does nothing when the optional module is already installed', () => {
    spawnSync.mockClear();
    expect(ensureDependencies()).toBe(true);
    expect(spawnSync).not.toHaveBeenCalled();
  });
});
