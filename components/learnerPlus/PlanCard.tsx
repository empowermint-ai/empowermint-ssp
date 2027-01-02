'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatBirthday, type DateWords } from '@/lib/birthday';
import { PLAN_HREF, hasLearnerPlus, type Subscription } from '@/lib/learnerPlus';
import { supabase } from '@/lib/supabaseClient';

type Row = Subscription & { plan: string | null };

export interface LearnerPlusProps {
  initial: Row | null;
  words: DateWords;
}

const section = 'mt-6 scroll-mt-4 rounded-neu-md px-[18px] py-[16px]';
const label = 'font-body text-[12px] font-bold uppercase tracking-[0.5px]';

/** "Your plan" on the profile: the free plan with its offer, or the Learner Plus card. */
export default function PlanCard({ userId, learnerPlus }: { userId: string; learnerPlus: LearnerPlusProps | null }) {
  // Null means payments are switched off, so there is nothing to sell or manage yet.
  return learnerPlus ? <Selling userId={userId} {...learnerPlus} /> : <Free selling={false} />;
}

function Free({ selling, cancelled }: { selling: boolean; cancelled?: boolean }) {
  const tProfile = useTranslations('profile');
  const tPlus = useTranslations('learnerPlus');
  return (
    <section id="plan" className={`neu-raised ${section}`} aria-labelledby="plan-heading">
      <h2 id="plan-heading" className={`${label} text-text-muted`}>
        {tProfile('planTitle')}
      </h2>
      <div className="mt-2 flex items-baseline justify-between gap-3">
        <p className="font-heading text-[20px] font-bold text-text-primary">{tProfile('planFree')}</p>
        <p className="font-body text-[13px] text-text-muted">{tProfile('planPriceFree')}</p>
      </div>
      <p className="mt-2 font-body text-[13px] leading-relaxed text-text-body">
        {selling ? tPlus('planBodyPaid') : tProfile('planBody')}
      </p>
      {cancelled && <p className="mt-2 font-body text-[13px] text-text-primary">{tPlus('cancelled')}</p>}
      {selling ? (
        <Link href={PLAN_HREF} className="neu-raised-accent mt-4 block rounded-full py-3.5 text-center font-heading text-[14px] font-bold text-black">
          {tPlus('subscribe')}
        </Link>
      ) : (
        <p className="mt-3 rounded-neu-sm bg-orange/10 px-3 py-2 font-body text-[12.5px] font-medium text-orange-text">
          {tProfile('planSoon')}
        </p>
      )}
    </section>
  );
}

// It only ever reads the subscription; after a cancel request it waits for PayFast's notification
// to change the row rather than changing anything itself.
function Selling({ userId, initial, words }: { userId: string } & LearnerPlusProps) {
  const t = useTranslations('learnerPlus');
  const [subscription, setSubscription] = useState(initial);
  const [step, setStep] = useState<'idle' | 'confirm' | 'sending' | 'sent'>('idle');
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('status, plan, next_billing_date')
      .eq('learner_id', userId)
      .maybeSingle();
    if (error || !alive.current) return;
    setSubscription(data as Row | null);
  }, [userId]);

  // Next.js can show this screen from an old snapshot, so always check again.
  useEffect(() => {
    alive.current = true;
    refresh();
    return () => {
      alive.current = false;
    };
  }, [refresh]);

  // PayFast's notification usually lands within a few seconds of the request.
  useEffect(() => {
    if (step !== 'sent' || subscription?.status !== 'active') return;
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries >= 20) clearInterval(timer);
      refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [step, subscription?.status, refresh]);

  async function cancel() {
    setStep('sending');
    setFailed(false);
    const response = await fetch('/api/payfast/cancel', { method: 'POST' }).catch(() => null);
    if (response?.ok) {
      setStep('sent');
    } else {
      setStep('idle');
      setFailed(true);
      refresh();
    }
  }

  if (!hasLearnerPlus(subscription)) return <Free selling cancelled={subscription?.status === 'cancelled'} />;

  const active = subscription!.status === 'active';
  const yearly = !!subscription!.plan?.endsWith('_year');
  const [, month, day] = (subscription!.next_billing_date ?? '').split('-').map(Number);
  const date = month && day ? formatBirthday({ day, month }, words) : null;
  const line = 'font-body text-[13px] text-white/75';
  const quiet = 'rounded-full px-4 py-2.5 font-heading text-[12.5px] font-bold disabled:opacity-60';

  return (
    <section
      id="plan"
      data-testid="learner-plus"
      aria-labelledby="plan-heading"
      className={`${section} relative overflow-hidden bg-[#17171A] text-white shadow-[var(--shadow-card)] ring-1 ring-orange/60`}
    >
      {/* A warm glow from the corner, so the paid plan feels like something to have. */}
      <span aria-hidden className="pointer-events-none absolute -end-16 -top-20 h-52 w-52 rounded-full bg-orange/30 blur-3xl" />
      <p className="relative inline-flex items-center gap-1.5 rounded-full bg-orange px-3 py-1 font-heading text-[11px] font-bold text-black">
        <span aria-hidden>★</span> {t('title')}
      </p>
      <h2 id="plan-heading" className="relative mt-3 font-heading text-[20px] font-bold leading-snug text-white">
        {t('planOpen')}
      </h2>
      <div className="relative mt-2" aria-live="polite">
        {active && date && <p className={line}>{t('nextPayment', { date })}</p>}
        {!active && date && <p className={line}>{t(yearly ? 'yearUntil' : 'keepsUntil', { date })}</p>}
        {!active && !yearly && <p className={`${line} mt-1`}>{t('againAfter')}</p>}
      </div>
      <Link href="/learn?tab=book" className="relative mt-4 block rounded-full bg-orange py-3.5 text-center font-heading text-[14px] font-bold text-black">
        {t('readBook')}
      </Link>

      {active && (
        <div className="relative mt-2 text-center">
          {step === 'sent' ? (
            <p className={line}>{t('cancelSent')}</p>
          ) : step === 'idle' ? (
            <button type="button" className={`${quiet} text-white/60`} onClick={() => setStep('confirm')}>
              {t('cancel')}
            </button>
          ) : (
            <>
              <p className="font-body text-[13px]">{t('confirmCancel')}</p>
              {date && <p className={`${line} mb-2`}>{t('keepsUntil', { date })}</p>}
              <div className="flex justify-center gap-3">
                <button type="button" className={`${quiet} border border-white/40`} disabled={step === 'sending'} onClick={cancel}>
                  {t('confirmYes')}
                </button>
                <button type="button" className={`${quiet} bg-white text-black`} disabled={step === 'sending'} onClick={() => setStep('idle')}>
                  {t('keep')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {failed && <p className="relative mt-3 font-body text-[12.5px] text-orange">{t('error')}</p>}
    </section>
  );
}
