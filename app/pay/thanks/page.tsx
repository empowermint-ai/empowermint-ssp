import Logo from '@/components/learnerPlus/Logo';
import { getTranslations } from 'next-intl/server';

export default async function ParentThanksPage() {
  const t = await getTranslations('learnerPlus');
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-bg px-[38px] text-center">
      <Logo />
      <h1 className="font-heading text-[25px] font-bold tracking-[-0.025em] text-text-primary">{t('thanksTitle')}</h1>
      <p className="mt-3 font-body text-[14px] text-balance text-text-muted">{t('thanksBody')}</p>
    </main>
  );
}
