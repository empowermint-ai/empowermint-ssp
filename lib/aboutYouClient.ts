import { supabase } from '@/lib/supabaseClient';
import { logActivity } from '@/lib/logActivity';
import { toBirthday, type Birthday } from '@/lib/birthday';
import type { AboutYou } from '@/lib/useAboutYou';

export async function fetchAboutYou(userId: string): Promise<AboutYou | null> {
  const { data, error } = await supabase
    .from('users')
    .select('birth_day, birth_month, city, birthday_prompt_dismissed_at')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    birthday: toBirthday(data.birth_day, data.birth_month),
    city: data.city,
    promptDismissed: data.birthday_prompt_dismissed_at !== null,
  };
}

/**
 * Saves whichever of the two the learner filled in. `answeredPrompt` is set when this came from
 * the invitation card on Plan: they have answered it, so it is not shown again.
 */
export async function saveDetails(
  userId: string,
  { birthday, city }: { birthday?: Birthday; city?: string },
  { previousCity, answeredPrompt }: { previousCity: string | null; answeredPrompt: boolean }
): Promise<boolean> {
  const { error } = await supabase
    .from('users')
    .update({
      ...(birthday && { birth_day: birthday.day, birth_month: birthday.month }),
      ...(city && { city }),
      ...(answeredPrompt && { birthday_prompt_dismissed_at: new Date().toISOString() }),
    })
    .eq('id', userId);
  if (error) return false;
  // The log records that it happened, not which city: removing a city really removes it.
  if (city && city !== previousCity) await logActivity(userId, 'city_set', { first_time: !previousCity });
  return true;
}

/** Removing it also stops the invitation card: the learner has decided, so we do not ask again. */
export async function removeBirthday(userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('users')
    .update({ birth_day: null, birth_month: null, birthday_prompt_dismissed_at: new Date().toISOString() })
    .eq('id', userId);
  return !error;
}

export async function removeCity(userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('users')
    .update({ city: null, birthday_prompt_dismissed_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) return false;
  await logActivity(userId, 'city_removed');
  return true;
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
