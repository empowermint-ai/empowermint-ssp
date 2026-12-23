// Birthdays are day + month only. No year is ever asked for or stored.

export interface Birthday {
  day: number;
  month: number; // 1-12
}

/** Days in a month, counting 29 February (someone born then still has a birthday to give). */
export function daysInMonth(month: number): number {
  if (month === 2) return 29;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function toBirthday(day: number | null | undefined, month: number | null | undefined): Birthday | null {
  if (!day || !month || month < 1 || month > 12 || day < 1 || day > daysInMonth(month)) return null;
  return { day, month };
}

/**
 * Is `date`, read in the device's own time zone, this person's birthday?
 * 29 February birthdays are celebrated on 28 February in other years.
 */
export function isBirthday(birthday: Birthday, date: Date): boolean {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (birthday.month === 2 && birthday.day === 29) {
    const year = date.getFullYear();
    const leap = new Date(year, 1, 29).getMonth() === 1;
    if (!leap) return month === 2 && day === 28;
  }
  return birthday.month === month && birthday.day === day;
}

export interface DateWords {
  /** January to December, in the learner's language. */
  months: string[];
  /** How that language writes a day and month, e.g. "{day} {month}". */
  pattern: string;
}

/**
 * Call this on the server and hand the result to the browser. Some browsers have no month names for
 * isiZulu, isiXhosa or Hausa and would silently fall back to English; the server has them all.
 */
export function dateWords(intlTag: string): DateWords {
  const format = new Intl.DateTimeFormat(intlTag, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  let pattern = '';
  const months = Array.from({ length: 12 }, (_, i) => {
    const parts = format.formatToParts(new Date(Date.UTC(2000, i, 1)));
    if (i === 0) pattern = parts.map((p) => (p.type === 'day' ? '{day}' : p.type === 'month' ? '{month}' : p.value)).join('');
    return parts.find((p) => p.type === 'month')?.value ?? String(i + 1);
  });
  return { months, pattern };
}

/** "14 March", in the learner's language. */
export function formatBirthday(birthday: Birthday, words: DateWords): string {
  return words.pattern.replace('{day}', String(birthday.day)).replace('{month}', words.months[birthday.month - 1]);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}
