'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import BirthdayBalloons from '@/components/birthday/BirthdayBalloons';
import BirthdaySheet from '@/components/birthday/BirthdaySheet';
import { firstName, isBirthday, type Birthday, type DateWords } from '@/lib/birthday';
import { claimBirthdayCelebration, dismissBirthdayPrompt } from '@/lib/birthdayClient';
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
 * Everything birthday on Today's Plan: the once-a-year balloons and greeting, and, for a learner
 * who has not told us yet, a small invitation they can turn down for good.
 */
export default function BirthdayMoment({
  userId,
  name,
  birthday: initialBirthday,
  promptDismissed,
  words,
}: {
  userId: string;
  name: string;
  birthday: Birthday | null;
  promptDismissed: boolean;
  words: DateWords;
}) {
  const t = useTranslations('birthday');
  const router = useRouter();
  const [birthday, setBirthday] = useState(initialBirthday);
  const [dismissed, setDismissed] = useState(promptDismissed);
  const [sheetOpen, setSheetOpen] = useState(false);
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

  const closeSheet = useCallback(() => setSheetOpen(false), []);

  async function dismiss() {
    setDismissed(true);
    // Refresh so a remembered copy of this screen does not bring the card back.
    if (await dismissBirthdayPrompt(userId)) router.refresh();
  }

  return (
    <>
      {!birthday && !dismissed && (
        <div className="neu-raised mt-4 rounded-neu-md px-[14px] py-[13px]" data-testid="birthday-prompt">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-[9px] bg-orange/15 text-[17px]">
              🎈
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-[13px] font-bold text-text-primary">{t('cardTitle')}</p>
              <p className="mt-[2px] font-body text-[11.5px] text-text-muted">{t('cardBody')}</p>
            </div>
          </div>
          <div className="mt-[10px] flex gap-2">
            <button type="button" onClick={() => setSheetOpen(true)} className="neu-raised-accent flex-1 rounded-neu-sm py-[9px] font-heading text-[12.5px] font-bold text-black">
              {t('cardAdd')}
            </button>
            <button type="button" onClick={dismiss} className="neu-raised flex-1 rounded-neu-sm py-[9px] font-heading text-[12.5px] font-bold text-text-primary">
              {t('cardDismiss')}
            </button>
          </div>
        </div>
      )}

      {sheetOpen && (
        <BirthdaySheet
          userId={userId}
          current={birthday}
          words={words}
          onSaved={(next) => {
            setBirthday(next);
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
