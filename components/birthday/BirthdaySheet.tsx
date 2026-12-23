'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { daysInMonth, type Birthday, type DateWords } from '@/lib/birthday';
import { removeBirthday, saveBirthday } from '@/lib/birthdayClient';

/** Day and month pickers (no year, on purpose). Opened from Profile and from the Plan invitation. */
export default function BirthdaySheet({
  userId,
  current,
  words,
  onSaved,
  onClose,
}: {
  userId: string;
  current: Birthday | null;
  words: DateWords;
  /** Called with the new birthday, or null after it was removed. */
  onSaved: (birthday: Birthday | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations('birthday');
  const [entered, setEntered] = useState(false);
  const [day, setDay] = useState(current?.day ?? 0);
  const [month, setMonth] = useState(current?.month ?? 0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const dayCount = month ? daysInMonth(month) : 31;

  async function run(action: Promise<boolean>, result: Birthday | null) {
    setBusy(true);
    setFailed(false);
    const ok = await action;
    setBusy(false);
    if (!ok) return setFailed(true);
    onSaved(result);
    onClose();
  }

  const select = 'neu-input w-full min-w-0 rounded-neu-sm bg-transparent px-3 py-[11px] font-body text-[14px] text-text-primary';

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
        aria-label={t('sheetTitle')}
        className="soft-raised fixed inset-x-0 bottom-0 z-50 mx-auto max-w-xl rounded-t-[28px] px-[22px] pb-[max(24px,env(safe-area-inset-bottom))] pt-3 text-start transition-transform duration-200"
        style={{ transform: entered ? 'translateY(0)' : 'translateY(100%)' }}
      >
        <div className="mb-3 flex justify-center">
          <span className="h-[4px] w-10 rounded-full bg-line" />
        </div>
        <h2 className="mb-1 font-heading text-[18px] font-semibold text-text-primary">{t('sheetTitle')}</h2>
        <p className="mb-4 font-body text-[12.5px] text-text-muted">{t('sheetBody')}</p>

        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <label className="min-w-0 font-body text-[12px] text-text-muted">
            {t('day')}
            <select value={day} onChange={(e) => setDay(Number(e.target.value))} className={`${select} mt-1`}>
              <option value={0} disabled>
                –
              </option>
              {Array.from({ length: dayCount }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 font-body text-[12px] text-text-muted">
            {t('month')}
            <select
              value={month}
              onChange={(e) => {
                const next = Number(e.target.value);
                setMonth(next);
                // 31 March then "April" must not leave an impossible date selected.
                if (day > daysInMonth(next)) setDay(daysInMonth(next));
              }}
              className={`${select} mt-1`}
            >
              <option value={0} disabled>
                –
              </option>
              {words.months.map((monthName, i) => (
                <option key={i + 1} value={i + 1}>
                  {monthName}
                </option>
              ))}
            </select>
          </label>
        </div>

        {failed && (
          <p role="alert" className="mt-3 font-body text-[12.5px] text-error">
            {t('error')}
          </p>
        )}

        <button
          type="button"
          disabled={busy || !day || !month}
          onClick={() => run(saveBirthday(userId, { day, month }), { day, month })}
          className="neu-raised-accent mt-5 w-full rounded-full py-[13px] font-heading text-[13.5px] font-bold text-black disabled:opacity-60"
        >
          {t('save')}
        </button>
        {current && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(removeBirthday(userId), null)}
            className="neu-raised mt-[10px] w-full rounded-full py-[13px] font-heading text-[13.5px] font-bold text-text-primary disabled:opacity-60"
          >
            {t('remove')}
          </button>
        )}
      </div>
    </>
  );
}
