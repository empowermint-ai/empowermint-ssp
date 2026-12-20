import { describe, expect, it } from 'vitest';
import { buildProgress, splitMinutes } from '@/lib/progress';

const subjects = [
  { id: 'm', subject_name: 'Mathematics', nextExam: '2027-01-10' },
  { id: 'l', subject_name: 'Life Sciences', nextExam: null },
];
const row = (subject_id: string, plan_date: string, completed: boolean, topic_completed = false) => ({ subject_id, plan_date, completed, topic_completed });

describe('buildProgress', () => {
  const rows = [
    row('m', '2026-12-20', true, true),
    row('m', '2026-12-20', false),
    row('m', '2026-12-14', true), // 6 days ago: still in the week
    row('m', '2026-12-13', true), // 7 days ago: out of the week, still in totals
    row('l', '2026-12-19', false), // missed
  ];
  const p = buildProgress(rows, subjects, '2026-12-20');

  it('counts the last 7 days against what was planned', () => {
    expect(p.weekDone).toBe(2);
    expect(p.weekPlanned).toBe(4);
    expect(p.weekMinutes).toBe(50);
  });
  it('keeps all-time totals', () => {
    expect(p.totalDone).toBe(3);
    expect(p.totalMinutes).toBe(75);
  });
  it('splits per subject, with topics and days to exam', () => {
    const m = p.subjects.find((s) => s.id === 'm')!;
    expect(m).toMatchObject({ weekDone: 2, weekPlanned: 3, totalDone: 3, topicsDone: 1, daysToExam: 21 });
    const l = p.subjects.find((s) => s.id === 'l')!;
    expect(l).toMatchObject({ weekDone: 0, weekPlanned: 1, daysToExam: null });
  });
  it('ignores rows of subjects no longer active', () => {
    expect(buildProgress([row('x', '2026-12-20', true)], subjects, '2026-12-20').totalDone).toBe(0);
  });
});

describe('splitMinutes', () => {
  it('splits hours and minutes', () => expect(splitMinutes(95)).toEqual({ hours: 1, minutes: 35 }));
});
