import { useEffect, useState } from "react";

/**
 * HeroCinemaBg — full-bleed cross-fading photo backdrop for the home hero.
 *
 * Master-prompt 2: "Фон: красивые реальные интерьеры, дорогие материалы,
 * кинематографический стиль".
 *
 * SELF-HOSTED, не Unsplash (founder field-test: Unsplash hotlinking keeps
 * breaking). Photos are expected at /public/hero/{1..4}.jpg. None ship yet —
 * until the founder drops them in, every slide fails its load, hides itself
 * via onError, and the hero falls back to its own premium dark gradient +
 * mesh/particles layers (which already look great). The moment real photos
 * land in public/hero/, they animate in automatically.
 *
 * Drop-in: put 1.jpg … 4.jpg (landscape, ~1600w, < 400 КБ each) into
 * public/hero/. No code change needed.
 */
const PHOTOS = ["/hero/1.jpg", "/hero/2.jpg", "/hero/3.jpg", "/hero/4.jpg"];
const ROTATE_MS = 7000;

export function HeroCinemaBg() {
  const [idx, setIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  // Track which slides actually loaded — we only rotate through real photos so
  // an empty /public/hero never shows a broken frame or a blank beat.
  const [ok, setOk] = useState<boolean[]>(() => PHOTOS.map(() => false));

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const loadedCount = ok.filter(Boolean).length;

  useEffect(() => {
    if (reducedMotion || loadedCount < 2) return; // nothing to cross-fade
    const id = window.setInterval(() => {
      setIdx(i => {
        // advance to the next slide that actually loaded
        for (let step = 1; step <= PHOTOS.length; step++) {
          const cand = (i + step) % PHOTOS.length;
          if (ok[cand]) return cand;
        }
        return i;
      });
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [reducedMotion, loadedCount, ok]);

  return (
    <div className="hx-hero-cinema" aria-hidden>
      {PHOTOS.map((src, i) => (
        <div
          key={src}
          className={`hx-hero-cinema-slide ${ok[i] && i === idx ? "hx-hero-cinema-slide--on" : ""}`}
          style={{ backgroundImage: ok[i] ? `url(${src})` : "none" }}
        >
          {/* Hidden probe loads the file; onLoad flips the slide on, onError
              leaves it off so the dark hero base shows through. */}
          <img
            src={src}
            alt=""
            style={{ display: "none" }}
            onLoad={() => setOk(prev => { if (prev[i]) return prev; const n = [...prev]; n[i] = true; return n; })}
            onError={() => setOk(prev => { if (!prev[i]) return prev; const n = [...prev]; n[i] = false; return n; })}
          />
        </div>
      ))}
      {loadedCount > 0 && <div className="hx-hero-cinema-veil" />}
    </div>
  );
}
