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
