'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { PLAN_HREF } from '@/lib/learnerPlus';

/** Shown when a learner reaches for something that needs Learner Plus. */
export default function UpgradeDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('book');
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="upgrade-title"
      onClose={onClose}
      // A tap on the dimmed area around the card closes it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="w-[min(340px,calc(100vw-40px))] rounded-neu-md bg-card p-0 text-center shadow-[var(--shadow-card)] backdrop:bg-black/50"
    >
      <div className="px-5 py-6">
        <p id="upgrade-title" className="font-heading text-[16px] font-bold text-text-primary">
          {t('upgradeTitle')}
        </p>
        <p className="mt-2 font-body text-[13px] leading-relaxed text-text-muted">{t('upgradeBody')}</p>
        <Link href={PLAN_HREF} className="neu-raised-accent mt-4 block rounded-full py-3.5 font-heading text-[14px] font-bold text-black">
          {t('upgradeCta')}
        </Link>
        <button type="button" className="mt-2 px-4 py-2 font-heading text-[13px] font-bold text-text-muted" onClick={onClose}>
          {t('upgradeLater')}
        </button>
      </div>
    </dialog>
  );
}
