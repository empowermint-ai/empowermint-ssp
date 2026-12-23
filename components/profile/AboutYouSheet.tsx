'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import TextField from '@/components/TextField';
import { removeBirthday, removeCity, saveDetails } from '@/lib/aboutYouClient';
import { daysInMonth, type Birthday, type DateWords } from '@/lib/birthday';
import { CITY_MAX, cleanCity } from '@/lib/city';

export interface Details {
  birthday: Birthday | null;
  city: string | null;
}

/**
 * Birthday (day and month, no year, on purpose) and/or city. Profile opens it for one of the two;
 * the invitation on Plan opens it for whatever is still missing.
 */
export default function AboutYouSheet({
  userId,
  ask,
  current,
  words,
  fromPrompt = false,
  onSaved,
  onClose,
}: {
  userId: string;
  ask: { birthday?: boolean; city?: boolean };
  current: Details;
  words: DateWords;
  fromPrompt?: boolean;
  /** Called with everything as it now stands. */
  onSaved: (details: Details) => void;
  onClose: () => void;
}) {
  const t = useTranslations('birthday');
  const tCity = useTranslations('city');
  const [entered, setEntered] = useState(false);
  const [day, setDay] = useState(current.birthday?.day ?? 0);
  const [month, setMonth] = useState(current.birthday?.month ?? 0);
  const [city, setCity] = useState(current.city ?? '');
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

  const both = !!ask.birthday && !!ask.city;
  const title = both ? tCity('bothTitle') : ask.city ? tCity('title') : t('sheetTitle');
  const dayCount = month ? daysInMonth(month) : 31;

  const newBirthday = ask.birthday && day && month ? { day, month } : undefined;
  const newCity = (ask.city && cleanCity(city)) || undefined;
  const halfADate = !!ask.birthday && !day !== !month;
  const canSave = !busy && !halfADate && !!(newBirthday || newCity);
  const removable = both ? false : ask.city ? !!current.city : !!current.birthday;

  async function run(action: Promise<boolean>, result: Details) {
    setBusy(true);
    setFailed(false);
    const ok = await action;
    setBusy(false);
    if (!ok) return setFailed(true);
    onSaved(result);
    onClose();
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    run(saveDetails(userId, { birthday: newBirthday, city: newCity }, { previousCity: current.city, answeredPrompt: fromPrompt }), {
      birthday: newBirthday ?? current.birthday,
      city: newCity ?? current.city,
    });
  }

  function remove() {
    if (ask.city) run(removeCity(userId), { ...current, city: null });
    else run(removeBirthday(userId), { ...current, birthday: null });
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
        aria-label={title}
        className="soft-raised fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[94dvh] max-w-xl overflow-y-auto rounded-t-[28px] px-[22px] pb-[max(24px,env(safe-area-inset-bottom))] pt-3 text-start transition-transform duration-200"
        style={{ transform: entered ? 'translateY(0)' : 'translateY(100%)' }}
      >
        <div className="mb-3 flex justify-center">
          <span className="h-[4px] w-10 rounded-full bg-line" />
        </div>
        <h2 className="mb-1 font-heading text-[18px] font-semibold text-text-primary">{title}</h2>

        <form onSubmit={save}>
          {ask.birthday && (
            <>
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
            </>
          )}

          {ask.city && (
            <div className={ask.birthday ? 'mt-4' : 'mt-3'}>
              <TextField
                id="about-you-city"
                label={tCity('label')}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={tCity('placeholder')}
                maxLength={CITY_MAX}
                autoComplete="address-level2"
                autoCapitalize="words"
                dir="auto"
              />
              <p className="mt-1.5 font-body text-[12px] text-text-muted">{tCity('hint')}</p>
            </div>
          )}

          {failed && (
            <p role="alert" className="mt-3 font-body text-[12.5px] text-error">
              {t('error')}
            </p>
          )}

          <button
            type="submit"
            disabled={!canSave}
            className="neu-raised-accent mt-5 w-full rounded-full py-[13px] font-heading text-[13.5px] font-bold text-black disabled:opacity-60"
          >
            {t('save')}
          </button>
        </form>

        {removable && (
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="neu-raised mt-[10px] w-full rounded-full py-[13px] font-heading text-[13.5px] font-bold text-text-primary disabled:opacity-60"
          >
            {ask.city ? tCity('remove') : t('remove')}
          </button>
        )}
      </div>
    </>
  );
}
