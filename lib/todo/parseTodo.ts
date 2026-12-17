// Turns what a learner says or types ("Submit history assignment tomorrow at 5pm")
// into task text + date + time. Pure and dependency-free so it can be unit tested.
// English only for now: other languages simply get the text back untouched and
// the date/time chips stay on whatever the learner picked.

export interface ParsedTodo {
  /** The task with the date/time words removed. */
  text: string;
  /** Local calendar date, YYYY-MM-DD, or null when none was said. */
  date: string | null;
  /** 24h HH:MM, or null when none was said. */
  time: string | null;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAY_SHORT: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
};
const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, n: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + n);
  return d;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function weekdayIndex(word: string): number | null {
  const w = word.toLowerCase();
  const full = WEEKDAYS.indexOf(w);
  if (full >= 0) return full;
  return w in WEEKDAY_SHORT ? WEEKDAY_SHORT[w] : null;
}

function monthIndex(word: string): number | null {
  const w = word.toLowerCase();
  const i = MONTHS.findIndex((m) => m === w || (w.length >= 3 && m.startsWith(w)));
  return i >= 0 ? i : null;
}

/** Next occurrence of a weekday, strictly after today ("friday" said on a Friday means next week). */
function nextWeekday(now: Date, target: number): Date {
  const diff = (target - now.getDay() + 7) % 7 || 7;
  return addDays(now, diff);
}

