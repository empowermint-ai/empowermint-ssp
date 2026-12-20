'use client';

/** The drop-down arrow at the far right of a Home card: the same size and place on every card. */
export default function CardChevron({
  open,
  onClick,
  controls,
  labelledBy,
}: {
  open: boolean;
  onClick: () => void;
  controls: string;
  labelledBy: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      aria-labelledby={labelledBy}
      className="-me-2 flex h-[38px] w-[34px] flex-shrink-0 items-center justify-center text-text-muted"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 12 12"
        fill="none"
        aria-hidden="true"
        className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
      >
        <path d="M2 4.2L6 8l4-3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
