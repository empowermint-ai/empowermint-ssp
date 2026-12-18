'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getLocaleConfig } from '@/config/locales';
import { useLanguage } from '@/components/i18n/LanguageProvider';
import LanguageSheet from '@/components/i18n/LanguageSheet';
import ReminderSheet from '@/components/push/ReminderSheet';
import InstallInstructionsModal from '@/components/InstallInstructionsModal';
import NavArrows from '@/components/NavArrows';
import { applyUpdate, newerVersionAvailable } from '@/lib/appUpdate';
import { useInstallPromptState } from '@/lib/installPrompt';
import { supabase } from '@/lib/supabaseClient';

function Chevron() {
  return (
    <svg className="rtl:-scale-x-100 flex-shrink-0 text-text-muted" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
      <path d="M1 1L7 7L1 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Row({
  label,
  value,
  onClick,
  href,
  last,
  danger,
}: {
  label: string;
  value?: string;
  onClick?: () => void;
  href?: string;
  last?: boolean;
  danger?: boolean;
}) {
  const cls = `flex w-full items-center justify-between gap-3 px-[18px] py-[15px] text-start font-body text-[14.5px] ${
    last ? '' : 'border-b border-line'
  } ${danger ? 'text-error font-medium' : 'text-text-primary'}`;
  const inner = (
    <>
      <span>{label}</span>
      {!danger && (
        <span className="flex min-w-0 items-center gap-2">
          {value && <span className="truncate text-[13px] text-text-muted">{value}</span>}
          <Chevron />
        </span>
      )}
    </>
  );
  return href ? (
    <a href={href} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

/** Profile: your plan, payment method, and the app's settings in one place. */
export default function ProfileClient({ name, grade }: { name: string; grade: string | null }) {
  const router = useRouter();
  const t = useTranslations('profile');
  const tSettings = useTranslations('settings');
  const { locale, enabled } = useLanguage();
  const { canInstall, isIOS, isStandalone, promptInstall } = useInstallPromptState();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest'>('idle');
  async function checkUpdates() {
    setUpdateStatus('checking');
    if (await newerVersionAvailable()) return applyUpdate();
    setUpdateStatus('latest');
    setTimeout(() => setUpdateStatus('idle'), 3000);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  async function install() {
    if (canInstall) await promptInstall();
    else setInstallOpen(true);
  }

  const initial = (name.trim()[0] ?? '?').toUpperCase();

  return (
    <>
      <NavArrows showForward={false} />

      <div className="mt-5 flex items-center gap-4">
        <span
          aria-hidden="true"
          className="flex h-[56px] w-[56px] flex-shrink-0 items-center justify-center rounded-full bg-orange font-heading text-[22px] font-bold text-black"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <h1 className="truncate font-heading text-[24px] font-bold tracking-[-0.025em] text-text-primary">
            {name || t('title')}
          </h1>
          <p className="font-body text-[13px] text-text-muted">{grade ?? t('title')}</p>
        </div>
      </div>

      <section className="neu-raised mt-6 rounded-neu-md px-[18px] py-[16px]" aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="font-body text-[12px] font-bold uppercase tracking-[0.5px] text-text-muted">
          {t('planTitle')}
        </h2>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <p className="font-heading text-[20px] font-bold text-text-primary">{t('planFree')}</p>
          <p className="font-body text-[13px] text-text-muted">{t('planPriceFree')}</p>
        </div>
        <p className="mt-2 font-body text-[13px] leading-relaxed text-text-body">{t('planBody')}</p>
        <p className="mt-3 rounded-neu-sm bg-orange/10 px-3 py-2 font-body text-[12.5px] font-medium text-orange-text">
          {t('planSoon')}
        </p>
      </section>

      <section className="neu-raised mt-4 rounded-neu-md px-[18px] py-[16px]" aria-labelledby="pay-heading">
        <h2 id="pay-heading" className="font-body text-[12px] font-bold uppercase tracking-[0.5px] text-text-muted">
          {t('paymentTitle')}
        </h2>
        <p className="mt-2 font-body text-[14px] text-text-primary">{t('paymentNone')}</p>
        <p className="mt-1 font-body text-[12.5px] text-text-muted">{t('paymentBody')}</p>
      </section>

      <section className="neu-raised mt-4 overflow-hidden rounded-neu-md">
        {enabled.length > 1 && (
          <Row label={tSettings('language')} value={getLocaleConfig(locale).nativeName} onClick={() => setLanguageOpen(true)} />
        )}
        <Row label={t('notifications')} onClick={() => setReminderOpen(true)} />
        {!isStandalone && <Row label={tSettings('addToHome')} onClick={install} />}
        <Row label={tSettings('manage')} onClick={() => router.push('/subjects/manage')} />
        <Row label={t('account')} onClick={() => router.push('/account')} />
        <Row label={t('checkUpdates')} value={updateStatus === 'checking' ? t('checking') : updateStatus === 'latest' ? t('upToDate') : undefined} onClick={checkUpdates} />
        <Row label={t('help')} href="mailto:ebrahim@empowermint.co.za" />
        <Row label={tSettings('logout')} onClick={logout} danger last />
      </section>

      {languageOpen && <LanguageSheet source="settings" onClose={() => setLanguageOpen(false)} />}
      {reminderOpen && <ReminderSheet onClose={() => setReminderOpen(false)} />}
      {installOpen && <InstallInstructionsModal isIOS={isIOS} onClose={() => setInstallOpen(false)} />}
    </>
  );
}
