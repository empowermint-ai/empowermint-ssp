import Logo from '@/components/learnerPlus/Logo';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import NavArrows from '@/components/NavArrows';
import PlanPicker from '@/components/learnerPlus/PlanPicker';
import { hasLearnerPlus } from '@/lib/learnerPlus';
import { payfastConfig } from '@/lib/payfast/config';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export default async function UpgradePage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  // Nothing to buy where payments are off, or for someone who already has it.
  if (!payfastConfig()) redirect('/profile#plan');
  const { data } = await supabase
    .from('subscriptions')
    .select('status, next_billing_date')
    .eq('learner_id', user.id)
    .maybeSingle();
  if (hasLearnerPlus(data)) redirect('/profile#plan');

  const t = await getTranslations('learnerPlus');

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[480px] bg-bg px-[22px] pb-10 pt-[38px] text-center">
      <NavArrows showForward={false} />
      <div className="mt-2">
        <Logo />
      </div>
      <h1 className="mt-4 font-heading text-[26px] font-bold tracking-[-0.025em] text-text-primary">{t('title')}</h1>
      <p className="mb-5 mt-1 font-body text-[14px] text-text-muted">{t('upgradeIntro')}</p>
      <PlanPicker />
    </main>
  );
}
