// What a verified PayFast notification does to a learner's subscription row. No I/O here.

export interface SubscriptionRow {
  status: 'active' | 'cancelled' | 'past_due';
  payfast_token: string | null;
  started_at: string | null;
  next_billing_date: string | null;
}

export type ItnAction =
  | {
      type: 'activate';
      values: {
        learner_id: string;
        status: 'active' | 'cancelled';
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
 * The start date to give someone who subscribes again. The book opens chapters by time since
 * `started_at`, so it is set back by the months already paid for: the count carries on from
 * where it stopped, and the time away does not count.
 */
function resumedStart(existing: SubscriptionRow | null, now: Date): string {
  if (!existing?.started_at || !existing.next_billing_date) return now.toISOString();
  const [fromYear, fromMonth] = existing.started_at.split('-').map(Number);
  const [toYear, toMonth] = existing.next_billing_date.split('-').map(Number);
  const paid = Math.max(0, (toYear - fromYear) * 12 + (toMonth - fromMonth));
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() - paid;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const start = new Date(now);
  start.setUTCFullYear(year, month, Math.min(now.getUTCDate(), lastDay));
  return start.toISOString();
}

/** The same day next year in South Africa (29 February gives the 28th). */
export function oneYearLater(now: Date): string {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' })
    .format(now)
    .split('-')
    .map(Number);
  const lastDay = new Date(Date.UTC(year + 1, month, 0)).getUTCDate();
  return new Date(Date.UTC(year + 1, month - 1, Math.min(day, lastDay))).toISOString().slice(0, 10);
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
  if (!token && params.custom_str3 === 'year') return decideYear(params, existing, plan, now);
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
      // A renewal keeps its start date; coming back after cancelling picks up where it stopped.
      started_at:
        ((sameToken || existing?.status === 'active') && existing?.started_at) || resumedStart(existing, now),
      next_billing_date: oneMonthLater(now),
      cancelled_at: null,
    },
  };
}

/**
 * A year is one payment with nothing to renew. It is stored as already cancelled with an end date
 * a year away, which `hasLearnerPlus` treats as paid up until then.
 */
function decideYear(
  params: Record<string, string>,
  existing: SubscriptionRow | null,
  plan: string,
  now: Date
): ItnAction {
  if (params.payment_status !== 'COMPLETE') return { type: 'ignore', reason: `status ${params.payment_status}` };
  const learnerId = params.custom_str1 ?? '';
  if (!UUID.test(learnerId)) return { type: 'ignore', reason: 'no learner id' };
  const token = `once:${params.pf_payment_id}`;
  if (existing?.payfast_token === token) return { type: 'ignore', reason: 'already counted' };
  // Replacing a live monthly subscription would lose the token needed to stop it billing.
  if (existing?.status === 'active') return { type: 'ignore', reason: 'monthly subscription still running: refund due' };

  return {
    type: 'activate',
    values: {
      learner_id: learnerId,
      status: 'cancelled',
      plan: `${plan}_year`,
      payfast_token: token,
      started_at: resumedStart(existing, now),
      next_billing_date: oneYearLater(now),
      cancelled_at: null,
    },
  };
}
