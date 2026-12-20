import { createTranslator } from 'next-intl';
import { getDir } from '@/config/locales';
import { loadMessages } from '@/lib/i18n/loadMessages';
import { localHourAndDate } from '@/lib/push/schedule';
import { presetSubjectId } from '@/lib/i18n/subjects';

/** How long before a task's time the reminder goes out, unless the learner chose otherwise. */
export const LEAD_MINUTES = 30;
export { LEAD_CHOICES, isValidLead } from '@/lib/push/schedule';
/** At most this many task reminders per learner in any 24 hours. */
export const MAX_PER_DAY = 3;
/** Local hours in which no task reminder is sent: before 06:00 and from 22:00. */
const QUIET_BEFORE = 6;
const QUIET_FROM = 22;

function offsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** The real moment a wall-clock date + time (HH:MM[:SS]) happens in a given timezone. */
export function dueInstant(date: string, time: string, timeZone: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const first = offsetMs(guess, timeZone);
  let instant = guess - first;
  const second = offsetMs(instant, timeZone);
  if (second !== first) instant = guess - second;
  return instant;
}

export function inQuietHours(timeZone: string, now: Date): boolean {
  const hour = localHourAndDate(timeZone, now).hour;
  return hour < QUIET_BEFORE || hour >= QUIET_FROM;
}

/**
 * True from LEAD_MINUTES before the task's time until the time itself, once. A task
 * added inside that window (or after it) gets no reminder: the learner has just set it.
 */
export function isReminderDue(args: {
  dueDate: string;
  dueTime: string;
  timeZone: string;
  createdAt: string;
  now: Date;
  leadMinutes?: number;
}): boolean {
  const due = dueInstant(args.dueDate, args.dueTime, args.timeZone);
  const remindAt = due - (args.leadMinutes ?? LEAD_MINUTES) * 60_000;
  const t = args.now.getTime();
  return t >= remindAt && t < due && new Date(args.createdAt).getTime() <= remindAt;
}

export interface ReminderTask {
  text: string;
  /** HH:MM */
  time: string;
}

const TITLE_KEYS = ['todoTitle1', 'todoTitle2'] as const;

export async function buildTodoReminderMessage(input: { locale: string; tasks: ReminderTask[]; dayNumber: number }) {
  const messages = await loadMessages(input.locale);
  type Translate = (key: string, values?: Record<string, string | number>) => string;
  const t = createTranslator({ locale: input.locale, messages, namespace: 'push' }) as unknown as Translate;

  const separator = input.locale === 'ar' ? '، ' : ', ';
  const body =
    input.tasks.length === 1
      ? t('todoBodyOne', { task: input.tasks[0].text, time: input.tasks[0].time })
      : t('todoBodyMany', {
          count: input.tasks.length,
          list: input.tasks.map((x) => `${x.text} (${x.time})`).join(separator),
        });

  return {
    title: t(TITLE_KEYS[input.dayNumber % TITLE_KEYS.length]),
    body,
    actionTitle: t('actionTodos'),
    lang: input.locale,
    dir: getDir(input.locale),
    url: '/dashboard',
    tag: 'todo-reminder',
  };
}

/** A stored subject name in the learner's language (custom subjects stay as typed). */
export async function subjectLabelFor(locale: string, stored: string): Promise<string> {
  const messages = await loadMessages(locale);
  type Translate = ((key: string) => string) & { has: (key: string) => boolean };
  const presets = createTranslator({ locale, messages, namespace: 'presets' }) as unknown as Translate;
  const id = presetSubjectId(stored);
  return id && presets.has(id) ? presets(id) : stored;
}
