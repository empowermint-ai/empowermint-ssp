'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchAboutYou } from '@/lib/aboutYouClient';
import type { Birthday } from '@/lib/birthday';
import { initialAllowed, isFresh, markInitialUsed } from '@/lib/fresh';

export interface AboutYou {
  birthday: Birthday | null;
  city: string | null;
  promptDismissed: boolean;
}

/**
 * The learner's birthday, city and whether they have answered the invitation. Server data is used
 * the first time a screen appears; coming back to it can bring up a copy the browser kept, so then
 * it is asked for again (see lib/fresh.ts). Deliberately not router.refresh(): the first one after
 * a page load rebuilds the screen and would close whatever the learner has just opened.
 */
export function useAboutYou(screen: 'plan' | 'profile', userId: string, server: AboutYou, renderedAt: number) {
  const key = `about-you:${screen}`;
  const [about, setAbout] = useState(server);
  /** False while what we hold may be out of date: nothing should be asked on the strength of it. */
  const [current, setCurrent] = useState(() => initialAllowed(key));
  const fromServer = useRef(current).current;
  const edited = useRef(false);

  useEffect(() => {
    markInitialUsed(key);
    if (fromServer && isFresh(renderedAt)) return;
    let live = true;
    fetchAboutYou(userId).then((found) => {
      // Something saved here in the meantime is newer than what this request saw.
      if (!live || !found || edited.current) return;
      setAbout(found);
      setCurrent(true);
    });
    return () => {
      live = false;
    };
  }, [key, userId, renderedAt, fromServer]);

  function update(changes: Partial<AboutYou>) {
    edited.current = true;
    setAbout((held) => ({ ...held, ...changes }));
    setCurrent(true);
  }

  return { ...about, current, update };
}
