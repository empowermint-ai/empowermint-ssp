'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSubjectLabel } from '@/lib/i18n/useSubjectLabel';
import LanguageNotice from '@/components/i18n/LanguageNotice';
import CalculatorNotice from '@/components/CalculatorNotice';
import { hasMultipleLanguages } from '@/config/locales';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import ProgressStrip from '@/components/ProgressStrip';
import SessionTimeSheet from '@/components/SessionTimeSheet';
import CardChevron from '@/components/CardChevron';
import { initialAllowed, isFresh, markInitialUsed } from '@/lib/fresh';
import SharePlanButton from '@/components/SharePlanButton';
import type { PlanPdfExam } from '@/lib/buildPlanPdf';
import { openDatePicker } from '@/lib/openDatePicker';

interface Session {
  id: string;
  subject_id: string;
  subject_name: string;
  confidence_score: number | null;
  exam_date: string | null;
  suggested_start_time: string | null;
  remind: boolean;
  completed: boolean;
  session_order: number;
  topic: string | null;
  topic_completed: boolean;
}

interface AvailableSubject {
  id: string;
  subject_name: string;
  confidence_score: number | null;
  exam_date: string | null;
}

interface NeedsNewDateSubject {
  id: string;
  subject_name: string;
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function NoteIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M4 20h4l10.5-10.5a2.121 2.121 0 00-3-3L5 17v3z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function TodayPlanClient({
  userId,
  todayStr,
  studentName,
  dateLabel,
  initialSessions,
  initialAvailable,
  initialNeedsNewDate,
  allExamsDone,
  exams,
  grade,
  renderedAt,
}: {
  userId: string;
  todayStr: string;
  studentName: string;
  dateLabel: string;
  initialSessions: Session[];
  initialAvailable: AvailableSubject[];
  initialNeedsNewDate: NeedsNewDateSubject[];
  allExamsDone: boolean;
  exams: PlanPdfExam[];
  grade: string | null;
  renderedAt?: number;
}) {
  const router = useRouter();
  const t = useTranslations('plan');
  const subjectLabel = useSubjectLabel();
  const [sessions, setSessions] = useState(initialSessions);
  const [needsNewDate, setNeedsNewDate] = useState(initialNeedsNewDate);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [timeFor, setTimeFor] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [addingDateId, setAddingDateId] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(
    () => new Set(initialSessions.filter((s) => s.topic || s.topic_completed).map((s) => s.id))
  );

  const firstScreen = useRef(initialAllowed('plan')).current;

  useEffect(() => {
    let cancelled = false;

    async function reloadTopics() {
      const { data } = await supabase
        .from('daily_plans')
        .select('id, topic, topic_completed, completed')
        .eq('user_id', userId)
        .eq('plan_date', todayStr);

      if (cancelled || !data) return;

      setSessions((prev) =>
        prev.map((s) => {
          const fresh = data.find((d) => d.id === s.id);
          return fresh
            ? { ...s, topic: fresh.topic, topic_completed: fresh.topic_completed, completed: fresh.completed }
            : s;
        })
      );
      setExpandedTopics((prev) => {
        const next = new Set(prev);
        for (const d of data) {
          if (d.topic || d.topic_completed) next.add(d.id);
        }
        return next;
      });
    }

    // Next.js can restore this page from a stale cached snapshot when
    // navigating back from the timer, which would otherwise show a topic
    // note as blank even though it was already saved on blur. Re-checking
    // the database on mount keeps this screen honest no matter how it was
    // reached.
    // (A page that was just rendered by the server is already current, so it skips this extra call.)
    if (!(firstScreen && isFresh(renderedAt))) reloadTopics();
    markInitialUsed('plan');

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, todayStr]);

  function toggleTopicExpanded(sessionId: string) {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDateStr = tomorrow.toISOString().slice(0, 10);

  async function handleAddSession(subject: AvailableSubject) {
    if (adding) return;
    setAdding(true);

    const nextOrder =
      sessions.length > 0 ? Math.max(...sessions.map((s) => s.session_order)) + 1 : 1;

    const { data, error } = await supabase
      .from('daily_plans')
      .insert({
        user_id: userId,
        subject_id: subject.id,
        plan_date: todayStr,
        session_order: nextOrder,
      })
      .select('id, session_order, completed, suggested_start_time, remind')
      .single();

    setAdding(false);

    if (error || !data) return;

    setSessions((prev) => [
      ...prev,
      {
        id: data.id,
        subject_id: subject.id,
        subject_name: subject.subject_name,
        confidence_score: subject.confidence_score,
        exam_date: subject.exam_date,
        suggested_start_time: data.suggested_start_time,
        remind: data.remind,
        completed: data.completed,
        session_order: data.session_order,
        topic: null,
        topic_completed: false,
      },
    ]);
    setPicking(false);
  }

  async function saveSessionTime(session: Session, time: string, remind: boolean): Promise<boolean> {
    const { error } = await supabase
      .from('daily_plans')
      .update({ suggested_start_time: time, remind, remind_set_at: new Date().toISOString(), reminder_sent_at: null })
      .eq('id', session.id);
    if (error) return false;
    setSessions((prev) => prev.map((s) => (s.id === session.id ? { ...s, suggested_start_time: time, remind } : s)));
    return true;
  }

  async function clearSessionTime(session: Session): Promise<boolean> {
    const { error } = await supabase
      .from('daily_plans')
      .update({ suggested_start_time: null, remind: false, remind_set_at: null, reminder_sent_at: null })
      .eq('id', session.id);
    if (error) return false;
    setSessions((prev) => prev.map((s) => (s.id === session.id ? { ...s, suggested_start_time: null, remind: false } : s)));
    return true;
  }

  async function handleRemoveSession(session: Session) {
    const { error } = await supabase.from('daily_plans').delete().eq('id', session.id);
    if (error) return;

    setSessions((prev) => prev.filter((s) => s.id !== session.id));
  }

  function handleTopicChange(sessionId: string, value: string) {
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, topic: value } : s)));
  }

  async function handleTopicBlur(sessionId: string, value: string) {
    await supabase
      .from('daily_plans')
      .update({ topic: value.trim() || null })
      .eq('id', sessionId);
  }

  async function handleToggleTopicCompleted(session: Session) {
    const next = !session.topic_completed;
    setSessions((prev) =>
      prev.map((s) => (s.id === session.id ? { ...s, topic_completed: next } : s))
    );
    await supabase.from('daily_plans').update({ topic_completed: next }).eq('id', session.id);
  }

  async function handleAddDate(subjectId: string, value: string) {
    if (!value) return;
    if (value < minDateStr) {
      setDateError(t('minDate'));
      return;
    }
    setDateError(null);
    setAddingDateId(subjectId);

    const { error } = await supabase
      .from('exam_dates')
      .insert({ subject_id: subjectId, exam_date: value });

    setAddingDateId(null);

    if (error) return;

    setNeedsNewDate((prev) => prev.filter((s) => s.id !== subjectId));
    router.refresh();
  }

  const doneCount = sessions.filter((x) => x.completed).length;
  const nextSession = sessions.find((x) => !x.completed);
  const summaryLine =
    sessions.length > 0
      ? nextSession
        ? t('summaryNext', { done: doneCount, total: sessions.length, subject: subjectLabel(nextSession.subject_name) })
        : t('summaryDone', { total: sessions.length })
      : needsNewDate.length > 0
        ? t(allExamsDone ? 'summaryExamsDone' : 'summaryNeedDates')
        : t('summaryNone');

  return (
    <>
      {hasMultipleLanguages() && <LanguageNotice />}
      <CalculatorNotice grade={grade} />

      <section className="neu-raised neu-plan-card mt-4 rounded-neu-md px-[16px] py-[14px]">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => setPlanOpen((v) => !v)}
            aria-expanded={planOpen}
            aria-controls="today-plan-body"
            className="flex min-w-0 flex-1 items-center gap-3 text-start"
          >
            <span className="min-w-0">
              <span id="plan-heading" className="block font-heading text-[22px] font-bold tracking-[-0.02em] text-text-primary">{t('cardTitle')}</span>
              <span className="block truncate font-body text-[11.5px] text-text-muted">{summaryLine}</span>
            </span>
          </button>
          {initialAvailable.length > 0 && (
            <button
              type="button"
              onClick={() => setPicking((v) => !v)}
              aria-expanded={picking}
              aria-label={t('addAnother')}
              className="nm-raised rounded-full px-4 py-2 font-heading text-[14px] font-bold text-orange-text"
            >
              {t('addShort')}
            </button>
          )}
          <CardChevron open={planOpen} onClick={() => setPlanOpen((v) => !v)} controls="today-plan-body" labelledBy="plan-heading" />
        </div>

        {picking && initialAvailable.length > 0 && (
          <div className="todo-in mt-3 flex flex-wrap gap-[8px]">
            {initialAvailable.map((subject) => (
              <button
                key={subject.id}
                type="button"
                disabled={adding}
                onClick={() => handleAddSession(subject)}
                className="font-body text-xs rounded-[8px] px-[10px] py-[7px] bg-orange/10 text-orange-text disabled:opacity-50"
              >
                {subjectLabel(subject.subject_name)}
              </button>
            ))}
          </div>
        )}

        {sessions.length > 0 && <ProgressStrip completedFlags={sessions.map((x) => x.completed)} />}

        {planOpen && (
          <div id="today-plan-body" className="todo-in">
      <div className="mt-3 flex items-center gap-2">
        <p className="font-heading font-bold text-[15px] uppercase tracking-[0.6px] text-text-muted">
          {t('heading')}
        </p>
        <SharePlanButton
          studentName={studentName}
          dateLabel={dateLabel}
          sessions={sessions.map((s) => ({ subject_name: s.subject_name, completed: s.completed }))}
          exams={exams}
          iconOnly
        />
      </div>

      <div className="mt-1">
        <p className="font-body text-[12px] text-text-muted mt-[2px]">
          {t('subheading')}
        </p>
      </div>

      <div className="mt-4">
        {sessions.map((session) => {
          const topicOpen = expandedTopics.has(session.id);
          const hasTopicContent = !!session.topic || session.topic_completed;
          return (
          <div
            key={session.id}
            className="bg-field rounded-neu-sm px-[12px] py-[9px] mb-[8px]"
          >
            <div
              onClick={() => router.push(`/timer/${session.id}`)}
              className="flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0 flex-1 flex items-center gap-2">
                <span className="font-heading font-bold text-[13.5px] text-text-primary truncate">
                  {subjectLabel(session.subject_name)}
                </span>
                <span className="font-body text-[11px] text-text-muted whitespace-nowrap">
                  {t('sessionMinutes', { minutes: 25 })}
                </span>
                {session.suggested_start_time && (
                  <span className="font-body text-[11px] font-medium text-orange-text whitespace-nowrap">
                    {session.suggested_start_time.slice(0, 5)}
                  </span>
                )}
              </div>
              {!session.completed && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTimeFor(session.id);
                  }}
                  aria-label={t('sessionTime.set', { subject: subjectLabel(session.subject_name) })}
                  className={`flex items-center justify-center w-[24px] h-[24px] rounded-full flex-shrink-0 ${
                    session.suggested_start_time ? 'text-orange-text' : 'text-text-muted'
                  }`}
                >
                  <ClockIcon />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTopicExpanded(session.id);
                }}
                aria-label={topicOpen ? t('hideNotes') : t('addNotes')}
                className={`flex items-center justify-center w-[24px] h-[24px] rounded-full flex-shrink-0 ${
                  topicOpen || hasTopicContent ? 'text-orange-text' : 'text-text-muted'
                }`}
              >
                <NoteIcon />
              </button>
              <span
                aria-hidden="true"
                className={`flex items-center justify-center w-[30px] h-[30px] rounded-full flex-shrink-0 ${
                  session.completed ? 'bg-done ring-1 ring-transparent dark:ring-[#3C8F6B]' : 'bg-orange'
                }`}
              >
                {session.completed ? (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 7.5L5.5 10L11 3.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M2 1.2L10.5 6L2 10.8V1.2Z" fill="white" />
                  </svg>
                )}
              </span>
              {session.completed ? (
                <span className="w-[22px] h-[22px] flex-shrink-0" aria-hidden="true" />
              ) : (
                <button
                  type="button"
                  aria-label={t('removeSession', { subject: subjectLabel(session.subject_name) })}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveSession(session);
                  }}
                  className="flex items-center justify-center w-[22px] h-[22px] flex-shrink-0 text-text-muted"
                >
                  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M1 1L10 10M10 1L1 10"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              )}
            </div>

            {topicOpen && (
              <div className="neu-pressed mt-[8px] rounded-neu-sm px-[10px] py-[9px]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleTopicCompleted(session)}
                    aria-label={session.topic_completed ? t('markNotDone') : t('markDone')}
                    className={`flex items-center justify-center w-[18px] h-[18px] rounded-[5px] border-[1.5px] flex-shrink-0 ${
                      session.topic_completed ? 'bg-done border-done dark:border-[#3C8F6B]' : 'border-card-border'
                    }`}
                  >
                    {session.topic_completed && (
                      <svg width="11" height="11" viewBox="0 0 11 11" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M2 5.5L4.2 7.7L9 3"
                          stroke="white"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                  <input
                    type="text"
                    value={session.topic ?? ''}
                    onChange={(e) => handleTopicChange(session.id, e.target.value)}
                    onBlur={(e) => handleTopicBlur(session.id, e.target.value)}
                    placeholder={t('topicPlaceholder')}
                    className={`flex-1 min-w-0 bg-transparent px-[10px] py-[6px] font-body text-[12px] outline-none ${
                      session.topic_completed ? 'line-through text-text-muted' : 'text-text-primary'
                    }`}
                  />
                </div>
              </div>
            )}
          </div>
          );
        })}

        {needsNewDate.length > 0 && (
          <div className="mt-2">
            {allExamsDone ? (
              <div className="bg-teal/10 rounded-neu-sm px-[12px] py-[10px] mb-[10px]">
                <p className="font-heading font-bold text-[14px] text-text-primary">
                  {t('allDoneTitle')}
                </p>
                <p className="font-body text-[12px] text-text-muted mt-[4px]">
                  {t('allDoneBody')}
                </p>
              </div>
            ) : (
              <p className="font-heading font-bold text-[10.5px] uppercase text-text-muted mb-2">
                {t('examDone')}
              </p>
            )}
            {dateError && (
              <p className="text-red-600 text-xs text-center mb-2">{dateError}</p>
            )}
            {needsNewDate.map((subject) => (
              <div
                key={subject.id}
                className="bg-field relative flex items-center justify-between rounded-neu-sm px-[14px] py-[11px] mb-[10px]"
              >
                <span className="font-body font-bold text-[13.5px] text-text-primary">
                  {subjectLabel(subject.subject_name)}
                </span>
                <span className="font-body text-xs rounded-[8px] px-[10px] py-[5px] bg-orange/10 text-orange-text whitespace-nowrap">
                  {addingDateId === subject.id ? t('adding') : t('addDate')}
                </span>
                <input
                  type="date"
                  value=""
                  onClick={openDatePicker}
                  onChange={(e) => handleAddDate(subject.id, e.target.value)}
                  className="accent-orange absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </div>
            ))}
            {allExamsDone && (
              <Link
                href="/subjects/manage"
                className="block font-body text-xs text-orange-text text-center underline mt-2"
              >
                {t('updateRanking')}
              </Link>
            )}
          </div>
        )}
      </div>

          </div>
        )}
      </section>

      {timeFor && (() => {
        const target = sessions.find((x) => x.id === timeFor);
        return target ? (
          <SessionTimeSheet
            subject={subjectLabel(target.subject_name)}
            initialTime={target.suggested_start_time}
            initialRemind={target.remind}
            onSave={(time, remind) => saveSessionTime(target, time, remind)}
            onClear={() => clearSessionTime(target)}
            onClose={() => setTimeFor(null)}
          />
        ) : null;
      })()}
    </>
  );
}
