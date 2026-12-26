'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/Button';

/** Shown in place of Exam Prep to learners without Learner Plus. */
export default function ExamPrepPaywall({ grade }: { grade: string | null }) {
  const t = useTranslations('learnerPlus');

  return (
    <section data-testid="exam-prep-paywall" className="neu-raised rounded-neu-md px-[18px] py-[22px] text-center">
      <h2 className="font-heading text-[15px] font-bold text-text-primary">{t('examPrepTitle')}</h2>
      {/* Past papers only open in Grade 12, so nobody else is sold them. */}
      <p className="mt-2 font-body text-[13px] leading-relaxed text-text-muted">
        {t(grade === 'Grade 12' ? 'examPrepBody' : 'examPrepBodyTimer')}
      </p>
      <p className="mt-2 mb-4 font-body text-[13px] text-text-primary">{t('price')}</p>
      <form method="post" action="/api/payfast/checkout">
        <Button type="submit">{t('subscribe')}</Button>
      </form>
    </section>
  );
}
