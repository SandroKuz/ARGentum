import { useEffect, useRef, useState } from "react";

/**
 * StatCounter — count-up reveal for benefit stats.
 *
 * If `value` parses as a number (e.g. "75", "0"), animates 0 → value when the
 * element scrolls into view (Apple/Linear marketing pattern). Non-numeric
 * values ("∞", "1:1") render immediately with a fade — no fake counting.
 *
 * `suffix` is appended after the animated number ("%" for 75%). Honours
 * prefers-reduced-motion by snapping straight to the final value.
 */
interface Props {
  value:   string;
  suffix?: string;
  /** ms — duration of the count animation. */
  duration?: number;
}

export function StatCounter({ value, suffix = "", duration = 1100 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const numeric = /^\d+$/.test(value) ? parseInt(value, 10) : null;
  const [display, setDisplay] = useState<string>(numeric === null ? value : "0");
  const started = useRef(false);

  useEffect(() => {
    if (numeric === null) return; // non-numeric: nothing to animate
    const el = ref.current;
    if (!el) return;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setDisplay(String(numeric)); return; }

    const run = () => {
      if (started.current) return;
      started.current = true;
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        // easeOutCubic
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplay(String(Math.round(eased * numeric)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    if (!("IntersectionObserver" in window)) { run(); return; }
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { run(); obs.disconnect(); } },
      { rootMargin: "0px 0px -10% 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [numeric, duration]);

  return (
    <span ref={ref} className="stat-counter">
      {display}{suffix && <span className="stat-counter-suffix">{suffix}</span>}
    </span>
  );
}
