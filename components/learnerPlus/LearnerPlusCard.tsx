'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Button';
import { formatBirthday, type DateWords } from '@/lib/birthday';
import { hasLearnerPlus, type Subscription } from '@/lib/learnerPlus';
import { supabase } from '@/lib/supabaseClient';

// Learner Plus on the Manage screen. It only ever reads the subscription; after a cancel request
// it waits for PayFast's notification to change the row rather than changing anything itself.
export default function LearnerPlusCard({
  userId,
  initial,
  words,
}: {
  userId: string;
  initial: Subscription | null;
  words: DateWords;
}) {
  const t = useTranslations('learnerPlus');
  const [subscription, setSubscription] = useState(initial);
  const [step, setStep] = useState<'idle' | 'confirm' | 'sending' | 'sent'>('idle');
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('status, next_billing_date')
      .eq('learner_id', userId)
      .maybeSingle();
    if (error || !alive.current) return null;
    setSubscription(data);
    return data as Subscription | null;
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

  const active = subscription?.status === 'active';
  // Cancelled, but the month already paid for has not run out.
  const paidUp = !active && hasLearnerPlus(subscription);
  const [, month, day] = (subscription?.next_billing_date ?? '').split('-').map(Number);
  const date = month && day ? formatBirthday({ day, month }, words) : null;

  return (
    <section data-testid="learner-plus" className="neu-raised rounded-neu-md px-[16px] py-[16px] mt-6">
      <h2 className="font-heading font-bold text-[15px] text-text-primary">{t('title')}</h2>

      {active ? (
        <>
          <p className="font-body text-[13px] text-text-primary mt-1">{t('active')}</p>
          {date && <p className="font-body text-[12.5px] text-text-muted mt-1">{t('nextPayment', { date })}</p>}
          <div className="mt-3" aria-live="polite">
            {step === 'sent' ? (
              <p className="font-body text-[13px] text-text-muted">{t('cancelSent')}</p>
            ) : step === 'idle' ? (
              <Button variant="secondary" onClick={() => setStep('confirm')}>
                {t('cancel')}
              </Button>
            ) : (
              <>
                <p className="font-body text-[13px] text-text-primary mb-1">{t('confirmCancel')}</p>
                {date && <p className="font-body text-[12.5px] text-text-muted mb-3">{t('keepsUntil', { date })}</p>}
                <div className="flex gap-3">
                  <Button variant="destructive" loading={step === 'sending'} onClick={cancel}>
                    {t('confirmYes')}
                  </Button>
                  <Button variant="secondary" disabled={step === 'sending'} onClick={() => setStep('idle')}>
                    {t('keep')}
                  </Button>
                </div>
              </>
            )}
          </div>
        </>
      ) : paidUp && date ? (
        <>
          <p className="font-body text-[13px] text-text-primary mt-1">{t('cancelled')}</p>
          <p className="font-body text-[13px] text-text-primary mt-1">{t('keepsUntil', { date })}</p>
          {/* Subscribing now would charge again for days already paid for. */}
          <p className="font-body text-[12.5px] text-text-muted mt-1">{t('againAfter')}</p>
        </>
      ) : (
        <>
          {subscription?.status === 'cancelled' && (
            <p className="font-body text-[13px] text-text-primary mt-1">{t('cancelled')}</p>
          )}
          <p className="font-body text-[13px] text-text-muted mt-1 mb-3">{t('price')}</p>
          <form method="post" action="/api/payfast/checkout">
            <Button type="submit">{t('subscribe')}</Button>
          </form>
        </>
      )}

      {failed && <p className="font-body text-[12.5px] text-orange-text mt-3">{t('error')}</p>}
    </section>
  );
}
