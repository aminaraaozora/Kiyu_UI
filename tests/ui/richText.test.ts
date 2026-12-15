import { describe, expect, it } from 'vitest';
import { richEmojiIds, splitRich } from '../../src/ui/richText.js';
import { normalizeSlots, slotBadge } from '../../src/ui/emojiSlots.js';

describe('splitRich', () => {
  it('splits role names into text and custom emoji runs', () => {
    const runs = splitRich('<:crown:123> | Quản Trị Viên');
    expect(runs).toEqual([
      { kind: 'emoji', id: '123', name: 'crown', animated: false },
      { kind: 'text', value: ' | Quản Trị Viên' },
    ]);
  });

  it('keeps unicode emoji in the text runs', () => {
    const runs = splitRich('🔥 Tích cực 5k/1 ngày 🎉');
    expect(runs).toEqual([{ kind: 'text', value: '🔥 Tích cực 5k/1 ngày 🎉' }]);
  });

  it('reports every emoji id it needs', () => {
    expect(richEmojiIds(splitRich('<:a:1> x <a:b:2> <:a:1>'))).toEqual(['1', '2']);
  });
});

describe('emoji slots', () => {
  it('pads a short config to ten entries with the defaults', () => {
    const slots = normalizeSlots(['⚠️']);
    expect(slots).toHaveLength(10);
    expect(slots[0]).toBe('⚠️');
    expect(slots[1]).toBe('star');
  });

  it('falls back to the defaults when nothing is stored', () => {
    expect(normalizeSlots(undefined)).toHaveLength(10);
  });

  it('accepts unicode emoji as a slot value', async () => {
    await expect(slotBadge('☃️')).resolves.toEqual({ glyph: '☃️' });
  });

  it('reads bundled artwork for a known emoji name', async () => {
    const badge = await slotBadge('kcoin');
    expect(Buffer.isBuffer(badge)).toBe(true);
  });

  it('rejects an empty value', async () => {
    await expect(slotBadge('   ')).resolves.toBeNull();
  });
});
