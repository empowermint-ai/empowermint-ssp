import { supabase } from '@/lib/supabaseClient';
import type { MilestoneRow, StreakRow } from '@/lib/streakMoment';
import { toMilestone, toStreakRow } from '@/lib/streakShape';

export async function fetchStreak(): Promise<StreakRow | null> {
  const { data, error } = await supabase.rpc('get_my_streak');
  if (error || !data) return null;
  return toStreakRow(data);
}

export async function fetchLatestMilestone(learnerId: string): Promise<MilestoneRow | null> {
  const { data } = await supabase
    .from('activity_log')
    .select('id, created_at, metadata')
    .eq('learner_id', learnerId)
    .eq('event_type', 'streak_milestone_reached')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return toMilestone(data);
}
