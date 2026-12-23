import { describe, expect, it } from 'vitest';
import { CITY_MAX, cleanCity } from '@/lib/city';

describe('cleanCity', () => {
  it('tidies spaces and keeps the name as typed', () => {
    expect(cleanCity('  Port   Elizabeth ')).toBe('Port Elizabeth');
    expect(cleanCity('eMalahleni')).toBe('eMalahleni');
  });

  it('treats blank as nothing to save', () => {
    expect(cleanCity('')).toBeNull();
    expect(cleanCity('   ')).toBeNull();
  });

  it('never exceeds the database limit', () => {
    expect(cleanCity('a'.repeat(200))).toHaveLength(CITY_MAX);
  });
});
