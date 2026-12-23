import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getIntlTag } from '@/lib/i18n/intlServer';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import TodayPlanClient from '@/components/TodayPlanClient';
import SettingsMenu from '@/components/SettingsMenu';
import HomeAvatar from '@/components/profile/HomeAvatar';
import BirthdayMoment from '@/components/birthday/BirthdayMoment';
import { dateWords, toBirthday } from '@/lib/birthday';
import { keepTailTogether } from '@/lib/typography';
import InstallAppBanner from '@/components/InstallAppBanner';
import ExamReflectionPrompt from '@/components/ExamReflectionPrompt';
import AppReviewPrompt from '@/components/AppReviewPrompt';
import DeviceRecorder from '@/components/DeviceRecorder';
import ReminderCard from '@/components/push/ReminderCard';
import StreakStatus from '@/components/streak/StreakStatus';
import TodoCard from '@/components/todo/TodoCard';
import ProgressCard from '@/components/progress/ProgressCard';
import { buildProgress } from '@/lib/progress';
import { toMilestone, toStreakRow } from '@/lib/streakShape';
import { TODO_COLUMNS, type Todo } from '@/lib/todo/todos';
import BottomNav from '@/components/BottomNav';
import { NAV_HEIGHT } from '@/lib/layout';
import { nextExamDate } from '@/lib/nextExamDate';
import { priorityScore } from '@/lib/priorityScore';
import { allocateSessions } from '@/lib/allocateSessions';
import { getMaxDailySessions } from '@/lib/dailyPlanLimits';

// Keys under plan.greetings; one is picked at random per visit.
const GREETING_KEYS = ['g1', 'g2', 'g3', 'g4', 'g5'] as const;

