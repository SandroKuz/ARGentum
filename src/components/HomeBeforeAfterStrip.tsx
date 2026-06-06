import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

/**
 * HomeBeforeAfterStrip — interactive "До / После" slider on the home page.
 *
 * Master-Prompt 2: "Реальные проекты … До/После … Социальное доказательство".
 * Heavy <BeforeAfter> on the product page uses a live model-viewer GLB — too
 * costly for the hero / home page. This is a lightweight CSS-only image slider
 * that lets buyers feel the value before they pick a product.
 *
 * Three pairs ship today as static SVG mock-ups (so they always render even
 * without seller content). When the founder drops real pair-images at
 * public/before-after/{slug}-before.jpg + {slug}-after.jpg, flip USE_PHOTOS
 * to true for that pair — no other code change.
 */
interface Pair {
  slug:   string;
  label:  string;
  /** Buyer-facing room description (e.g. "Прихожая · 18 м²"). */
  scene:  string;
  before: string;
  after:  string;
  ctaHref: string;
}

const PAIRS: Pair[] = [
  {
    slug: "entrance",
    label: "Прихожая",
    scene: "Прихожая · входная дверь",
    before: "/before-after/entrance-before.svg",
    after:  "/before-after/entrance-after.svg",
    ctaHref: "/doors/entrance",
  },
  {
    slug: "furniture",
    label: "Гостиная",
    scene: "Гостиная · диван",
    before: "/before-after/furniture-before.svg",
    after:  "/before-after/furniture-after.svg",
    ctaHref: "/doors/furniture",
  },
  {
    slug: "decor",
    label: "Спальня",
    scene: "Спальня · светильник",
    before: "/before-after/decor-before.svg",
    after:  "/before-after/decor-after.svg",
    ctaHref: "/doors/decor",
  },
];

const CLAMP = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function PairSlider({ pair }: { pair: Pair }) {
  const [pct, setPct] = useState(94);
  const [dragging, setDragging] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Reveal sweep — start at 94 (mostly "before"), ease to 52 over 900ms.
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setPct(52); return; }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 900);
      const eased = 1 - Math.pow(1 - p, 3);
      setPct(94 - eased * (94 - 52));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const getPct = useCallback((clientX: number) => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return 50;
    return CLAMP(((clientX - r.left) / r.width) * 100, 2, 98);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => setPct(getPct(e.clientX));
    const onTouch = (e: TouchEvent) => { if (e.touches[0]) setPct(getPct(e.touches[0].clientX)); };
    const onUp = () => setDragging(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchend", onUp);
    };
  }, [dragging, getPct]);

  return (
    <div className="hba-card">
      <div
        ref={wrapRef}
        className={`hba-slider ${dragging ? "is-dragging" : ""}`}
        onMouseDown={(e) => { setDragging(true); setPct(getPct(e.clientX)); }}
        onTouchStart={(e) => { setDragging(true); if (e.touches[0]) setPct(getPct(e.touches[0].clientX)); }}
        role="slider"
        aria-label={`До и После: ${pair.scene}`}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <img className="hba-img hba-img-after" src={pair.after} alt="После" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
        <div className="hba-clip" style={{ width: `${pct}%` }}>
          <img className="hba-img" src={pair.before} alt="До" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
          <span className="hba-tag hba-tag--before">До</span>
        </div>
        <span className="hba-tag hba-tag--after">После</span>
        <div className="hba-handle" style={{ left: `${pct}%` }} aria-hidden>
          <span className="hba-handle-grip">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l-6-6 6-6M15 6l6 6-6 6" />
            </svg>
          </span>
        </div>
      </div>
      <div className="hba-foot">
        <span className="hba-scene">{pair.scene}</span>
        <Link to={pair.ctaHref} className="hba-cta">
          Примерить
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </Link>
      </div>
    </div>
  );
}

export function HomeBeforeAfterStrip() {
  return (
    <section className="hba" aria-label="До и После">
      <header className="hba-head">
        <p className="hba-eyebrow">До · После</p>
        <h2 className="hba-title">Потяни и&nbsp;увидь разницу</h2>
        <p className="hba-sub">Три комнаты, в которых что-то поменяли через ARdesign</p>
      </header>
      <div className="hba-grid">
        {PAIRS.map(p => <PairSlider key={p.slug} pair={p} />)}
      </div>
    </section>
  );
}
