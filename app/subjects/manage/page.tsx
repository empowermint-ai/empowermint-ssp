import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import NavArrows from '@/components/NavArrows';
import ManageSubjectsForm from '@/components/ManageSubjectsForm';
import BottomNav from '@/components/BottomNav';
import LearnerPlusCard from '@/components/learnerPlus/LearnerPlusCard';
import { dateWords } from '@/lib/birthday';
import { getIntlTag } from '@/lib/i18n/intlServer';
import { payfastConfig } from '@/lib/payfast/config';
import { NAV_HEIGHT } from '@/lib/layout';

export default async function ManageSubjectsPage() {
  const t = await getTranslations('manage');
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: subjects } = await supabase
    .from('subjects')
    .select('id, subject_name, confidence_score, exam_dates(id, exam_date)')
    .eq('user_id', user.id)
    .is('archived_at', null)
    .order('created_at', { ascending: true });

  if (!subjects || subjects.length === 0) {
    redirect('/subjects');
  }

  // Learner Plus is hidden wherever PayFast is not set up (see lib/payfast/config.ts).
  const learnerPlus = payfastConfig()
    ? {
        initial: (
          await supabase.from('subscriptions').select('status, next_billing_date').eq('learner_id', user.id).maybeSingle()
        ).data,
        words: dateWords(await getIntlTag()),
      }
    : null;

  return (
    <main
      className="min-h-dvh flex flex-col px-[38px] pt-8 bg-bg"
      style={{ paddingBottom: `calc(${NAV_HEIGHT}px + 32px + env(safe-area-inset-bottom))` }}
    >
      <div className="mb-3">
        <NavArrows showForward={false} />
      </div>

      <p className="font-heading font-bold text-[10px] uppercase text-text-muted">{t('eyebrow')}</p>
      <h1 className="font-heading font-bold text-[21px] tracking-[-0.025em] text-text-primary mt-3">
        {t('title')}
      </h1>

      <ManageSubjectsForm userId={user.id} initialSubjects={subjects} />
      {learnerPlus && <LearnerPlusCard userId={user.id} {...learnerPlus} />}

      <BottomNav />
    </main>
  );
}
