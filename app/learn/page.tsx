import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import BottomNav from '@/components/BottomNav';
import LearnTabs from '@/components/learn/LearnTabs';
import { NAV_HEIGHT } from '@/lib/layout';
import { needsLearnerPlus } from '@/lib/learnerPlusGate';

export default async function LearnPage({ searchParams }: { searchParams: { tab?: string } }) {
  const t = await getTranslations('learn');
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('users').select('grade').eq('id', user.id).maybeSingle();
  const examPrepLocked = await needsLearnerPlus(supabase, user.id);

  return (
    <main
      className="min-h-dvh flex flex-col px-[22px] pt-[38px] bg-bg"
      style={{ paddingBottom: `calc(${NAV_HEIGHT}px + 18px + env(safe-area-inset-bottom))` }}
    >
      <h1 className="font-heading font-bold text-[24px] tracking-[-0.025em] text-text-primary">{t('title')}</h1>
      <p className="mt-1 mb-5 font-body text-[13px] text-text-muted">{t('subtitle')}</p>
      <LearnTabs learnerId={user.id} grade={profile?.grade ?? null} initialTab={searchParams.tab} examPrepLocked={examPrepLocked} />
      <BottomNav />
    </main>
  );
}
