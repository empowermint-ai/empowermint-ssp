'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import ExamTimerEntryCard from '@/components/ExamTimerEntryCard';
import PastExamPapersCard from '@/components/PastExamPapersCard';
import CalculatorEntryCard from '@/components/CalculatorEntryCard';
import { useSwipeTabs } from '@/lib/useSwipeTabs';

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

/** Learn: Exam Prep | Book | Career | Calculator. Book and Career are reserved until they are built. */
export default function LearnTabs({
  learnerId,
  grade,
  initialTab,
}: {
  learnerId: string;
  grade: string | null;
  initialTab?: string;
}) {
  const t = useTranslations('learn');
  const [tab, setTab] = useState<Tab>(isTab(initialTab) ? initialTab : 'exam');
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const { select: choose, bind, slide } = useSwipeTabs(TABS, tab, (next) => {
    setTab(next);
    window.history.replaceState(null, '', `/learn?tab=${next}`);
  });

  // Arrow keys move between tabs, as a tablist should.
  function onKey(event: React.KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length];
    choose(next);
    refs.current[next]?.focus();
  }

  const labels: Record<Tab, string> = {
    exam: t('tabExam'),
    book: t('tabBook'),
    career: t('tabCareer'),
    calculator: t('tabCalculator'),
  };

  return (
    // The whole page area listens, so a swipe works from anywhere, not only on the tab bar.
    <div {...bind} className="min-h-[60vh]">
      <div role="tablist" aria-label={t('tabsLabel')} className="nm-pressed mb-5 flex gap-1 rounded-full p-1">
        {TABS.map((id, i) => (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`learn-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="learn-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => choose(id)}
            onKeyDown={(e) => onKey(e, i)}
            className={`min-w-0 flex-1 truncate rounded-full px-1 py-[9px] font-heading text-[12px] font-bold transition-colors ${
              tab === id ? 'nm-accent text-white' : 'text-text-muted'
            }`}
          >
            {labels[id]}
          </button>
        ))}
      </div>

      <div key={tab} id="learn-panel" role="tabpanel" aria-labelledby={`learn-tab-${tab}`} className={slide}>
        {tab === 'exam' && (
          <>
            <ExamTimerEntryCard />
            <PastExamPapersCard learnerId={learnerId} grade={grade} />
          </>
        )}
        {tab === 'book' && <SoonCard title={t('bookSoonTitle')} body={t('bookSoonBody')} />}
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
