export const SESSION_MINUTES = 25;

export interface ProgressRow {
  subject_id: string;
  plan_date: string;
  completed: boolean;
  topic_completed: boolean;
}

export interface ProgressSubject {
  id: string;
  subject_name: string;
  /** Next upcoming exam date (YYYY-MM-DD), or null. */
  nextExam: string | null;
}

export interface SubjectProgress {
  id: string;
  subjectName: string;
  weekDone: number;
  weekPlanned: number;
  totalDone: number;
  topicsDone: number;
  daysToExam: number | null;
}

export interface Progress {
  weekDone: number;
  weekPlanned: number;
  weekMinutes: number;
  totalDone: number;
  totalMinutes: number;
  subjects: SubjectProgress[];
}

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Math.round(new Date(`${date}T00:00:00Z`).getTime() / DAY_MS);

/**
 * Progress for a learner: the last 7 days (today included) against what was planned, plus
 * all-time totals. Planned-but-missed sessions stay in "planned" on purpose, so a missed
 * day is visible rather than softened.
 */
export function buildProgress(rows: ProgressRow[], subjects: ProgressSubject[], todayStr: string): Progress {
  const today = dayNumber(todayStr);
  const inWeek = (date: string) => {
    const d = dayNumber(date);
    return d > today - 7 && d <= today;
  };

  const perSubject: SubjectProgress[] = subjects.map((s) => {
    const mine = rows.filter((r) => r.subject_id === s.id);
    const week = mine.filter((r) => inWeek(r.plan_date));
    return {
      id: s.id,
      subjectName: s.subject_name,
      weekDone: week.filter((r) => r.completed).length,
      weekPlanned: week.length,
      totalDone: mine.filter((r) => r.completed).length,
      topicsDone: mine.filter((r) => r.topic_completed).length,
      daysToExam: s.nextExam ? Math.max(0, dayNumber(s.nextExam) - today) : null,
    };
  });

  const known = new Set(subjects.map((s) => s.id));
  const counted = rows.filter((r) => known.has(r.subject_id));
  const weekRows = counted.filter((r) => inWeek(r.plan_date));
  const weekDone = weekRows.filter((r) => r.completed).length;
  const totalDone = counted.filter((r) => r.completed).length;

  return {
    weekDone,
    weekPlanned: weekRows.length,
    weekMinutes: weekDone * SESSION_MINUTES,
    totalDone,
    totalMinutes: totalDone * SESSION_MINUTES,
    subjects: perSubject,
  };
}

/** 95 -> { hours: 1, minutes: 35 } */
export function splitMinutes(total: number) {
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}
