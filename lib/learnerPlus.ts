// Who has Learner Plus. Every locked feature must ask here rather than read `status` itself:
// cancelling stops future payments, but the month already paid for is still the learner's.

export interface Subscription {
  status: 'active' | 'cancelled' | 'past_due';
  /** The day the next payment falls due, which is also the day a cancelled subscription ends. */
  next_billing_date: string | null;
}

export function hasLearnerPlus(subscription: Subscription | null, now = new Date()): boolean {
  if (!subscription) return false;
  if (subscription.status === 'active') return true;
  if (subscription.status !== 'cancelled' || !subscription.next_billing_date) return false;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(now);
  return today < subscription.next_billing_date;
}

/** Where every "get Learner Plus" link goes. It falls back to the profile where payments are off. */
export const PLAN_HREF = '/upgrade';
