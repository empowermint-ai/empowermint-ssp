'use client';

import { useCallback, useRef, useState } from 'react';

const MIN_DISTANCE = 40; // px the finger must travel sideways
const DIRECTION_BIAS = 1.3; // sideways must clearly beat up/down, so scrolling never switches tabs
const MAX_MS = 900;

/** True if the touch began somewhere a sideways drag already means something. */
function startedInSideways(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null;
  while (el) {
    if (el.matches('input, textarea, select, [contenteditable="true"], [data-no-swipe]')) return true;
    if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1) {
      const overflowX = getComputedStyle(el).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Swipe sideways to move between tabs, as well as tapping them. Returns:
 * - select(tab): use for taps too, so every change slides the same way
 * - bind: spread on the area that should respond to swipes
 * - slide: a class for the panel so it slides in from the side the learner came from
 */
export function useSwipeTabs<T extends string>(order: readonly T[], value: T, onChange: (next: T) => void) {
  const [dir, setDir] = useState<'next' | 'prev' | null>(null);
  const start = useRef<{ x: number; y: number; t: number; ignore: boolean } | null>(null);

  const select = useCallback(
    (next: T) => {
      if (next === value) return;
      setDir(order.indexOf(next) > order.indexOf(value) ? 'next' : 'prev');
      onChange(next);
    },
    [order, value, onChange]
  );

  const bind = {
    onTouchStart(e: React.TouchEvent) {
      if (e.touches.length !== 1) {
        start.current = null;
        return;
      }
      const touch = e.touches[0];
      start.current = { x: touch.clientX, y: touch.clientY, t: Date.now(), ignore: startedInSideways(e.target) };
    },
    onTouchEnd(e: React.TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s || s.ignore) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - s.x;
      const dy = touch.clientY - s.y;
      if (Date.now() - s.t > MAX_MS || Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * DIRECTION_BIAS) return;
      // Dragging left reveals what is on the right: the next tab, or the previous one in right-to-left languages.
      const rtl = document.documentElement.dir === 'rtl';
      const forward = rtl ? dx > 0 : dx < 0;
      const index = order.indexOf(value) + (forward ? 1 : -1);
      if (index < 0 || index >= order.length) return; // the ends stop, they do not wrap
      select(order[index]);
    },
    onTouchCancel() {
      start.current = null;
    },
  };

  return { select, bind, slide: dir === 'next' ? 'tab-slide-next' : dir === 'prev' ? 'tab-slide-prev' : '' };
}
