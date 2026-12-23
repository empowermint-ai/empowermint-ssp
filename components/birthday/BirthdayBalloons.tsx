// Seven balloons drifting up over the screen. Purely decorative: it never takes a tap, takes no
// room in the layout, and is hidden entirely for people who ask for reduced motion (see the
// .bday-* rules in globals.css). The parent unmounts it when the show is over.

// left = % across the screen, size = width in px, delay/duration in seconds. Each balloon is done
// within 6 s. Orange leads; two teals for variety.
const BALLOONS = [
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
      {BALLOONS.map((b, i) => (
        <span
          key={i}
          className="bday-rise absolute top-full"
          // The min() keeps the right-hand balloons on screen on narrow phones.
          style={{ left: `min(${b.left}%, calc(100% - ${b.size + 8}px))`, animationDelay: `${b.delay}s`, animationDuration: `${b.duration}s` }}
        >
          <span className="bday-sway block" style={{ animationDelay: `${i * -0.45}s` }}>
            <svg width={b.size} height={b.size * 2} viewBox="0 0 40 80" className={`bday-${b.tone}`}>
              <path className="bday-string" d="M20 48c-5 7 5 12 0 19s3 8 1 12" fill="none" strokeWidth="1" strokeLinecap="round" />
              <path d="M20 2C9.5 2 2 10.5 2 21.5 2 34 13 44 20 45c7-1 18-11 18-23.500C38 10.5 30.5 2 20 2Z" fill="currentColor" />
              <path d="M20 44.500l-3.600 4.500h7.200Z" fill="currentColor" />
              <ellipse cx="12.5" cy="14" rx="3.600" ry="6.500" fill="#fff" opacity="0.32" transform="rotate(28 12.5 14)" />
            </svg>
          </span>
        </span>
      ))}
    </div>
  );
}
