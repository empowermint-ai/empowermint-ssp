import { supabase } from '@/lib/supabaseClient';
import type { Birthday } from '@/lib/birthday';

export async function saveBirthday(userId: string, birthday: Birthday): Promise<boolean> {
  const { error } = await supabase
    .from('users')
    .update({ birth_day: birthday.day, birth_month: birthday.month })
    .eq('id', userId);
  return !error;
}

/** Removing it also stops the invitation card: the learner has decided, so we do not ask again. */
export async function removeBirthday(userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('users')
    .update({ birth_day: null, birth_month: null, birthday_prompt_dismissed_at: new Date().toISOString() })
    .eq('id', userId);
  return !error;
}

export async function dismissBirthdayPrompt(userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('users')
    .update({ birthday_prompt_dismissed_at: new Date().toISOString() })
    .eq('id', userId);
  return !error;
}

/**
 * Records this year's celebration and returns true if it had not happened yet, so it plays at most
 * once a year, on any device. If the log cannot be read or written, nothing plays: better a missed
 * surprise than one that repeats every time the app is opened.
 */
export async function claimBirthdayCelebration(userId: string, year: number): Promise<boolean> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('id')
    .eq('learner_id', userId)
    .eq('event_type', 'birthday_celebrated')
    .eq('metadata->>year', String(year))
    .limit(1);
  if (error || data.length > 0) return false;
  const { error: insertError } = await supabase
    .from('activity_log')
    .insert({ learner_id: userId, event_type: 'birthday_celebrated', metadata: { year } });
  return !insertError;
}
