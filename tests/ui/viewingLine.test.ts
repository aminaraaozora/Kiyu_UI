import { describe, expect, it } from 'vitest';
import { viewingLine } from '../../src/ui/viewingLine.js';

describe('viewingLine', () => {
  it('names the card, the member and the level in one quoted line', () => {
    expect(viewingLine('vi', 'level', 'aminaraaozora', 12)).toBe(
      '> **Đang xem thẻ cấp độ • [** aminaraaozora **]** **•** `LV 12` 🏆',
    );
  });

  it('says profile for the square card', () => {
    expect(viewingLine('en', 'profile', 'Kiyu', 3)).toContain('Viewing profile card');
  });
});
