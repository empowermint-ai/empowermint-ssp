// What the "streak" line above the Add button says. A streak day is one completed
// study session (see recompute_user_streaks), NOT a ticked-off to-do, so the line
// is about the study session: warm and specific, never a warning.

export interface NudgeInput {
  streak: number;
  sessionsDone: number;
  sessionsLeft: number;
}

export type Nudge = { key: 'nudgeKeep' | 'nudgeStart' | 'nudgeSafe' | 'nudgeFirstDay'; count: number } | null;

export function pickNudge({ streak, sessionsDone, sessionsLeft }: NudgeInput): Nudge {
  if (sessionsDone > 0) {
    return streak > 0 ? { key: 'nudgeSafe', count: streak } : { key: 'nudgeFirstDay', count: 0 };
  }
  if (sessionsLeft > 0) {
    return streak > 0 ? { key: 'nudgeKeep', count: streak } : { key: 'nudgeStart', count: 0 };
  }
  return null;
}
