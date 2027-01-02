'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

type Plan = 'year' | 'month';

/** What you get, the two prices, and the way to pay. Used by the learner and by a parent. */
export default function PlanPicker({ link }: { /** Set on the parent's page. */ link?: string }) {
  const t = useTranslations('learnerPlus');
  const [plan, setPlan] = useState<Plan>('year');
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null);

  async function askParent() {
    setShared(null);
    const response = await fetch('/api/payfast/parent-link', { method: 'POST' }).catch(() => null);
    const url: string | undefined = response?.ok ? (await response.json()).url : undefined;
    if (!url) return setShared('failed');
    const text = t('shareText');
    if (navigator.share) {
      // Closing the share sheet without sending is not an error.
      await navigator.share({ text, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(`${text} ${url}`).then(
        () => setShared('copied'),
        () => setShared('failed')
      );
    }
  }

  return (
    <>
      <ul className="neu-raised rounded-neu-md px-[18px] py-[16px] text-start">
        {(['benefitBook', 'benefitTimer', 'benefitPapers'] as const).map((key) => (
          <li key={key} className="flex items-start gap-3 py-1.5 font-body text-[13.5px] text-text-primary">
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" className="mt-0.5 shrink-0 text-orange">
              <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t(key)}
          </li>
        ))}
      </ul>

      <form method="post" action="/api/payfast/checkout" className="mt-4">
        {link && <input type="hidden" name="link" value={link} />}
        <fieldset className="flex flex-col gap-3">
          {(['year', 'month'] as const).map((id) => (
            <label
              key={id}
              className={`neu-raised flex cursor-pointer items-center gap-3 rounded-neu-md px-[16px] py-[14px] text-start ring-2 ${
                plan === id ? 'ring-orange' : 'ring-transparent'
              }`}
            >
              <input type="radio" name="plan" value={id} checked={plan === id} onChange={() => setPlan(id)} className="h-5 w-5 accent-[#F9903F]" />
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-[16px] font-bold text-text-primary">{t(id === 'year' ? 'yearPrice' : 'monthPrice')}</span>
                <span className="block font-body text-[12px] text-text-muted">{t(id === 'year' ? 'yearNote' : 'monthNote')}</span>
              </span>
              {id === 'year' && (
                <span className="rounded-full bg-[#00665E] px-2.5 py-1 font-heading text-[11px] font-bold text-white">{t('yearBadge')}</span>
              )}
            </label>
          ))}
        </fieldset>

        <label className="mt-4 block text-start font-body text-[13px] font-medium text-text-primary">
          {t('email')}
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            className="mt-1.5 w-full rounded-neu-sm bg-field px-4 py-3.5 font-body text-[16px] text-text-primary outline-none focus:ring-2 focus:ring-orange"
          />
        </label>

        <button type="submit" className="neu-raised-accent mt-4 w-full rounded-full py-4 font-heading text-[15px] font-bold text-black">
          {t('pay')}
        </button>
        <p className="mt-2 font-body text-[12px] leading-snug text-text-muted">{t('secure')}</p>
      </form>

      {!link && (
        <>
          <button type="button" onClick={askParent} className="neu-raised mt-4 w-full rounded-full py-4 font-heading text-[14px] font-bold text-text-primary">
            {t('askParent')}
          </button>
          {shared && (
            <p role="status" className="mt-2 font-body text-[12.5px] text-text-muted">
              {t(shared === 'copied' ? 'linkCopied' : 'linkError')}
            </p>
          )}
        </>
      )}
    </>
  );
}
