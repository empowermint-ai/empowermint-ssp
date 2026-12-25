// Birthday balloons, in two forms that share one drawing. Normally seven drift up over the screen.
// For people who ask for reduced motion, a small still cluster sits above the greeting instead.
// Both are always rendered and the .bday-* rules in globals.css show exactly one of them. Purely
// decorative: never takes a tap or room in the layout; the parent unmounts it when the show is over.

type Tone = 'orange' | 'teal' | 'green';

function Balloon({ size, tone, className = '' }: { size: number; tone: Tone; className?: string }) {
  return (
    <svg width={size} height={size * 2} viewBox="0 0 40 80" className={`bday-${tone} ${className}`}>
      <path className="bday-string" d="M20 48c-5 7 5 12 0 19s3 8 1 12" fill="none" strokeWidth="1" strokeLinecap="round" />
      <path d="M20 2C9.5 2 2 10.5 2 21.5 2 34 13 44 20 45c7-1 18-11 18-23.5C38 10.5 30.5 2 20 2Z" fill="currentColor" />
      <path d="M20 44.5l-3.6 4.5h7.2Z" fill="currentColor" />
      <ellipse cx="12.5" cy="14" rx="3.6" ry="6.5" fill="#fff" opacity="0.32" transform="rotate(28 12.5 14)" />
    </svg>
  );
}

// left = % across the screen, size = width in px, delay/duration in seconds. Each balloon is done
// within 6 s. Orange leads; two teals for variety.
const DRIFTING = [
  { left: 6, size: 46, delay: 0.1, duration: 4.8, tone: 'orange' },
  { left: 19, size: 38, delay: 0.9, duration: 4.6, tone: 'teal' },
  { left: 33, size: 54, delay: 0.3, duration: 5.2, tone: 'orange' },
  { left: 48, size: 40, delay: 1.1, duration: 4.5, tone: 'orange' },
  { left: 61, size: 48, delay: 0, duration: 5, tone: 'green' },
  { left: 74, size: 38, delay: 0.7, duration: 4.7, tone: 'orange' },
  { left: 85, size: 50, delay: 0.4, duration: 5.3, tone: 'orange' },
] as const;

export default function BirthdayBalloons() {
  return (
    <div aria-hidden="true" data-testid="birthday-balloons" className="bday-balloons pointer-events-none fixed inset-0 z-[55] overflow-hidden">
      {DRIFTING.map((b, i) => (
        <span
          key={i}
          className="bday-rise absolute top-full"
          // The min() keeps the right-hand balloons on screen on narrow phones.
          style={{ left: `min(${b.left}%, calc(100% - ${b.size + 8}px))`, animationDelay: `${b.delay}s`, animationDuration: `${b.duration}s` }}
        >
          <span className="bday-sway block" style={{ animationDelay: `${i * -0.45}s` }}>
            <Balloon size={b.size} tone={b.tone} />
          </span>
        </span>
      ))}
    </div>
  );
}

// Left to right, leaning away from each other; `lift` raises a balloon by that many px.
const CLUSTER = [
  { size: 34, tone: 'orange', lift: 0, tilt: '-rotate-[10deg]' },
  { size: 44, tone: 'orange', lift: 18, tilt: '-rotate-[3deg]' },
  { size: 39, tone: 'teal', lift: 8, tilt: 'rotate-[5deg]' },
  { size: 32, tone: 'orange', lift: 0, tilt: 'rotate-[11deg]' },
] as const;

/** The reduced-motion version: still balloons that only fade, placed just above the greeting. */
export function BirthdayCluster() {
  return (
    <div aria-hidden="true" data-testid="birthday-cluster" className="bday-still -mb-1 items-end justify-center">
      {CLUSTER.map((b, i) => (
        <span key={i} className="-mx-[3px]" style={{ marginBottom: b.lift }}>
          <Balloon size={b.size} tone={b.tone} className={b.tilt} />
        </span>
      ))}
    </div>
  );
}
