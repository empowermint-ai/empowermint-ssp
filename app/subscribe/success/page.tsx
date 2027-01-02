import Logo from '@/components/learnerPlus/Logo';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import BirthdayBalloons, { BirthdayCluster } from '@/components/birthday/BirthdayBalloons';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

// Where PayFast sends the learner back to. It celebrates straight away and writes nothing: the
// subscription is switched on by PayFast's notification (app/api/payfast/itn).
export default async function SubscribeSuccessPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const t = await getTranslations('learnerPlus');

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-[38px] text-center bg-bg">
      <BirthdayBalloons />
      <Logo />
      <div className="mb-4">
        <BirthdayCluster />
      </div>
      <h1 className="font-heading font-bold text-[25px] tracking-[-0.025em] text-balance text-text-primary">
        {t('welcomeTitle')}
      </h1>
      <p className="font-body text-[14px] text-balance text-text-muted mt-3">{t('welcomeBody')}</p>
      <Link
        href="/learn?tab=book"
        className="neu-raised-accent mt-8 w-full max-w-[320px] rounded-full py-4 font-heading font-bold text-[14px] text-black"
      >
        {t('readBook')}
      </Link>
      <Link href="/profile#plan" className="mt-3 px-4 py-2 font-heading text-[13px] font-bold text-text-muted">
        {t('toPlan')}
      </Link>
    </main>
  );
}