export default async function DashboardPage() {
  const t = await getTranslations('plan');
  const intlTag = await getIntlTag();
  const supabase = createSupabaseServerClient();
  // The middleware has just verified this session against Supabase Auth, so the
  // id is read straight from the cookie here and the (network) verification runs
  // alongside the data queries below instead of in front of them - one fewer
  // sequential round trip. RLS still scopes every query to the real session.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) {
    redirect('/login');
  }

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const weekday = today.toLocaleDateString(intlTag, { weekday: 'long' });
  const dayMonth = today.toLocaleDateString(intlTag, { day: 'numeric', month: 'long' });
  const todayFormatted = t('dateLine', { weekday, dayMonth });

  // These queries are all independent of each other, so fire them together
  // instead of one round trip at a time - this is the single biggest lever
  // on how long the dashboard takes to load.
  const [
    { data: verified },
    { data: profile },
    { data: activeSubjects },
    { data: initialPlanRows },
    { count: completedSessionsCount },
    { data: existingReview },
    { data: progressRows },
    { data: openTodos },
    { data: recentDoneTodos },
    { data: streakData },
    { data: milestoneData },
    { data: avatarRow },
    { data: birthdayRow, error: birthdayError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('users')
      .select('username, review_prompt_dismissed_at, grade, student_type, push_enabled')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('subjects')
      .select('id, subject_name, confidence_score, exam_dates(id, exam_date, reflected_at)')
      .eq('user_id', user.id)
      .is('archived_at', null),
    supabase
      .from('daily_plans')
      .select(
        'id, subject_id, session_order, completed, suggested_start_time, remind, topic, topic_completed, subjects(subject_name, confidence_score)'
      )
      .eq('user_id', user.id)
      .eq('plan_date', todayStr)
      .order('session_order', { ascending: true }),
    supabase
      .from('daily_plans')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('completed', true),
    supabase.from('app_reviews').select('id').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('daily_plans')
      .select('subject_id, plan_date, completed, topic_completed')
      .eq('user_id', user.id)
      .lte('plan_date', todayStr)
      .limit(5000),
    // Loaded here (same data centre as the database) rather than by the phone after the page opens.
    supabase
      .from('todos')
      .select(TODO_COLUMNS)
      .eq('learner_id', user.id)
      .eq('completed', false)
      .order('due_date', { ascending: true })
      .order('due_time', { ascending: true, nullsFirst: false })
      .limit(100),
    supabase
      .from('todos')
      .select(TODO_COLUMNS)
      .eq('learner_id', user.id)
      .eq('completed', true)
      .gte('completed_at', new Date(Date.now() - 36 * 3_600_000).toISOString())
      .order('completed_at', { ascending: true }),
    supabase.rpc('get_my_streak'),
    supabase
      .from('activity_log')
      .select('id, created_at, metadata')
      .eq('learner_id', user.id)
      .eq('event_type', 'streak_milestone_reached')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Own query so a database without the profile-photo column just means no photo.
    supabase.from('users').select('avatar_path').eq('id', user.id).maybeSingle(),
    // Likewise: without the birthday columns there is simply no birthday feature.
    supabase.from('users').select('birth_day, birth_month, city, birthday_prompt_dismissed_at').eq('id', user.id).maybeSingle(),
  ]);

  const renderedAt = Date.now();
  const streakRow = toStreakRow(streakData);
  const initialTodos = [...(openTodos ?? []), ...(recentDoneTodos ?? [])] as Todo[];

  if (!verified.user) {
    redirect('/login');
  }

  const username = profile?.username ?? t('fallbackName');
  const greeting = t(`greetings.${GREETING_KEYS[Math.floor(Math.random() * GREETING_KEYS.length)]}`, {
    name: username,
  });

  const subjects = activeSubjects ?? [];

  if (subjects.length === 0) {
    redirect('/subjects');
  }
  if (subjects.some((s) => s.confidence_score === null)) {
    redirect('/subjects/rank');
  }
  // A subject with no exam dates (all finished, next year's not known yet) is
  // fine: the plan page still opens, with the to-do list and an empty plan,
  // and gently offers to add dates when the learner has them.

  const subjectsWithNextExam = subjects.map((s) => ({
    ...s,
    nextExam: nextExamDate(s.exam_dates, todayStr),
  }));

  const needsNewDate = subjectsWithNextExam
    .filter((s) => s.nextExam === null)
    .map((s) => ({ id: s.id, subject_name: s.subject_name }));

  const pendingReflections = subjects.flatMap((s) =>
    s.exam_dates
      .filter((d) => d.exam_date < todayStr && d.reflected_at === null)
      .map((d) => ({
        examDateId: d.id,
        subjectId: s.id,
        subjectName: s.subject_name,
        examDate: d.exam_date,
        confidenceScore: s.confidence_score ?? 3,
      }))
  );

  const upcomingExams = subjectsWithNextExam
    .filter((s) => s.nextExam !== null)
    .sort((a, b) => (a.nextExam! < b.nextExam! ? -1 : 1));

  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const allUpcomingExams = upcomingExams
    .map((s) => {
      const examMs = new Date(`${s.nextExam}T00:00:00Z`).getTime();
      const daysUntil = Math.round((examMs - todayMs) / 86_400_000);
      return { subjectName: s.subject_name, examDate: s.nextExam!, daysUntil };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);

  let planRows = initialPlanRows;

  // Safety net: if the nightly job ever misses a run (or this is a brand new
  // day for an existing account), a learner should never land on a silently
  // blank plan - generate today's sessions on the spot using the same
  // ranking/allocation the nightly job itself uses.
  if ((planRows ?? []).length === 0) {
    const eligible = subjectsWithNextExam.filter((s) => s.nextExam !== null);

    if (eligible.length > 0) {
      const ranked = eligible
        .map((s) => ({
          id: s.id,
          confidenceScore: s.confidence_score ?? 3,
          daysUntilExam: Math.round(
            (new Date(`${s.nextExam}T00:00:00Z`).getTime() - todayMs) / 86_400_000
          ),
          score: priorityScore(s.confidence_score, s.nextExam, todayStr),
        }))
        .sort((a, b) => b.score - a.score);

      const maxDailySessions = getMaxDailySessions(profile?.student_type, profile?.grade);
      const allocations = allocateSessions(ranked, maxDailySessions);

      const rowsToInsert: {
        user_id: string;
        subject_id: string;
        plan_date: string;
        session_order: number;
        is_auto_generated: boolean;
      }[] = [];
      let order = 1;
      for (const { subject, count } of allocations) {
        for (let i = 0; i < count; i++) {
          rowsToInsert.push({
            user_id: user.id,
            subject_id: subject.id,
            plan_date: todayStr,
            session_order: order++,
            is_auto_generated: true,
          });
        }
      }

      if (rowsToInsert.length > 0) {
        const { data: inserted } = await supabase
          .from('daily_plans')
          .insert(rowsToInsert)
          .select('id, subject_id, session_order, completed, suggested_start_time, remind, topic, topic_completed, subjects(subject_name, confidence_score)');
        planRows = inserted ?? [];
      }
    }
  }

  const nextExamBySubjectId = new Map(subjectsWithNextExam.map((s) => [s.id, s.nextExam]));

  const sessions = (planRows ?? []).map((row) => {
    const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
    return {
      id: row.id,
      subject_id: row.subject_id,
      subject_name: subject?.subject_name ?? '',
      confidence_score: subject?.confidence_score ?? null,
      exam_date: nextExamBySubjectId.get(row.subject_id) ?? null,
      suggested_start_time: row.suggested_start_time,
      remind: row.remind,
      completed: row.completed,
      session_order: row.session_order,
      topic: row.topic,
      topic_completed: row.topic_completed,
    };
  });

  const available = subjectsWithNextExam.map((s) => ({
    id: s.id,
    subject_name: s.subject_name,
    confidence_score: s.confidence_score,
    exam_date: s.nextExam,
  }));

  const progress = buildProgress(
    progressRows ?? [],
    subjectsWithNextExam.map((s) => ({ id: s.id, subject_name: s.subject_name, nextExam: s.nextExam })),
    todayStr
  );

  const allExamsDone = subjects.length > 0 && needsNewDate.length === subjects.length;

  const dismissedAt = profile?.review_prompt_dismissed_at
    ? new Date(profile.review_prompt_dismissed_at).getTime()
    : null;
  const dismissedRecently = dismissedAt !== null && Date.now() - dismissedAt < 30 * 24 * 60 * 60 * 1000;

  const showReviewPrompt = (completedSessionsCount ?? 0) >= 5 && !existingReview && !dismissedRecently;

  return (
    <main
      className="min-h-dvh flex flex-col px-[22px] pt-[38px] bg-bg"
      style={{ paddingBottom: `calc(${NAV_HEIGHT}px + 18px + env(safe-area-inset-bottom))` }}
    >
      <div className="mb-1 flex items-center gap-3">
        <HomeAvatar name={username} avatarPath={(avatarRow as { avatar_path?: string | null } | null)?.avatar_path ?? null} />
        <div className="min-w-0 flex-1">
          <h1 className="text-balance font-heading font-semibold text-[20px] leading-[1.2] tracking-[-0.02em] text-text-primary">
            {keepTailTogether(greeting)}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="font-body text-[12.5px] leading-none text-text-muted">{todayFormatted}</p>
            <StreakStatus userId={user.id} showBadge initial={{ streak: streakRow, milestone: toMilestone(milestoneData) }} renderedAt={renderedAt} />
          </div>
        </div>
        <SettingsMenu />
      </div>

      <TodoCard
        userId={user.id}
        sessionsDone={sessions.filter((s) => s.completed).length}
        sessionsLeft={sessions.filter((s) => !s.completed).length}
        initialTodos={initialTodos}
        initialStreak={streakRow?.current_streak ?? 0}
        renderedAt={renderedAt}
      />

      <InstallAppBanner />

      <ReminderCard initialEnabled={profile?.push_enabled ?? false} />

      <DeviceRecorder userId={user.id} />

      <ExamReflectionPrompt initialReflections={pendingReflections} />

      <TodayPlanClient
        userId={user.id}
        todayStr={todayStr}
        studentName={username}
        dateLabel={todayFormatted}
        initialSessions={sessions}
        initialAvailable={available}
        initialNeedsNewDate={needsNewDate}
        allExamsDone={allExamsDone}
        exams={allUpcomingExams}
        grade={profile?.grade ?? null}
        renderedAt={renderedAt}
      />

      {!birthdayError && birthdayRow && (
        <BirthdayMoment
          userId={user.id}
          name={username}
          birthday={toBirthday(birthdayRow.birth_day, birthdayRow.birth_month)}
          city={birthdayRow.city}
          promptDismissed={birthdayRow.birthday_prompt_dismissed_at !== null}
          renderedAt={renderedAt}
          words={dateWords(intlTag)}
        />
      )}

      <ProgressCard progress={progress} />

      {showReviewPrompt && <AppReviewPrompt userId={user.id} />}

      <BottomNav />
    </main>
  );
}
