'use client';

const SPARKS = 6;

/** The round tick box. When it flips to done it pops, draws its check, ripples and throws a few sparks. */
export default function TodoCheck({
  checked,
  celebrate,
  label,
  onToggle,
}: {
  checked: boolean;
  /** True only for the tap that just completed it, so the payoff does not replay on every render. */
  celebrate: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="nm-tap relative flex h-[44px] w-[44px] flex-shrink-0 items-center justify-center -ml-[10px]"
    >
      <span
        className={`relative flex h-[24px] w-[24px] items-center justify-center rounded-full border-[1.8px] transition-colors duration-200 ${
          checked ? 'border-done bg-done dark:border-[#3C8F6B]' : 'nm-raised-sm border-input-border'
        } ${checked && celebrate ? 'todo-pop' : ''}`}
      >
        {checked && (
          <svg
            width="13"
            height="13"
            viewBox="0 0 14 14"
            fill="none"
            aria-hidden="true"
            className={celebrate ? 'todo-check' : ''}
          >
            <path d="M3 7.5L5.8 10.2L11 3.8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {checked && celebrate && (
          <>
            <span aria-hidden="true" className="todo-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-orange" />
            {Array.from({ length: SPARKS }, (_, i) => {
              const angle = (i / SPARKS) * Math.PI * 2 - Math.PI / 2;
              return (
                <span
                  key={i}
                  aria-hidden="true"
                  className="todo-spark pointer-events-none absolute left-1/2 top-1/2 h-[4px] w-[4px] rounded-full bg-orange"
                  style={
                    {
                      '--dx': `${Math.round(Math.cos(angle) * 20)}px`,
                      '--dy': `${Math.round(Math.sin(angle) * 20)}px`,
                    } as React.CSSProperties
                  }
                />
              );
            })}
          </>
        )}
      </span>
    </button>
  );
}