export function parseTodo(input: string, now: Date = new Date()): ParsedTodo {
  let rest = ` ${input.replace(/\s+/g, ' ').trim()} `;
  let date: string | null = null;
  let time: string | null = null;
  let dayPartTime: string | null = null; // from "tonight", "this afternoon" etc: only used if no explicit time

  function take(re: RegExp, fn: (m: RegExpMatchArray) => void): boolean {
    const m = rest.match(re);
    if (!m || m.index === undefined) return false;
    fn(m);
    rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length);
    return true;
  }

  // --- Time -------------------------------------------------------------
  // "5pm", "5:30 pm", "at 17:00", "at 5"
  take(/\b(?:at\s+|@\s*)?(\d{1,2})(?::|\.)(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?(?=\s|$|[,.;!?])/i, (m) => {
    let h = Number(m[1]);
    const min = Number(m[2]);
    const mer = m[3]?.toLowerCase().replace(/\./g, '');
    if (min > 59 || h > 23) return;
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    time = `${pad(h)}:${pad(min)}`;
  });
  if (!time) {
    take(/\b(?:at\s+|@\s*)?(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)(?=\s|$|[,.;!?])/i, (m) => {
      let h = Number(m[1]);
      const mer = m[2].toLowerCase().replace(/\./g, '');
      if (h < 1 || h > 12) return;
      if (mer === 'pm' && h < 12) h += 12;
      if (mer === 'am' && h === 12) h = 0;
      time = `${pad(h)}:00`;
    });
  }
  if (!time) {
    // Bare "at 5": a study day is more likely 5pm than 5am, so 1-6 reads as afternoon.
    take(/\bat\s+(\d{1,2})(?=\s|$|[,.;!?])/i, (m) => {
      const h = Number(m[1]);
      if (h < 1 || h > 12) return;
      time = `${pad(h <= 6 ? h + 12 : h)}:00`;
    });
  }
  if (!time) {
    if (take(/\b(?:at\s+)?noon\b/i, () => { time = '12:00'; })) {
      // handled
    } else if (take(/\b(?:at\s+)?midnight\b/i, () => { time = '23:59'; })) {
      // handled
    }
  }
  // "in 2 hours", "in 30 minutes"
  take(/\bin\s+(\d{1,2})\s*(hours?|hrs?|minutes?|mins?)\b/i, (m) => {
    const n = Number(m[1]);
    const ms = /^h/i.test(m[2]) ? n * 3_600_000 : n * 60_000;
    const at = new Date(now.getTime() + ms);
    date = toDateStr(at);
    time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  });

  // --- Day parts --------------------------------------------------------
  take(/\b(?:this\s+)?(tonight)\b/i, () => {
    date = date ?? toDateStr(now);
    dayPartTime = '19:00';
  });
  take(/\b(?:(tomorrow)\s+|this\s+|in the\s+)?(morning|afternoon|evening)\b/i, (m) => {
    if (m[1]) date = toDateStr(addDays(now, 1));
    dayPartTime = m[2].toLowerCase() === 'morning' ? '09:00' : m[2].toLowerCase() === 'afternoon' ? '15:00' : '18:00';
  });

  // --- Date -------------------------------------------------------------
  if (!date) {
    take(/\b(day after tomorrow)\b/i, () => { date = toDateStr(addDays(now, 2)); });
  }
  if (!date) {
    take(/\b(tomorrow|tmrw|tmr|2moro)\b/i, () => { date = toDateStr(addDays(now, 1)); });
  }
  if (!date) {
    take(/\b(today|2day)\b/i, () => { date = toDateStr(now); });
  }
  if (!date) {
    take(/\bin\s+(\d{1,3})\s*days?\b/i, (m) => { date = toDateStr(addDays(now, Number(m[1]))); });
  }
  if (!date) {
    take(/\bnext\s+week\b/i, () => { date = toDateStr(addDays(now, 7)); });
  }
  if (!date) {
    take(/\b(?:(?:on|by|before|this|next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b/i, (m) => {
      const idx = weekdayIndex(m[1]);
      if (idx !== null) date = toDateStr(nextWeekday(now, idx));
    });
  }
  if (!date) {
    // "25 December", "25th of dec", "December 25th"
    const monthWord = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)';
    const resolve = (day: number, monthWordText: string) => {
      const mi = monthIndex(monthWordText);
      if (mi === null || day < 1 || day > 31) return;
      let d = new Date(now.getFullYear(), mi, day);
      if (toDateStr(d) < toDateStr(now)) d = new Date(now.getFullYear() + 1, mi, day);
      date = toDateStr(d);
    };
    const a = new RegExp(`\\b(?:on\\s+|by\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${monthWord}\\b`, 'i');
    const b = new RegExp(`\\b(?:on\\s+|by\\s+)?${monthWord}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i');
    if (!take(a, (m) => resolve(Number(m[1]), m[2].toLowerCase()))) {
      take(b, (m) => resolve(Number(m[2]), m[1].toLowerCase()));
    }
  }
  if (!date) {
    // 25/12 (day first, the South African way)
    take(/\b(\d{1,2})\/(\d{1,2})\b/, (m) => {
      const day = Number(m[1]);
      const mo = Number(m[2]) - 1;
      if (mo < 0 || mo > 11 || day < 1 || day > 31) return;
      let d = new Date(now.getFullYear(), mo, day);
      if (toDateStr(d) < toDateStr(now)) d = new Date(now.getFullYear() + 1, mo, day);
      date = toDateStr(d);
    });
  }

  if (!time && dayPartTime) time = dayPartTime;
  // A bare time with no day ("call Mom at 5pm") means today, unless that moment has passed.
  if (time && !date) {
    const [h, mi] = (time as string).split(':').map(Number);
    const passed = h * 60 + mi <= now.getHours() * 60 + now.getMinutes();
    date = toDateStr(passed ? addDays(now, 1) : now);
  }

  // --- Tidy the leftover words ----------------------------------------
  let text = rest
    .replace(/\s+/g, ' ')
    .replace(/[,;]\s*(?=[,;]|$)/g, '')
    .trim();
  // Dangling joiners left by the removed phrase ("Submit essay by", "due on")
  for (let i = 0; i < 3; i++) {
    text = text
      .replace(/\s+(by|on|at|due|before|for|until|till|this|next|in|the)$/i, '')
      .replace(/^(by|on|at|due|before|until|till)\s+/i, '')
      .replace(/[,;:\-–]+$/, '')
      .trim();
  }
  if (!text) text = input.trim();
  if (text) text = text[0].toUpperCase() + text.slice(1);

  return { text, date, time };
}
