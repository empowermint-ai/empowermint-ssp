'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { recalculateTodayPlan } from '@/lib/recalculateTodayPlan';
import { useTranslations } from 'next-intl';
import { useIntlTag } from '@/lib/i18n/intl';
import { PRESET_SUBJECTS, foldForSearch } from '@/lib/i18n/subjects';
import { useSubjectLabel } from '@/lib/i18n/useSubjectLabel';
import { openDatePicker } from '@/lib/openDatePicker';
import { useSwipeTabs } from '@/lib/useSwipeTabs';

const MANAGE_TABS = ['subjects', 'ranking', 'dates'] as const;

interface ExamDate {
  id: string;
  exam_date: string;
}

interface Subject {
  id: string;
  subject_name: string;
  confidence_score: number | null;
  exam_dates: ExamDate[];
}

function sortDates(dates: ExamDate[]): ExamDate[] {
  return [...dates].sort((a, b) => (a.exam_date < b.exam_date ? -1 : 1));
}

function formatDateChip(dateStr: string, intlTag: string): string {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString(intlTag, { day: 'numeric', month: 'short' });
}

export default function ManageSubjectsForm({
  userId,
  initialSubjects,
}: {
  userId: string;
  initialSubjects: Subject[];
}) {
  const t = useTranslations('manage');
  const intlTag = useIntlTag();
  const subjectLabel = useSubjectLabel();
  const [tab, setTab] = useState<'subjects' | 'ranking' | 'dates'>('ranking');
  const { select: chooseTab, bind: swipeBind, slide: tabSlide } = useSwipeTabs(MANAGE_TABS, tab, setTab);
  const [subjects, setSubjects] = useState(
    initialSubjects.map((s) => ({ ...s, exam_dates: sortDates(s.exam_dates) }))
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recalculating, setRecalculating] = useState(false);

  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customValue, setCustomValue] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const addingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;

    async function loadCurrentSubjects() {
      const { data } = await supabase
        .from('subjects')
        .select('id, subject_name, confidence_score, exam_dates(id, exam_date)')
        .eq('user_id', userId)
        .is('archived_at', null)
        .order('created_at', { ascending: true });

      if (!cancelled && data) {
        setSubjects(data.map((s) => ({ ...s, exam_dates: sortDates(s.exam_dates) })));
      }
    }

    // Next.js can restore this page from a stale cached snapshot on browser
    // back navigation, which would otherwise show subjects as missing or
    // stale even though they were already saved. Re-checking the database on
    // mount keeps this screen honest no matter how it was reached.
    loadCurrentSubjects();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDateStr = tomorrow.toISOString().slice(0, 10);

  const filteredOptions = useMemo(() => {
    // Search matches the stored (English) name AND the label in the active language.
    const q = foldForSearch(query.trim());
    const already = new Set(subjects.map((s) => s.subject_name.toLowerCase()));
    return PRESET_SUBJECTS.map((p) => p.name).filter(
      (subj) =>
        !already.has(subj.toLowerCase()) &&
        (q === '' || foldForSearch(subj).includes(q) || foldForSearch(subjectLabel(subj)).includes(q))
    );
  }, [query, subjects, subjectLabel]);

  async function addSubject(name: string, isCustom: boolean) {
    const trimmed = name.trim();
    if (!trimmed || addingSubject) return;
    if (subjects.some((s) => s.subject_name.toLowerCase() === trimmed.toLowerCase())) return;

    setAddingSubject(true);
    setError(null);

    const { data, error: insertError } = await supabase
      .from('subjects')
      .insert({ user_id: userId, subject_name: trimmed, is_custom: isCustom, confidence_score: null })
      .select('id, subject_name, confidence_score')
      .single();

    setAddingSubject(false);

    if (insertError || !data) {
      setError(t('addSubjectError'));
      return;
    }

    setSubjects((prev) => [...prev, { ...data, exam_dates: [] }]);
    setRecalculating(true);
    await recalculateTodayPlan(userId);
    setRecalculating(false);
  }

  function handleSelectOption(name: string) {
    addSubject(name, false);
    setQuery('');
    setDropdownOpen(false);
  }

  function handleAddCustom() {
    addSubject(customValue, true);
    setCustomValue('');
    setShowCustomInput(false);
  }

  async function removeSubject(subject: Subject) {
    setRemovingId(subject.id);
    setError(null);

    const { error: deleteError } = await supabase.from('subjects').delete().eq('id', subject.id);

    setRemovingId(null);

    if (deleteError) {
      setError(t('removeSubjectError'));
      return;
    }

    setSubjects((prev) => prev.filter((s) => s.id !== subject.id));
    setRecalculating(true);
    await recalculateTodayPlan(userId);
    setRecalculating(false);
  }

  async function handleRankChange(subjectId: string, score: number) {
    setSubjects((prev) =>
      prev.map((s) => (s.id === subjectId ? { ...s, confidence_score: score } : s))
    );
    setSavingId(subjectId);
    setError(null);

    const { error: updateError } = await supabase
      .from('subjects')
      .update({ confidence_score: score })
      .eq('id', subjectId);

    if (updateError) {
      setSavingId(null);
      setError(t('saveError'));
      return;
    }

    setRecalculating(true);
    await recalculateTodayPlan(userId);
    setRecalculating(false);
    setSavingId(null);
  }

  async function handleAddDate(subjectId: string, value: string) {
    if (!value) return;
    if (value < minDateStr) {
      setError(t('minDate'));
      return;
    }

    // Some mobile browsers fire a native date input's change event twice for
    // a single selection. Without this guard, two near-simultaneous calls
    // would both read the same stale subjects state before either finishes,
    // both pass the "not already added" check below, and both insert -
    // producing a duplicate exam date. The ref check is synchronous, unlike
    // React state, so it closes that race regardless of what double-fires it.
    if (addingRef.current.has(subjectId)) return;

    const subject = subjects.find((s) => s.id === subjectId);
    if (subject?.exam_dates.some((d) => d.exam_date === value)) return;

    addingRef.current.add(subjectId);
    setAddingId(subjectId);
    setError(null);

    try {
      const { data, error: insertError } = await supabase
        .from('exam_dates')
        .insert({ subject_id: subjectId, exam_date: value })
        .select('id, exam_date')
        .single();

      if (insertError || !data) {
        setError(t('addDateError'));
        return;
      }

      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId ? { ...s, exam_dates: sortDates([...s.exam_dates, data]) } : s
        )
      );

      setRecalculating(true);
      await recalculateTodayPlan(userId);
      setRecalculating(false);
    } finally {
      addingRef.current.delete(subjectId);
      setAddingId(null);
    }
  }

  async function handleRemoveDate(subjectId: string, dateId: string) {
    setError(null);
    const { error: deleteError } = await supabase.from('exam_dates').delete().eq('id', dateId);

    if (deleteError) {
      setError(t('removeDateError'));
      return;
    }

    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId
          ? { ...s, exam_dates: s.exam_dates.filter((d) => d.id !== dateId) }
          : s
      )
    );

    setRecalculating(true);
    await recalculateTodayPlan(userId);
    setRecalculating(false);
  }

  return (
    <div {...swipeBind} className="flex flex-col flex-1 mt-6">
      <div className="nm-pressed flex rounded-neu-sm p-[4px] mb-5">
        <button
          type="button"
          onClick={() => chooseTab('subjects')}
          className={`flex-1 font-heading font-bold text-[11.5px] rounded-neu-sm py-[9px] transition-all ${
            tab === 'subjects' ? 'nm-accent text-white' : 'text-text-muted'
          }`}
        >
          {t('tabSubjects')}
        </button>
        <button
          type="button"
          onClick={() => chooseTab('ranking')}
          className={`flex-1 font-heading font-bold text-[11.5px] rounded-neu-sm py-[9px] transition-all ${
            tab === 'ranking' ? 'nm-accent text-white' : 'text-text-muted'
          }`}
        >
          {t('tabRanking')}
        </button>
        <button
          type="button"
          onClick={() => chooseTab('dates')}
          className={`flex-1 font-heading font-bold text-[11.5px] rounded-neu-sm py-[9px] transition-all ${
            tab === 'dates' ? 'nm-accent text-white' : 'text-text-muted'
          }`}
        >
          {t('tabDates')}
        </button>
      </div>

      {error && <p className="text-red-600 text-xs text-center mb-3">{error}</p>}

      {tab === 'subjects' && (
        <div key="subjects" className={tabSlide}>
          <div className="relative">
            <label className="block font-heading font-bold text-[10.5px] uppercase tracking-[0.6px] text-text-muted mb-1.5">
              {t('addSubjectLabel')}
            </label>
            <input
              type="text"
              placeholder={t('searchPlaceholder')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => setDropdownOpen(true)}
              className="neu-pressed w-full rounded-neu-md px-[14px] py-[13px] font-body text-[14px] text-text-primary outline-none focus:ring-1 focus:ring-orange/40"
            />
            {dropdownOpen && filteredOptions.length > 0 && (
              <div className="neu-raised absolute z-10 mt-1 w-full max-h-56 overflow-y-auto rounded-neu-md">
                {filteredOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className="w-full text-start px-[14px] py-[10px] font-body text-[14px] text-text-primary"
                  >
                    {subjectLabel(opt)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {showCustomInput ? (
            <div className="flex gap-2 mt-3">
              <input
                type="text"
                maxLength={60}
                placeholder={t('customPlaceholder')}
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                className="neu-pressed flex-1 rounded-neu-md px-[14px] py-[13px] font-body text-[14px] text-text-primary outline-none focus:ring-1 focus:ring-orange/40"
              />
              <button
                type="button"
                onClick={handleAddCustom}
                className="neu-raised-accent text-black font-heading font-bold text-[13.5px] rounded-neu-sm px-4"
              >
                {t('add')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCustomInput(true)}
              className="neu-raised w-full text-text-primary font-heading font-bold text-[12.5px] rounded-neu-md py-[11px] mt-3"
            >
              {t('addOwn')}
            </button>
          )}

          <p className="font-heading font-bold text-[10.5px] uppercase tracking-[0.6px] text-text-muted mt-6 mb-2">
            {t('yourSubjects')}
          </p>
          {subjects.map((subject) => (
            <div
              key={subject.id}
              className="neu-raised flex items-center justify-between rounded-neu-sm px-[14px] py-[11px] mb-[9px]"
            >
              <span className="font-body font-bold text-[13.5px] text-text-primary">
                {subjectLabel(subject.subject_name)}
              </span>
              <button
                type="button"
                disabled={removingId === subject.id}
                onClick={() => removeSubject(subject)}
                className="text-text-muted text-lg leading-none px-2 disabled:opacity-40"
                aria-label={t('removeSubjectAria', { subject: subjectLabel(subject.subject_name) })}
              >
                ✕
              </button>
            </div>
          ))}
          <p className="font-body text-[10px] text-text-muted mt-2">
            {t('newSubjectNote')}
          </p>
        </div>
      )}

      {tab === 'ranking' && (
        <div key="ranking" className={tabSlide}>
          <p className="font-body text-[10px] text-text-muted mb-[14px]">
            {t('scale')}
          </p>
          {subjects.map((subject) => (
            <div
              key={subject.id}
              className="neu-raised flex items-center justify-between rounded-neu-sm px-[14px] py-[11px] mb-[10px]"
            >
              <span className="font-body font-bold text-[13.5px] text-text-primary">
                {subjectLabel(subject.subject_name)}
              </span>
              <div className="flex gap-[5px]">
                {[1, 2, 3, 4, 5].map((score) => {
                  const selected = subject.confidence_score === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      disabled={savingId === subject.id}
                      onClick={() => handleRankChange(subject.id, score)}
                      className={`w-5 h-5 rounded-full flex items-center justify-center font-heading font-bold text-[10px] disabled:opacity-50 ${
                        selected ? 'neu-pressed-accent-sm text-white' : 'neu-raised text-text-primary'
                      }`}
                      aria-label={t('scoreAria', { subject: subjectLabel(subject.subject_name), score })}
                    >
                      {score}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'dates' && (
        <div key="dates" className={tabSlide}>
          {subjects.map((subject) => (
            <div
              key={subject.id}
              className="neu-raised rounded-neu-sm px-[14px] py-[11px] mb-[10px]"
            >
              <div className="flex items-center justify-between flex-wrap gap-x-2 gap-y-2">
                <span className="min-w-0 font-body font-bold text-[13.5px] text-text-primary">
                  {subjectLabel(subject.subject_name)}
                </span>
                <div className="relative shrink-0">
                  <span className="font-body text-xs rounded-[8px] px-[10px] py-[5px] bg-orange/10 text-orange-text whitespace-nowrap">
                    {addingId === subject.id ? t('adding') : t('addDate')}
                  </span>
                  <input
                    type="date"
                    value=""
                    onClick={openDatePicker}
                    onChange={(e) => handleAddDate(subject.id, e.target.value)}
                    className="accent-orange absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                  />
                </div>
              </div>

              {subject.exam_dates.length > 0 && (
                <div className="flex flex-wrap gap-[6px] mt-[10px]">
                  {subject.exam_dates.map((d) => (
                    <span
                      key={d.id}
                      className="flex items-center gap-1 font-body text-xs rounded-[8px] ps-[10px] pe-[6px] py-[5px] border-[1.3px] text-navy dark:text-text-primary border-navy dark:border-text-primary"
                    >
                      {formatDateChip(d.exam_date, intlTag)}
                      <button
                        type="button"
                        onClick={() => handleRemoveDate(subject.id, d.id)}
                        aria-label={t('removeDateAria', { date: formatDateChip(d.exam_date, intlTag), subject: subjectLabel(subject.subject_name) })}
                        className="text-text-muted leading-none"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {recalculating && (
        <p className="font-body text-[11px] text-text-muted text-center mt-2">
          {t('updating')}
        </p>
      )}
    </div>
  );
}
