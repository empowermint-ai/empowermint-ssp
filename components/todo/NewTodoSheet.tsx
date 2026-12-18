'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getLocaleConfig } from '@/config/locales';
import { parseTodo, toDateStr } from '@/lib/todo/parseTodo';
import { pickNudge, type NudgeInput } from '@/lib/todo/nudge';
import { useSpeech } from '@/lib/todo/useSpeech';
import { addTodo, removeTodo, shrinkPhoto, updateTodo, type Todo } from '@/lib/todo/todos';
import { openDatePicker } from '@/lib/openDatePicker';
import { fetchReminderSettings, pushSupported } from '@/lib/push/client';
import { isIOSDevice } from '@/lib/installPrompt';
import ReminderSheet from '@/components/push/ReminderSheet';

const DEFAULT_TIME = '14:00';

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.3" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

/** The "New to-do" bottom sheet. Voice is the lead way in; typing is always there as the fallback. */
export default function NewTodoSheet({
  userId,
  streak = 0,
  sessions,
  initialDate,
  editing,
  onClose,
  onAdded,
  onDeleted,
}: {
  userId: string;
  streak?: number;
  /** Leave out (as the calendar does) to skip the streak line. */
  sessions?: Omit<NudgeInput, 'streak'>;
  /** The day to start on, e.g. the date picked in the calendar. */
  initialDate?: string;
  /** Edit this to-do instead of making a new one. */
  editing?: Todo;
  onClose: () => void;
  /** Called with the new to-do, or with the saved one when editing. */
  onAdded: (todo: Todo) => void;
  onDeleted?: (todo: Todo) => void;
}) {
  const t = useTranslations('todo');
  const locale = useLocale();
  const intl = getLocaleConfig(locale).intl;
  const [entered, setEntered] = useState(false);
  const [raw, setRaw] = useState(editing?.text ?? '');
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [timeOverride, setTimeOverride] = useState<string | null | undefined>(undefined); // undefined = follow what was said
  const [note, setNote] = useState(editing?.note ?? '');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [pushOn, setPushOn] = useState<boolean | null>(null); // null = still checking
  const [remindOverride, setRemindOverride] = useState<boolean | undefined>(editing ? editing.remind : undefined);
  const [notifySheet, setNotifySheet] = useState(false);
  const textRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const speech = useSpeech(intl.split('-u-')[0], setRaw, setRaw);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  useEffect(() => {
    // With no microphone to lead with, typing is the first thing to do.
    if (speech.supported === false) {
      const id = setTimeout(() => textRef.current?.focus(), 250);
      return () => clearTimeout(id);
    }
  }, [speech.supported]);

  const refreshPush = () => fetchReminderSettings().then((s) => setPushOn(!!s?.enabled));
  useEffect(() => {
    refreshPush();
  }, []);

  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview); }, [photoPreview]);

  const now = new Date();
  const todayStr = toDateStr(now);
  const tomorrowStr = toDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  // Editing keeps the words exactly as they are; only a new to-do is read for "tomorrow at 5pm".
  const parsed = useMemo(() => (editing ? { text: raw, date: null, time: null } : parseTodo(raw)), [raw, editing]);
  const date = dateOverride ?? parsed.date ?? editing?.due_date ?? initialDate ?? todayStr;
  const time =
    timeOverride === undefined ? (editing ? (editing.due_time?.slice(0, 5) ?? null) : (parsed.time ?? DEFAULT_TIME)) : timeOverride;
  const understood = !editing && dateOverride === null && timeOverride === undefined && (parsed.date || parsed.time);

  const dateLabel = (d: string) =>
    d === todayStr
      ? t('today')
      : d === tomorrowStr
        ? t('tomorrow')
        : new Date(`${d}T12:00:00`).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' });

  // A reminder is only offered for a time the learner actually chose (said it, or set it),
  // never for the 14:00 default, so it never becomes a reminder for everything.
  const timeIsDefault = !editing && timeOverride === undefined && !parsed.time;
  const remind = !!time && pushOn === true && (remindOverride ?? !timeIsDefault);

  const nudge = sessions ? pickNudge({ streak, ...sessions }) : null;
  const canSubmit = parsed.text.trim().length > 0 && !saving;

  async function submit() {
    if (!canSubmit) return;
    setSaving(true);
    setError(false);
    if (editing) {
      const saved = await updateTodo(userId, editing, {
        text: parsed.text.trim(),
        due_date: date,
        due_time: time || null,
        note: note.trim() || null,
        remind,
      });
      setSaving(false);
      if (!saved) return setError(true);
      return onAdded(saved);
    }
    const todo = await addTodo(userId, {
      text: parsed.text.trim(),
      due_date: date,
      due_time: time || null,
      note: note.trim() || null,
      photo,
      remind,
    });
    setSaving(false);
    if (!todo) {
      setError(true);
      return;
    }
    onAdded(todo);
  }

  async function deleteIt() {
    if (!editing || saving) return;
    setSaving(true);
    if (await removeTodo(editing)) onDeleted?.(editing);
    else {
      setSaving(false);
      setError(true);
    }
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    const blob = await shrinkPhoto(file);
    if (!blob) return;
    setPhoto(blob);
    setPhotoPreview(URL.createObjectURL(blob));
  }

  function chip(active: boolean) {
    return `rounded-full px-4 py-[9px] font-heading text-[13px] font-bold transition-colors ${
      active ? 'bg-orange text-white' : 'border border-input-border text-text-primary'
    }`;
  }

  const micMessage =
    speech.error === 'denied' ? t('micBlocked') : speech.error === 'nothing' ? t('micNothing') : speech.error === 'failed' ? t('micFailed') : null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-200"
        style={{ opacity: entered ? 1 : 0 }}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? t('editTitle') : t('sheetTitle')}
        className="soft-raised fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[94dvh] max-w-xl overflow-y-auto rounded-t-[28px] px-[22px] pb-[max(22px,env(safe-area-inset-bottom))] pt-3 transition-transform duration-300"
        style={{ transform: entered ? 'translateY(0)' : 'translateY(100%)' }}
      >
        <div className="mb-2 flex justify-center">
          <span className="h-[4px] w-10 rounded-full bg-line" />
        </div>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-heading text-[20px] font-semibold text-text-primary">{editing ? t('editTitle') : t('sheetTitle')}</h2>
          <button type="button" onClick={onClose} aria-label={t('close')} className="flex h-9 w-9 items-center justify-center rounded-full text-[22px] leading-none text-text-muted">
            ×
          </button>
        </div>

        {speech.supported && !editing && (
          <div className="flex flex-col items-center pb-2 pt-2">
            <button
              type="button"
              onClick={speech.listening ? speech.stop : speech.start}
              aria-label={t('speak')}
              className={`relative flex h-[52px] w-[52px] items-center justify-center rounded-full nm-accent ${speech.listening ? 'nm-accent-on' : ''} text-white`}
            >
              {speech.listening && <span aria-hidden="true" className="todo-listen absolute inset-0 rounded-full border-2 border-orange" />}
              <MicIcon />
            </button>
            <p className="mt-2 font-body text-[13px] font-medium text-text-body" role="status">
              {speech.listening ? t('listening') : t('speak')}
            </p>
            {micMessage && <p className="mt-1 text-center font-body text-[12.5px] text-text-muted">{micMessage}</p>}
          </div>
        )}

        <label className="mt-2 block">
          <span className="sr-only">{t('textLabel')}</span>
          <input
            ref={textRef}
            type="text"
            value={raw}
            maxLength={300}
            onChange={(e) => setRaw(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={t('textPlaceholder')}
            enterKeyHint="done"
            className="neu-pressed w-full rounded-neu-sm px-4 py-[13px] font-body text-text-primary outline-none"
          />
        </label>

        {understood && (
          <p key={`${date}${time}`} className="todo-in mt-2 font-body text-[12.5px] font-medium text-teal">
            ✓ {t('gotIt', { when: `${dateLabel(date)}${time ? `, ${time}` : ''}` })}
          </p>
        )}

        <p className="mt-4 mb-2 font-heading text-[12px] font-bold uppercase tracking-[0.5px] text-text-muted">{t('when')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={chip(date === todayStr)} onClick={() => setDateOverride(todayStr)}>
            {t('today')}
          </button>
          <button type="button" className={chip(date === tomorrowStr)} onClick={() => setDateOverride(tomorrowStr)}>
            {t('tomorrow')}
          </button>
          <span className="relative inline-block">
            <span className={`block ${chip(date !== todayStr && date !== tomorrowStr)}`}>
              {date !== todayStr && date !== tomorrowStr ? dateLabel(date) : t('pickDate')}
            </span>
            <input
              type="date"
              value={date}
              min={editing && editing.due_date < todayStr ? editing.due_date : todayStr}
              aria-label={t('pickDate')}
              onClick={openDatePicker}
              onChange={(e) => e.target.value && setDateOverride(e.target.value)}
              className="accent-orange absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </span>
          <span className="ml-auto flex items-center gap-2">
            {time && (
              <button type="button" onClick={() => setTimeOverride(null)} className="font-body text-[12px] text-text-muted underline">
                {t('clearTime')}
              </button>
            )}
            <input
              type="time"
              value={time ?? ''}
              aria-label={t('time')}
              onChange={(e) => setTimeOverride(e.target.value || null)}
              className="neu-pressed rounded-neu-sm px-3 py-[8px] font-body text-text-primary outline-none"
            />
          </span>
        </div>

        {time && pushOn !== null && (
          <div className="mt-3">
            {pushOn ? (
              <button
                type="button"
                role="switch"
                aria-checked={remind}
                onClick={() => setRemindOverride(!remind)}
                className="flex w-full items-center justify-between gap-3 py-1 text-start font-body text-[13.5px] text-text-body"
              >
                <span>{t('remindLabel')}</span>
                <span className={`relative h-[26px] w-[46px] flex-shrink-0 rounded-full transition-colors ${remind ? 'bg-orange' : 'nm-pressed'}`}>
                  <span
                    className={`absolute top-[3px] h-[20px] w-[20px] rounded-full bg-white shadow transition-all ${remind ? 'start-[23px]' : 'start-[3px]'}`}
                  />
                </span>
              </button>
            ) : pushSupported() ? (
              <div className="flex items-center justify-between gap-3 font-body text-[13px] text-text-muted">
                <span>{t('remindNeedsOn')}</span>
                <button type="button" onClick={() => setNotifySheet(true)} className="nm-raised rounded-full px-4 py-[7px] font-heading text-[12.5px] font-bold text-orange-text">
                  {t('remindTurnOn')}
                </button>
              </div>
            ) : isIOSDevice() ? (
              <p className="font-body text-[12.5px] text-text-muted">{t('remindIos')}</p>
            ) : null}
          </div>
        )}

        <textarea
          value={note}
          maxLength={1000}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('notePlaceholder')}
          aria-label={t('noteLabel')}
          className="neu-pressed mt-4 w-full resize-none rounded-neu-sm px-4 py-3 font-body text-text-primary outline-none"
        />

        {!editing && (
          <>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        {photoPreview ? (
          <div className="mt-3 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoPreview} alt="" className="h-[52px] w-[52px] rounded-[12px] object-cover" />
            <span className="font-body text-[13px] text-text-body">{t('photoAdded')}</span>
            <button
              type="button"
              onClick={() => { setPhoto(null); setPhotoPreview(null); if (fileRef.current) fileRef.current.value = ''; }}
              className="ml-auto font-body text-[12.5px] text-text-muted underline"
            >
              {t('removePhoto')}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} className="mt-3 flex items-center gap-2 py-2 font-body text-[13.5px] font-medium text-text-body">
            <CameraIcon />
            {t('attach')}
          </button>
        )}

          </>
        )}

        {nudge && (
          <p className="mt-3 text-center font-body text-[13px] font-medium text-orange-text">
            {t(nudge.key, { count: nudge.count })}
          </p>
        )}
        {error && <p className="mt-2 text-center font-body text-[12.5px] text-error">{t('saveError')}</p>}

        <button
          type="button"
          disabled={!canSubmit}
          onClick={submit}
          className="neu-raised-accent mt-3 w-full rounded-full py-4 font-heading text-[14px] font-bold text-black disabled:opacity-50"
        >
          {editing ? (saving ? t('savingChanges') : t('saveChanges')) : saving ? t('saving') : t('submit')}
        </button>
        {editing && (
          <button type="button" disabled={saving} onClick={deleteIt} className="mt-2 w-full py-3 font-body text-[13.5px] font-medium text-error disabled:opacity-50">
            {t('deleteTodo')}
          </button>
        )}
      </div>
      {notifySheet && (
        <ReminderSheet
          onClose={() => {
            setNotifySheet(false);
            refreshPush();
          }}
        />
      )}
    </>
  );
}
