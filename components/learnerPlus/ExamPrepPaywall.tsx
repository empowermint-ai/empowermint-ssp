'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PLAN_HREF } from '@/lib/learnerPlus';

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
      <Link href={PLAN_HREF} className="neu-raised-accent mt-4 block rounded-full py-3.5 font-heading text-[14px] font-bold text-black">
        {t('subscribe')}
      </Link>
    </section>
  );
}
