// What a verified PayFast notification does to a learner's subscription row. No I/O here.

export interface SubscriptionRow {
  status: 'active' | 'cancelled' | 'past_due';
  payfast_token: string | null;
  started_at: string | null;
}

export type ItnAction =
  | {
      type: 'activate';
      values: {
        learner_id: string;
        status: 'active';
        plan: string;
        payfast_token: string;
        started_at: string;
        next_billing_date: string;
        cancelled_at: null;
      };
    }
  | { type: 'cancel'; token: string; cancelledAt: string }
  | { type: 'ignore'; reason: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One month after the South African date of `now`, kept inside the month (31 Jan gives 28 Feb). */
export function oneMonthLater(now: Date): string {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' })
    .format(now)
    .split('-')
    .map(Number);
  // `month` is 1-based, so as a 0-based index it already means "next month".
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/**
 * `existing` is the learner's current row, if any. A cancelled token is finished for good, so a
 * late or repeated "complete" for it must not switch the subscription back on.
 */
export function decideItn(
  params: Record<string, string>,
  existing: SubscriptionRow | null,
  plan: string,
  now: Date
): ItnAction {
  const token = params.token;
  if (!token) return { type: 'ignore', reason: 'no subscription token' };

  if (params.payment_status === 'CANCELLED') {
    return { type: 'cancel', token, cancelledAt: now.toISOString() };
  }
  if (params.payment_status !== 'COMPLETE') {
    return { type: 'ignore', reason: `status ${params.payment_status}` };
  }

  const learnerId = params.custom_str1 ?? '';
  if (!UUID.test(learnerId)) return { type: 'ignore', reason: 'no learner id' };

  const sameToken = existing?.payfast_token === token;
  if (sameToken && existing?.status === 'cancelled') {
    return { type: 'ignore', reason: 'already cancelled' };
  }

  return {
    type: 'activate',
    values: {
      learner_id: learnerId,
      status: 'active',
      plan,
      payfast_token: token,
      started_at: (sameToken && existing?.started_at) || now.toISOString(),
      next_billing_date: oneMonthLater(now),
      cancelled_at: null,
    },
  };
}
