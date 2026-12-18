'use client';

import { useRef } from 'react';

export interface SegmentedTab<T extends string> {
  id: T;
  label: string;
}

/**
 * The pill of options at the top of Learn and Manage. The orange pill slides to the chosen
 * option, and a finger can be dragged across the bar: the selection follows it. Tapping works too.
 */
export default function SegmentedTabs<T extends string>({
  tabs,
  value,
  onSelect,
  ariaLabel,
  idPrefix,
  panelId,
  rounded = 'rounded-full',
  textSize = 'text-[12px]',
  className = '',
}: {
  tabs: readonly SegmentedTab<T>[];
  value: T;
  onSelect: (id: T) => void;
  ariaLabel?: string;
  idPrefix?: string;
  panelId?: string;
  rounded?: string;
  textSize?: string;
  className?: string;
}) {
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const dragging = useRef(false);
  const index = Math.max(0, tabs.findIndex((x) => x.id === value));

  function tabAt(clientX: number): T | null {
    for (const tab of tabs) {
      const rect = buttons.current[tab.id]?.getBoundingClientRect();
      if (rect && clientX >= rect.left && clientX <= rect.right) return tab.id;
    }
    return null;
  }

  function follow(clientX: number) {
    const id = tabAt(clientX);
    if (id && id !== value) onSelect(id);
  }

  function onKey(event: React.KeyboardEvent, i: number) {
    const rtl = document.documentElement.dir === 'rtl';
    const key = event.key === 'ArrowRight' ? (rtl ? -1 : 1) : event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    if (!key) return;
    event.preventDefault();
    const next = tabs[(i + key + tabs.length) % tabs.length].id;
    onSelect(next);
    buttons.current[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-no-swipe
      // Sideways drags belong to the bar; up and down still scroll the page.
      style={{ touchAction: 'pan-y', ['--i' as string]: index, ['--n' as string]: tabs.length }}
      className={`nm-pressed relative flex select-none p-1 ${rounded} ${className}`}
      onPointerDown={(e) => {
        // Touching an option selects it at once (a tap), and the finger can then keep sliding.
        dragging.current = true;
        follow(e.clientX);
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => dragging.current && follow(e.clientX)}
      onPointerUp={(e) => {
        dragging.current = false;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      <span aria-hidden className={`seg-pill nm-accent pointer-events-none absolute ${rounded}`} />
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          ref={(el) => {
            buttons.current[tab.id] = el;
          }}
          type="button"
          role="tab"
          id={idPrefix ? `${idPrefix}-${tab.id}` : undefined}
          aria-selected={value === tab.id}
          aria-controls={panelId}
          tabIndex={value === tab.id ? 0 : -1}
          onClick={() => onSelect(tab.id)}
          onKeyDown={(e) => onKey(e, i)}
          className={`relative z-10 min-w-0 flex-1 truncate px-1 py-[9px] font-heading font-bold transition-colors duration-200 ${textSize} ${
            value === tab.id ? 'text-white' : 'text-text-muted'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
