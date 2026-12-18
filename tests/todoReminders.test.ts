import { describe, expect, it } from 'vitest';
import { dueInstant, inQuietHours, isReminderDue, buildTodoReminderMessage } from '@/lib/push/todoReminders';
import { buildDailyMessage } from '@/lib/push/dailyMessage';

const SA = 'Africa/Johannesburg'; // UTC+2, no daylight saving
const at = (iso: string) => new Date(iso);

describe('dueInstant', () => {
  it('turns a local wall-clock time into the real moment', () => {
    expect(new Date(dueInstant('2026-12-18', '17:00', SA)).toISOString()).toBe('2026-12-18T15:00:00.000Z');
    expect(new Date(dueInstant('2026-12-18', '00:30:00', SA)).toISOString()).toBe('2026-12-17T22:30:00.000Z');
  });
  it('handles zones ahead of and behind UTC', () => {
    expect(new Date(dueInstant('2026-12-18', '17:00', 'Asia/Kolkata')).toISOString()).toBe('2026-12-18T11:30:00.000Z');
    expect(new Date(dueInstant('2026-12-18', '17:00', 'America/New_York')).toISOString()).toBe('2026-12-18T22:00:00.000Z');
  });
  it('copes with daylight saving', () => {
    expect(new Date(dueInstant('2026-07-01', '12:00', 'Europe/London')).toISOString()).toBe('2026-07-01T11:00:00.000Z');
  });
});

describe('isReminderDue', () => {
  const task = { dueDate: '2026-12-18', dueTime: '17:00:00', timeZone: SA, createdAt: '2026-12-17T08:00:00Z' };
  it('is not due earlier than 30 minutes before', () => {
    expect(isReminderDue({ ...task, now: at('2026-12-18T14:29:00Z') })).toBe(false); // 16:29
  });
  it('is due from 30 minutes before until the time itself', () => {
    expect(isReminderDue({ ...task, now: at('2026-12-18T14:30:00Z') })).toBe(true); // 16:30
    expect(isReminderDue({ ...task, now: at('2026-12-18T14:55:00Z') })).toBe(true); // 16:55
    expect(isReminderDue({ ...task, now: at('2026-12-18T15:00:00Z') })).toBe(false); // 17:00
  });
  it('skips a task created inside the 30 minute window', () => {
    expect(isReminderDue({ ...task, createdAt: '2026-12-18T14:40:00Z', now: at('2026-12-18T14:45:00Z') })).toBe(false);
  });
});

describe('inQuietHours', () => {
  it('is quiet before 06:00 and from 22:00 local time', () => {
    expect(inQuietHours(SA, at('2026-12-18T03:30:00Z'))).toBe(true); // 05:30
    expect(inQuietHours(SA, at('2026-12-18T04:00:00Z'))).toBe(false); // 06:00
    expect(inQuietHours(SA, at('2026-12-18T19:59:00Z'))).toBe(false); // 21:59
    expect(inQuietHours(SA, at('2026-12-18T20:00:00Z'))).toBe(true); // 22:00
  });
});

describe('buildTodoReminderMessage', () => {
  it('writes one warm line for a single task', async () => {
    const m = await buildTodoReminderMessage({ locale: 'en', tasks: [{ text: 'Submit history assignment', time: '17:00' }], dayNumber: 0 });
    expect(m.body).toBe('Submit history assignment is coming up at 17:00.');
    expect(m.title).toBe("Heads up, you've got this");
    expect(m.tag).toBe('todo-reminder');
  });
  it('groups several tasks into one message', async () => {
    const m = await buildTodoReminderMessage({
      locale: 'en',
      tasks: [{ text: 'Call gran', time: '16:30' }, { text: 'Pack bag', time: '17:00' }],
      dayNumber: 1,
    });
    expect(m.body).toBe('2 things coming up: Call gran (16:30), Pack bag (17:00).');
  });
  it('falls back to English for a language without the new text', async () => {
    const m = await buildTodoReminderMessage({ locale: 'af', tasks: [{ text: 'Test', time: '09:00' }], dayNumber: 0 });
    expect(m.body).toContain('09:00');
    expect(m.lang).toBe('af');
  });
});

describe('daily message with to-dos', () => {
  const base = { locale: 'en', subjectNames: ['Mathematics', 'Life Sciences'], nextExam: null, dayNumber: 0 };
  it('adds a line about today to-dos after the study plan', async () => {
    const m = await buildDailyMessage({ ...base, todoCount: 3 });
    expect(m.body).toBe('2 sessions, about 50 min: Mathematics, Life Sciences. You also have 3 things on your list today.');
  });
  it('is unchanged when there are no to-dos', async () => {
    const m = await buildDailyMessage({ ...base, todoCount: 0 });
    expect(m.body).toBe('2 sessions, about 50 min: Mathematics, Life Sciences.');
  });
  it('is a short to-do nudge when study is done', async () => {
    const m = await buildDailyMessage({ ...base, subjectNames: [], todoCount: 1 });
    expect(m.body).toBe('You have 1 thing on your list today. Nice and manageable.');
  });
});
