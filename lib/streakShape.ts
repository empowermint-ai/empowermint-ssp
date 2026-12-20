import type { MilestoneRow, StreakRow } from '@/lib/streakMoment';

/** The streak function returns one row (sometimes wrapped in an array). */
export function toStreakRow(data: unknown): StreakRow | null {
  if (!data) return null;
  const row = Array.isArray(data) ? data[0] : data;
  return (row as StreakRow) ?? null;
}

/** A streak_milestone_reached activity row, in the shape the app uses. */
export function toMilestone(
  data: { id: string; created_at: string; metadata: unknown } | null | undefined
): MilestoneRow | null {
  if (!data) return null;
  const meta = (data.metadata ?? {}) as { milestone?: number; streak?: number };
  if (typeof meta.milestone !== 'number') return null;
  return {
    id: data.id,
    created_at: data.created_at,
    milestone: meta.milestone,
    streak: typeof meta.streak === 'number' ? meta.streak : meta.milestone,
  };
}
