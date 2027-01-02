// Which chapters a learner can open. Worked out from the subscription each time; nothing stored.
import { hasLearnerPlus, type Subscription } from '../learnerPlus';

export const CHAPTER_COUNT = 18;
const PER_MONTH = 3;

export interface BookSubscription extends Subscription {
  started_at: string | null;
}

function sastParts(date: Date): [number, number, number] {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' })
    .format(date)
    .split('-')
    .map(Number);
  return [y, m, d];
}

/** Whole calendar months from `start` to `now`, by South African date. 31 Jan to 28 Feb is one. */
export function monthsSince(start: Date, now: Date): number {
  const [y1, m1, d1] = sastParts(start);
  const [y2, m2, d2] = sastParts(now);
  const lastDay = new Date(Date.UTC(y2, m2, 0)).getUTCDate();
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < Math.min(d1, lastDay) ? 1 : 0);
  return Math.max(0, months);
}

/**
 * Chapter 1 is free. Each paid month adds three more, the first three on the day of subscribing,
 * so the whole book is open with the sixth payment.
 */
export function unlockedChapters(subscription: BookSubscription | null, now = new Date()): number {
  if (!hasLearnerPlus(subscription, now)) return 1;
  const months = subscription?.started_at ? monthsSince(new Date(subscription.started_at), now) : 0;
  return Math.min(CHAPTER_COUNT, 1 + PER_MONTH * (months + 1));
}
