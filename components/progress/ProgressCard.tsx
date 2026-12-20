'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSubjectLabel } from '@/lib/i18n/useSubjectLabel';
import { splitMinutes, type Progress } from '@/lib/progress';

function Duration({ minutes }: { minutes: number }) {
  const t = useTranslations('progress');
  const { hours, minutes: m } = splitMinutes(minutes);
  if (hours === 0) return <>{t('minutesShort', { minutes: m })}</>;
  return <>{m === 0 ? t('hoursShort', { hours }) : t('hoursMinutesShort', { hours, minutes: m })}</>;
}

/** Quick progress: this week against the plan, then each subject. Collapsed by default. */
export default function ProgressCard({ progress }: { progress: Progress }) {
  const t = useTranslations('progress');
  const subjectLabel = useSubjectLabel();
  const [open, setOpen] = useState(false);
  const empty = progress.totalDone === 0 && progress.weekPlanned === 0;

  const summary = empty ? (
    t('summaryEmpty')
  ) : (
    <>
      {t('summaryWeek', { done: progress.weekDone, total: progress.weekPlanned })} · <Duration minutes={progress.weekMinutes} />
    </>
  );

  return (
    <section className="neu-raised neu-plan-card mt-4 rounded-neu-md px-[16px] py-[14px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="progress-body"
        className="flex w-full items-center gap-3 text-start"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-[22px] font-bold tracking-[-0.02em] text-text-primary">{t('title')}</span>
          <span className="block truncate font-body text-[11.5px] text-text-muted">{summary}</span>
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className={`flex-shrink-0 text-text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M2 4.2L6 8l4-3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div id="progress-body" className="todo-in mt-4">
          {empty ? (
            <p className="font-body text-[13px] text-text-body">{t('empty')}</p>
          ) : (
            <>
              <p className="font-heading text-[10.5px] font-bold uppercase text-text-muted">{t('thisWeek')}</p>
              {progress.subjects.map((s) => {
                const pct = s.weekPlanned > 0 ? Math.round((s.weekDone / s.weekPlanned) * 100) : 0;
                const label = subjectLabel(s.subjectName);
                return (
                  <div key={s.id} className="mt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate font-body text-[13.5px] font-bold text-text-primary">{label}</span>
                      <span className="flex-shrink-0 font-body text-[12px] text-text-muted">
                        {s.weekPlanned > 0 ? t('weekCount', { done: s.weekDone, total: s.weekPlanned }) : t('noneThisWeek')}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={label}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      className="mt-[6px] h-[6px] overflow-hidden rounded-[3px] bg-line"
                    >
                      <div className="h-full rounded-[3px] bg-orange" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-[5px] font-body text-[11.5px] text-text-muted">
                      {t('topicsDone', { count: s.topicsDone })}
                      {s.daysToExam !== null && <> · {t('examIn', { days: s.daysToExam })}</>}
                    </p>
                  </div>
                );
              })}
              <p className="mt-4 border-t border-line pt-3 font-body text-[12px] text-text-body">
                {t('allTime', { count: progress.totalDone })} · <Duration minutes={progress.totalMinutes} />
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
