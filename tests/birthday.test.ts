import { describe, expect, it } from 'vitest';
import { dateWords, daysInMonth, firstName, formatBirthday, isBirthday, toBirthday } from '@/lib/birthday';

describe('birthday', () => {
  it('matches day and month in any year', () => {
    const b = { day: 14, month: 3 };
    expect(isBirthday(b, new Date(2027, 2, 14))).toBe(true);
    expect(isBirthday(b, new Date(2031, 2, 14, 23, 59))).toBe(true);
    expect(isBirthday(b, new Date(2027, 2, 13, 23, 59))).toBe(false);
    expect(isBirthday(b, new Date(2027, 3, 14))).toBe(false);
  });

  it('celebrates 29 February on the 28th outside leap years', () => {
    const b = { day: 29, month: 2 };
    expect(isBirthday(b, new Date(2027, 1, 28))).toBe(true);
    expect(isBirthday(b, new Date(2028, 1, 28))).toBe(false);
    expect(isBirthday(b, new Date(2028, 1, 29))).toBe(true);
    expect(isBirthday(b, new Date(2027, 2, 1))).toBe(false);
  });

  it('leaves 28 February birthdays alone', () => {
    expect(isBirthday({ day: 28, month: 2 }, new Date(2028, 1, 28))).toBe(true);
    expect(isBirthday({ day: 28, month: 2 }, new Date(2028, 1, 29))).toBe(false);
  });

  it('only accepts dates that exist', () => {
    expect(toBirthday(29, 2)).toEqual({ day: 29, month: 2 });
    expect(toBirthday(30, 2)).toBeNull();
    expect(toBirthday(31, 4)).toBeNull();
    expect(toBirthday(1, 13)).toBeNull();
    expect(toBirthday(null, 3)).toBeNull();
    expect(toBirthday(3, undefined)).toBeNull();
    expect(daysInMonth(12)).toBe(31);
  });

  it('formats without a year and takes the first name', () => {
    expect(formatBirthday({ day: 14, month: 3 }, dateWords('en-GB'))).toBe('14 March');
    expect(formatBirthday({ day: 29, month: 2 }, dateWords('pt-PT'))).toBe('29 de fevereiro');
    expect(formatBirthday({ day: 23, month: 12 }, dateWords('zu-ZA'))).toBe('Disemba 23');
    expect(dateWords('ha-NG').months).toHaveLength(12);
    expect(firstName('  Ebie Moolla ')).toBe('Ebie');
    expect(firstName('สมชาย')).toBe('สมชาย');
  });
});
