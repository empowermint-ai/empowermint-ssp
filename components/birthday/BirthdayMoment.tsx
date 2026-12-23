'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import BirthdayBalloons from '@/components/birthday/BirthdayBalloons';
import AboutYouSheet from '@/components/profile/AboutYouSheet';
import { firstName, isBirthday, type Birthday, type DateWords } from '@/lib/birthday';
import { claimBirthdayCelebration, dismissBirthdayPrompt } from '@/lib/aboutYouClient';
import { NAV_HEIGHT } from '@/lib/layout';

const SHOW_MS = 6500;

// Held outside the component on purpose. Next.js can rebuild this screen while a celebration is
// starting or playing (the first refresh after a page load does), and the new copy has to carry on
// with it instead of finding it already claimed.
const shows = new Map<string, Promise<number>>();

/** When this year's celebration ends (a time in ms), or 0 if it is not to be played. */
function celebrationEnd(userId: string, year: number): Promise<number> {
  const key = `${userId}:${year}`;
  let show = shows.get(key);
  if (!show) {
    show = claimBirthdayCelebration(userId, year).then((first) => (first ? Date.now() + SHOW_MS : 0));
    shows.set(key, show);
  }
  return show;
}

/**
 * The once-a-year balloons and greeting on Today's Plan, and, for a learner who has not told us
 * their birthday or city yet, one small invitation they can turn down for good.
 */
export default function BirthdayMoment({
  userId,
  name,
  birthday: initialBirthday,
  city: initialCity,
  promptDismissed,
  words,
}: {
  userId: string;
  name: string;
  birthday: Birthday | null;
  city: string | null;
  promptDismissed: boolean;
  words: DateWords;
}) {
  const t = useTranslations('birthday');
  const tCity = useTranslations('city');
  const router = useRouter();
  const [birthday, setBirthday] = useState(initialBirthday);
  const [city, setCity] = useState(initialCity);
  const [dismissed, setDismissed] = useState(promptDismissed);
  // What the open sheet asks for, fixed when it opens so saving does not change it mid-way.
  const [asking, setAsking] = useState<{ birthday: boolean; city: boolean } | null>(null);
  const [showUntil, setShowUntil] = useState(0);
  const celebrating = showUntil > Date.now();

  const day = birthday?.day;
  const month = birthday?.month;

  useEffect(() => {
    if (!day || !month) return;
    const now = new Date(); // the learner's own clock, so "today" is their today
    if (!isBirthday({ day, month }, now)) return;
    celebrationEnd(userId, now.getFullYear()).then(setShowUntil);
  }, [userId, day, month]);

  useEffect(() => {
    if (!showUntil) return;
    const timer = setTimeout(() => setShowUntil(0), Math.max(0, showUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [showUntil]);

  const closeSheet = useCallback(() => setAsking(null), []);

  async function dismiss() {
    setDismissed(true);
    // Refresh so a remembered copy of this screen does not bring the card back.
    if (await dismissBirthdayPrompt(userId)) router.refresh();
  }

  const missing = { birthday: !birthday, city: !city };
  const promptShown = !dismissed && (missing.birthday || missing.city);
  const both = missing.birthday && missing.city;
  const cardTitle = both ? tCity('bothCardTitle') : missing.city ? tCity('cardTitle') : t('cardTitle');
  const cardBody = both ? tCity('bothCardBody') : missing.city ? tCity('cardBody') : t('cardBody');

  return (
    <>
      {promptShown && (
        <div className="neu-raised mt-4 rounded-neu-md px-[14px] py-[13px]" data-testid="birthday-prompt">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-[9px] bg-orange/15 text-[17px]">
              {missing.birthday ? '🎈' : '📍'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-[13px] font-bold text-text-primary">{cardTitle}</p>
              <p className="mt-[2px] font-body text-[11.5px] text-text-muted">{cardBody}</p>
            </div>
          </div>
          <div className="mt-[10px] flex gap-2">
            <button type="button" onClick={() => setAsking(missing)} className="neu-raised-accent flex-1 rounded-neu-sm py-[9px] font-heading text-[12.5px] font-bold text-black">
              {missing.birthday && !missing.city ? t('cardAdd') : t('rowAdd')}
            </button>
            <button type="button" onClick={dismiss} className="neu-raised flex-1 rounded-neu-sm py-[9px] font-heading text-[12.5px] font-bold text-text-primary">
              {t('cardDismiss')}
            </button>
          </div>
        </div>
      )}

      {asking && (
        <AboutYouSheet
          userId={userId}
          ask={asking}
          current={{ birthday, city }}
          words={words}
          fromPrompt
          onSaved={(next) => {
            setBirthday(next.birthday);
            setCity(next.city);
            setDismissed(true);
            router.refresh();
          }}
          onClose={closeSheet}
        />
      )}

      {celebrating && <BirthdayBalloons />}

      {/* Always mounted so screen readers announce the greeting. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-5"
        style={{ bottom: `calc(${NAV_HEIGHT}px + 16px + env(safe-area-inset-bottom))` }}
      >
        {celebrating && (
          <p className="bday-message soft-raised max-w-sm rounded-full px-5 py-3 text-center font-body text-[14px] font-semibold text-text-primary">
            {t('happy', { name: firstName(name) })}
          </p>
        )}
      </div>
    </>
  );
}
