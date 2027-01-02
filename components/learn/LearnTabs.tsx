'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import ExamTimerEntryCard from '@/components/ExamTimerEntryCard';
import PastExamPapersCard from '@/components/PastExamPapersCard';
import CalculatorEntryCard from '@/components/CalculatorEntryCard';
import ExamPrepPaywall from '@/components/learnerPlus/ExamPrepPaywall';
import BookChapters from '@/components/book/BookChapters';
import { useSwipeTabs } from '@/lib/useSwipeTabs';
import SegmentedTabs from '@/components/SegmentedTabs';

const TABS = ['exam', 'book', 'career', 'calculator'] as const;
type Tab = (typeof TABS)[number];

function isTab(v: string | null | undefined): v is Tab {
  return !!v && (TABS as readonly string[]).includes(v);
}

function SoonCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="neu-raised rounded-neu-md px-[18px] py-[22px] text-center">
      <p className="font-heading text-[15px] font-bold text-text-primary">{title}</p>
      <p className="mt-2 font-body text-[13px] leading-relaxed text-text-muted">{body}</p>
    </div>
  );
}

/** Learn: Exam Prep | Book | Career | Calculator. Career is reserved until it is built. */
export default function LearnTabs({
  learnerId,
  grade,
  initialTab,
  examPrepLocked,
}: {
  learnerId: string;
  grade: string | null;
  initialTab?: string;
  examPrepLocked: boolean;
}) {
  const t = useTranslations('learn');
  const [tab, setTab] = useState<Tab>(isTab(initialTab) ? initialTab : 'exam');

  const { select: choose, bind, slide } = useSwipeTabs(TABS, tab, (next) => {
    setTab(next);
    window.history.replaceState(null, '', `/learn?tab=${next}`);
  });

  const labels: Record<Tab, string> = {
    exam: t('tabExam'),
    book: t('tabBook'),
    career: t('tabCareer'),
    calculator: t('tabCalculator'),
  };

  return (
    // The whole page area listens, so a swipe works from anywhere, not only on the tab bar.
    <div {...bind} className="min-h-[60vh]">
      <SegmentedTabs
        tabs={TABS.map((id) => ({ id, label: labels[id] }))}
        value={tab}
        onSelect={choose}
        ariaLabel={t('tabsLabel')}
        idPrefix="learn-tab"
        panelId="learn-panel"
        className="mb-5"
      />

      <div key={tab} id="learn-panel" role="tabpanel" aria-labelledby={`learn-tab-${tab}`} className={slide}>
        {tab === 'exam' && examPrepLocked && <ExamPrepPaywall grade={grade} />}
        {tab === 'exam' && !examPrepLocked && (
          <>
            <ExamTimerEntryCard />
            <PastExamPapersCard learnerId={learnerId} grade={grade} />
          </>
        )}
        {tab === 'book' && <BookChapters learnerId={learnerId} />}
        {tab === 'career' && <SoonCard title={t('careerSoonTitle')} body={t('careerSoonBody')} />}
        {tab === 'calculator' && (
          <>
            <CalculatorEntryCard kind="scientific" />
            <CalculatorEntryCard kind="financial" />
          </>
        )}
      </div>
    </div>
  );
}
