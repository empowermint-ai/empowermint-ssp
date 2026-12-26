import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasLearnerPlus } from './learnerPlus';
import { payfastConfig } from './payfast/config';

/**
 * True when this learner should be shown the paywall. Never true where payments are switched off,
 * so nobody is locked out of something they have no way to buy. If the subscription cannot be
 * read, the learner is let in: better than shutting out someone who has paid.
 */
export async function needsLearnerPlus(supabase: SupabaseClient, learnerId: string): Promise<boolean> {
  if (!payfastConfig()) return false;
  const { data, error } = await supabase
    .from('subscriptions')
    .select('status, next_billing_date')
    .eq('learner_id', learnerId)
    .maybeSingle();
  return !error && !hasLearnerPlus(data);
}
