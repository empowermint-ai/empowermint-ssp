import { describe, expect, it } from 'vitest';
import { parseTodo } from '@/lib/todo/parseTodo';

// Thursday 17 December 2026, 10:00 local.
const NOW = new Date(2026, 11, 17, 10, 0, 0);

describe('parseTodo', () => {
  it('splits the example from the brief into task, date and time', () => {
    expect(parseTodo('Submit history assignment tomorrow at 5pm', NOW)).toEqual({
      text: 'Submit history assignment',
      date: '2026-12-18',
      time: '17:00',
    });
  });

  it('leaves plain text alone', () => {
    expect(parseTodo('Buy a calculator', NOW)).toEqual({ text: 'Buy a calculator', date: null, time: null });
  });

  it('reads 24h and half-hour times', () => {
    expect(parseTodo('maths revision at 17:30', NOW)).toMatchObject({ text: 'Maths revision', time: '17:30' });
    expect(parseTodo('call gran 6.15pm', NOW)).toMatchObject({ time: '18:15' });
    expect(parseTodo('wake up 6am tomorrow', NOW)).toMatchObject({ date: '2026-12-18', time: '06:00' });
  });

  it('treats a bare time as today, or tomorrow once it has passed', () => {
    expect(parseTodo('study at 5pm', NOW)).toMatchObject({ date: '2026-12-17', time: '17:00' });
    expect(parseTodo('study at 8am', NOW)).toMatchObject({ date: '2026-12-18', time: '08:00' });
  });

  it('reads weekdays as the next one coming up', () => {
    expect(parseTodo('hand in project by friday', NOW)).toMatchObject({ text: 'Hand in project', date: '2026-12-18' });
    expect(parseTodo('lab report next thursday', NOW)).toMatchObject({ date: '2026-12-24' });
    expect(parseTodo('quiz on mon', NOW)).toMatchObject({ date: '2026-12-21' });
  });

  it('reads relative phrases', () => {
    expect(parseTodo('essay in 3 days', NOW)).toMatchObject({ text: 'Essay', date: '2026-12-20' });
    expect(parseTodo('essay next week', NOW)).toMatchObject({ date: '2026-12-24' });
    expect(parseTodo('stretch in 2 hours', NOW)).toMatchObject({ date: '2026-12-17', time: '12:00' });
    expect(parseTodo('read tonight', NOW)).toMatchObject({ date: '2026-12-17', time: '19:00' });
    expect(parseTodo('flashcards tomorrow morning', NOW)).toMatchObject({ date: '2026-12-18', time: '09:00' });
  });

  it('reads calendar dates, rolling to next year when already past', () => {
    expect(parseTodo('register 25 December', NOW)).toMatchObject({ text: 'Register', date: '2026-12-25' });
    expect(parseTodo('apply by January 15th', NOW)).toMatchObject({ date: '2027-01-15' });
    expect(parseTodo('forms 3/2', NOW)).toMatchObject({ date: '2027-02-03' });
  });

  it('never returns an empty task', () => {
    expect(parseTodo('tomorrow', NOW)).toMatchObject({ text: 'Tomorrow', date: '2026-12-18' });
  });
});

import { pickNudge } from '@/lib/todo/nudge';

describe('pickNudge', () => {
  it('speaks about the study session, because only a study session keeps a streak', () => {
    expect(pickNudge({ streak: 12, sessionsDone: 0, sessionsLeft: 2 })).toEqual({ key: 'nudgeKeep', count: 12 });
    expect(pickNudge({ streak: 0, sessionsDone: 0, sessionsLeft: 3 })).toEqual({ key: 'nudgeStart', count: 0 });
    expect(pickNudge({ streak: 12, sessionsDone: 1, sessionsLeft: 1 })).toEqual({ key: 'nudgeSafe', count: 12 });
    expect(pickNudge({ streak: 0, sessionsDone: 1, sessionsLeft: 0 })).toEqual({ key: 'nudgeFirstDay', count: 0 });
  });
  it('says nothing when there is no plan today', () => {
    expect(pickNudge({ streak: 5, sessionsDone: 0, sessionsLeft: 0 })).toBeNull();
  });
});
