'use client';

import { useEffect, useState } from 'react';
import { OPENING_ID, OPENING_KEY } from '@/lib/opening';

// Coming back after this long away counts as opening the app again.
const AWAY_MS = 30 * 60 * 1000;

// A brand line, kept in English in every language. `from` is when its first letter appears and
// `step` the gap between letters, both in seconds.
const LINES = [
  { text: 'prove them wrong', from: 0.4, step: 0.11, className: 'opening-line-light' },
  { text: 'Let’s GO', from: 0.6, step: 0.14, className: 'opening-line-bold' },
];

/**
 * What a learner sees on opening the app: the logo, the line typing itself out and an orange rule.
 * The timing lives in CSS (.opening in globals.css), so it plays and leaves even if scripts are slow.
 */
export default function OpeningScreen() {
  const [round, setRound] = useState(0);

  useEffect(() => {
    let hiddenAt = 0;
    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      // Never over a running timer: the learner is coming back to see how long is left.
      if (away < AWAY_MS || /^\/(timer|exam-timer)/.test(window.location.pathname)) return;
      document.documentElement.classList.remove('opening-off');
      document.documentElement.style.removeProperty('--opening-at');
      try {
        sessionStorage.setItem(OPENING_KEY, String(Date.now()));
      } catch {
        // Storage can be blocked; the screen then simply plays again on the next page load.
      }
      setRound((n) => n + 1);
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <div key={round} id={OPENING_ID} className="opening" aria-hidden="true" lang="en" dir="ltr">
      <span className="opening-logo brand-em" />
      <p className="opening-words">
        {LINES.map((line) => (
          <span key={line.text} className={line.className}>
            {Array.from(line.text).map((letter, i) => (
              <span key={i} className="opening-letter" style={{ animationDelay: `calc(${(line.from + i * line.step).toFixed(2)}s - var(--opening-at, 0s))` }}>
                {letter}
              </span>
            ))}
          </span>
        ))}
      </p>
      <span className="opening-rule" />
    </div>
  );
}
