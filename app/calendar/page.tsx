import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import CalendarGrid from '@/components/CalendarGrid';
import NavArrows from '@/components/NavArrows';
import BottomNav from '@/components/BottomNav';
import { NAV_HEIGHT } from '@/lib/layout';

export default async function CalendarPage() {
  const t = await getTranslations('calendar');
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: subjects }, { data: planRows }, { data: todoRows }] = await Promise.all([
    supabase
      .from('subjects')
      .select('id, subject_name, exam_dates(exam_date)')
      .eq('user_id', user.id)
      .is('archived_at', null),
    supabase
      .from('daily_plans')
      .select('id, plan_date, completed, subject_id, subjects(subject_name)')
      .eq('user_id', user.id),
    supabase
      .from('todos')
      .select('id, text, due_date, due_time, note, photo_url, completed, completed_at, remind')
      .eq('learner_id', user.id)
      .gte('due_date', since)
      .order('due_time', { ascending: true, nullsFirst: false })
      .limit(1000),
  ]);

  const exams = (subjects ?? []).flatMap((s) =>
    s.exam_dates.map((d) => ({ date: d.exam_date, subject_name: s.subject_name }))
  );

  const subjectOptions = (subjects ?? []).map((s) => ({ id: s.id, subject_name: s.subject_name }));

  const sessions = (planRows ?? []).map((row) => {
    const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
    return {
      id: row.id,
      date: row.plan_date,
      subject_id: row.subject_id,
      subject_name: subject?.subject_name ?? '',
      completed: row.completed,
    };
  });

  return (
    <main
      className="min-h-dvh flex flex-col px-[22px] pt-[38px] bg-bg"
      style={{ paddingBottom: `calc(${NAV_HEIGHT}px + 18px + env(safe-area-inset-bottom))` }}
    >
      <div className="flex items-center gap-3">
        <NavArrows showForward={false} />
        <div>
          <p className="font-heading font-bold text-[15px] uppercase tracking-[0.6px] text-text-muted">
            {t('title')}
          </p>
          <p className="font-body text-[12px] text-text-muted mt-[2px]">
            {t('subtitle')}
          </p>
        </div>
      </div>

      <CalendarGrid
        exams={exams}
        sessions={sessions}
        subjects={subjectOptions}
        todos={todoRows ?? []}
        userId={user.id}
      />

      <BottomNav />
    </main>
  );
}
