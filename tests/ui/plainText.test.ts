import { describe, expect, it } from 'vitest';
import { plain } from '../../src/ui/plainText.js';

describe('plain', () => {
  it('keeps unicode emoji and drops custom emoji markup', () => {
    expect(plain('<:crown:123456> | Owner')).toBe('Owner');
    expect(plain('✅ | Verified')).toBe('✅ Verified');
    expect(plain('<a:spin:99> Booster')).toBe('Booster');
    expect(plain('🔥 Ping Quest(s)')).toBe('🔥 Ping Quest(s)');
  });

  it('strips user, channel and timestamp markup', () => {
    expect(plain('<@123> <#456> <t:1700000000:R>')).toBe('');
    expect(plain('Owner <@&789>')).toBe('Owner');
  });

  it('keeps ordinary text and collapses whitespace', () => {
    expect(plain('  Ping   Quest(s) ')).toBe('Ping Quest(s)');
  });
});

describe('verbatim', () => {
  it('keeps separators, diacritics and emoji exactly as written', async () => {
    const { verbatim } = await import('../../src/ui/plainText.js');
    expect(verbatim('👑 | Quản Trị Viên')).toBe('👑 | Quản Trị Viên');
    expect(verbatim('🔥 Tích cực 5k/1 ngày')).toBe('🔥 Tích cực 5k/1 ngày');
    expect(verbatim('<:crown:1> | Owner')).toBe('<:crown:1> | Owner');
  });

  it('still collapses runs of whitespace', async () => {
    const { verbatim } = await import('../../src/ui/plainText.js');
    expect(verbatim('  Quản   Trị  ')).toBe('Quản Trị');
  });
});
