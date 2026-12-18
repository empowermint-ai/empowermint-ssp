'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { applyUpdate, newerVersionAvailable } from '@/lib/appUpdate';

const CHECK_EVERY_MS = 10 * 60 * 1000;

/**
 * Installed apps stay open in the background for days, so a learner can be running an old
 * version without knowing. This notices a newer deploy and offers a one-tap Refresh.
 */
export default function UpdateBanner() {
  const t = useTranslations('update');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (!stopped && (await newerVersionAvailable())) setReady(true);
    };
    const first = setTimeout(check, 4000);
    const timer = setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!ready) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-[88px] z-[60] mx-auto flex w-[calc(100%-32px)] max-w-[398px] items-center justify-between gap-3 rounded-neu-md bg-card px-4 py-3 shadow-card"
    >
      <span className="font-body text-[13.5px] text-text-primary">{t('ready')}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          applyUpdate();
        }}
        className="nm-accent flex-shrink-0 rounded-full px-5 py-[9px] font-heading text-[13px] font-bold text-white disabled:opacity-70"
      >
        {busy ? t('refreshing') : t('refresh')}
      </button>
    </div>
  );
}
