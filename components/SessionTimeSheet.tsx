'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

const QUICK = [
  { key: 'afterSchool', time: '15:30' },
  { key: 'evening', time: '18:00' },
  { key: 'night', time: '20:00' },
] as const;

/** Bottom sheet to choose when a study session will happen, with an optional reminder. */
export default function SessionTimeSheet({
  subject,
  initialTime,
  initialRemind,
  onSave,
  onClear,
  onClose,
}: {
  subject: string;
  initialTime: string | null;
  initialRemind: boolean;
  onSave: (time: string, remind: boolean) => Promise<boolean>;
  onClear: () => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useTranslations('plan.sessionTime');
  const [entered, setEntered] = useState(false);
  const [time, setTime] = useState(initialTime ? initialTime.slice(0, 5) : '');
  const [remind, setRemind] = useState(initialTime ? initialRemind : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  async function run(action: () => Promise<boolean>) {
    setBusy(true);
    setError(false);
    const ok = await action();
    setBusy(false);
    if (ok) onClose();
    else setError(true);
  }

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
        aria-label={t('title', { subject })}
        className="soft-raised fixed inset-x-0 bottom-0 z-50 mx-auto max-w-xl rounded-t-[28px] px-[22px] pb-[max(22px,env(safe-area-inset-bottom))] pt-3 transition-transform duration-300"
        style={{ transform: entered ? 'translateY(0)' : 'translateY(100%)' }}
      >
        <div className="mb-3 flex justify-center">
          <span className="h-[4px] w-10 rounded-full bg-line" />
        </div>
        <h2 className="font-heading text-[18px] font-semibold text-text-primary">{t('title', { subject })}</h2>

        <div className="mt-4 flex gap-2">
          {QUICK.map((q) => (
            <button
              key={q.key}
              type="button"
              onClick={() => setTime(q.time)}
              className={`flex-1 rounded-full px-2 py-[10px] font-body text-[12.5px] font-medium ${
                time === q.time ? 'bg-orange text-white' : 'bg-field text-text-body'
              }`}
            >
              {t(q.key)}
              <span className="block text-[11px] opacity-80">{q.time}</span>
            </button>
          ))}
        </div>

        <label className="mt-4 flex items-center justify-between gap-3 font-body text-[14px] text-text-primary">
          <span>{t('pick')}</span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="neu-input rounded-neu-sm bg-transparent px-3 py-2 font-body text-[15px] text-text-primary"
          />
        </label>

        <label className="mt-4 flex items-center gap-3 font-body text-[13.5px] text-text-body">
          <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} className="h-[18px] w-[18px] accent-orange" />
          {t('remind')}
        </label>

        {error && <p className="mt-3 font-body text-[12.5px] text-error">{t('error')}</p>}

        <button
          type="button"
          disabled={busy || !time}
          onClick={() => run(() => onSave(time, remind))}
          className="neu-raised-accent mt-5 w-full rounded-full py-[14px] font-heading text-[14px] font-bold text-black disabled:opacity-50"
        >
          {t('save')}
        </button>
        {initialTime && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(onClear)}
            className="mt-1 w-full py-3 font-body text-[13.5px] font-medium text-text-muted disabled:opacity-50"
          >
            {t('clear')}
          </button>
        )}
      </div>
    </>
  );
}
