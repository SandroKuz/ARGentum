import { useEffect, useRef, useState } from "react";

/**
 * ProgressRing — Apple-Watch-style circular quest tracker.
 *
 * Master-Prompt 2 WOW element: every visitor sees how far they are through the
 * "примерь все категории" quest. Coral gradient ring fills via animated
 * stroke-dashoffset; the centre shows X/total. Pulses once when `value` grows
 * (a category was just tried) — the same dopamine beat as closing an Activity
 * ring.
 *
 * Newcomer state (value 0) still renders — an empty ring reads as an
 * invitation ("0 / 6"), so the quest is visible to everyone, not just
 * returning users.
 */
interface Props {
  value:  number;
  total:  number;
  /** px diameter. */
  size?:  number;
  /** Optional caption under the count (e.g. "категорий"). */
  caption?: string;
}

export function ProgressRing({ value, total, size = 72, caption }: Props) {
  const stroke = Math.max(4, Math.round(size * 0.09));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, value / total) : 0;

  const [pulse, setPulse] = useState(false);
  const prev = useRef(value);
  useEffect(() => {
    if (value > prev.current) {
      setPulse(true);
      const t = window.setTimeout(() => setPulse(false), 650);
      prev.current = value;
      return () => window.clearTimeout(t);
    }
    prev.current = value;
  }, [value]);

  const done = total > 0 && value >= total;

  return (
    <div className={`pring ${pulse ? "pring--pulse" : ""} ${done ? "pring--done" : ""}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="pring-svg" aria-hidden>
        <defs>
          <linearGradient id="pring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff9a84" />
            <stop offset="100%" stopColor="#ff6f61" />
          </linearGradient>
        </defs>
        {/* track */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth={stroke} />
        {/* progress */}
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="url(#pring-grad)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="pring-arc"
        />
      </svg>
      <div className="pring-label">
        {done ? (
          <span className="pring-check" aria-label="Все категории пройдены">
            <svg width={size * 0.34} height={size * 0.34} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
        ) : (
          <span className="pring-count">
            <span className="pring-value">{value}</span>
            <span className="pring-total">/{total}</span>
          </span>
        )}
      </div>
      {caption && <span className="pring-caption">{caption}</span>}
    </div>
  );
}
