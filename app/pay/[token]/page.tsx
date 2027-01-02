import Logo from '@/components/learnerPlus/Logo';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import PlanPicker from '@/components/learnerPlus/PlanPicker';
import { hasLearnerPlus } from '@/lib/learnerPlus';
import { payfastConfig } from '@/lib/payfast/config';
import { readPayLink } from '@/lib/payfast/link';
import { createSupabaseAdminClient } from '@/lib/supabaseAdminClient';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

// Where a parent pays, without an account. It shows the learner's name and nothing else.
export default async function ParentPayPage({ params }: { params: { token: string } }) {
  const config = payfastConfig();
  if (!config) notFound();

  const t = await getTranslations('learnerPlus');
  const token = decodeURIComponent(params.token);
  const learnerId = readPayLink(token, config.passphrase);
  const admin = createSupabaseAdminClient();
  const [profile, subscription] = learnerId
    ? await Promise.all([
        admin.from('users').select('username').eq('id', learnerId).maybeSingle(),
        admin.from('subscriptions').select('status, next_billing_date').eq('learner_id', learnerId).maybeSingle(),
      ])
    : [null, null];
  const name = profile?.data?.username;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[480px] bg-bg px-[22px] pb-10 pt-[38px] text-center">
      <Logo />
      {!name ? (
        <p className="font-body text-[14px] text-text-muted">{t('linkExpired')}</p>
      ) : hasLearnerPlus(subscription?.data ?? null) ? (
        <p className="font-body text-[14px] text-text-primary">{t('alreadyPlus', { name })}</p>
      ) : (
        <>
          <h1 className="font-heading text-[24px] font-bold tracking-[-0.025em] text-balance text-text-primary">
            {t('parentHeading', { name })}
          </h1>
          <p className="mb-5 mt-2 font-body text-[14px] text-balance text-text-muted">{t('parentIntro', { name })}</p>
          <PlanPicker link={token} />
        </>
      )}
    </main>
  );
}
