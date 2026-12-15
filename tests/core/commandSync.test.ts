import { describe, expect, it } from 'vitest';
import { planSync } from '../../src/core/commandSync.js';

interface RawOption {
  name: string;
  description?: string;
  type: number;
  required?: boolean;
  options?: RawOption[];
}

interface RawCommand {
  name: string;
  description?: string;
  options?: RawOption[];
}

const cmd = (name: string, options: RawOption[] = []): RawCommand => ({ name, description: name, options });

const local: RawCommand[] = [
  cmd('balance'),
  cmd('blackjack'),
  cmd('say'),
  cmd('slots'),
  cmd('stick'),
];

describe('command sync plan', () => {
  it('does nothing when Discord already has every command', () => {
    const plan = planSync(local, local.map((command) => ({ ...command })));
    expect(plan.deploy).toBe(false);
    expect(plan.missing).toEqual([]);
    expect(plan.stale).toEqual([]);
    expect(plan.changed).toEqual([]);
  });

  it('deploys when a new command is missing on Discord', () => {
    const plan = planSync(local, [cmd('balance'), cmd('blackjack'), cmd('slots')]);
    expect(plan.deploy).toBe(true);
    expect(plan.missing).toEqual(['say', 'stick']);
  });

  it('deploys when Discord still has a removed command', () => {
    const plan = planSync([cmd('balance')], [cmd('balance'), cmd('oldcoinflip')]);
    expect(plan.deploy).toBe(true);
    expect(plan.stale).toEqual(['oldcoinflip']);
  });

  it('deploys when an existing command gained an option', () => {
    const withUpload = cmd('background', [
      { name: 'file', description: 'image', type: 11, required: false },
      { name: 'url', description: 'link', type: 3, required: false },
    ]);
    const plan = planSync([withUpload], [cmd('background')]);

    expect(plan.deploy).toBe(true);
    expect(plan.changed).toEqual(['background']);
  });

  it('ignores the extra fields Discord adds on its side', () => {
    const option: RawOption = { name: 'url', description: 'link', type: 3, required: false };
    const remote = [
      { ...cmd('background', [option]), id: '1', application_id: '2', description_localized: null },
    ] as unknown as RawCommand[];

    expect(planSync([cmd('background', [option])], remote).deploy).toBe(false);
  });
});
