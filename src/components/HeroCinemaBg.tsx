import { useEffect, useRef, useState } from "react";

/**
 * HeroCinemaBg — full-bleed cross-fading interior backdrop ("смена интерьера").
 *
 * Master-prompt: "Фон: красивые реальные интерьеры, дорогие материалы,
 * кинематографический стиль".
 *
 * Each slide tries a SELF-HOSTED photo first (public/hero/{n}.jpg — drop your
 * own and it wins), and falls back to a curated Unsplash interior so the
 * cross-fade works out of the box. If both fail, the slide hides and the
 * hero's own dark gradient + mesh carry it — never a broken frame.
 *
 * TO USE YOUR OWN PHOTOS: drop 1.jpg … 4.jpg into public/hero/
 * (landscape, ~1600px wide, < 400 КБ). No code change needed.
 */
interface Slide {
  local:    string;   // preferred self-hosted
  fallback: string;   // Unsplash interior (works day one)
}

const SLIDES: Slide[] = [
  { local: "/hero/1.jpg", fallback: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&q=85&auto=format&fit=crop" },
  { local: "/hero/2.jpg", fallback: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=1600&q=85&auto=format&fit=crop" },
  { local: "/hero/3.jpg", fallback: "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?w=1600&q=85&auto=format&fit=crop" },
  { local: "/hero/4.jpg", fallback: "https://images.unsplash.com/photo-1615873968403-89e068629265?w=1600&q=85&auto=format&fit=crop" },
];

const ROTATE_MS = 6000;

export function HeroCinemaBg() {
  const [idx, setIdx] = useState(0);
  const [reduce, setReduce] = useState(false);
  // Per-slide resolved URL ("" until decided), and a dead flag if both failed.
  const [src, setSrc] = useState<string[]>(() => SLIDES.map(s => s.local));
  const dead = useRef<boolean[]>(SLIDES.map(() => false));
  const [ready, setReady] = useState<boolean[]>(() => SLIDES.map(() => false));

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduce(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  const liveCount = ready.filter(Boolean).length;

  useEffect(() => {
    if (reduce || liveCount < 2) return;
    const id = window.setInterval(() => {
      setIdx(i => {
        for (let step = 1; step <= SLIDES.length; step++) {
          const cand = (i + step) % SLIDES.length;
          if (ready[cand]) return cand;
        }
        return i;
      });
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [reduce, liveCount, ready]);

  const onError = (i: number) => {
    // local failed → try Unsplash fallback; fallback failed → mark dead.
    setSrc(prev => {
      const cur = prev[i];
      if (cur === SLIDES[i].local) {
        const n = [...prev]; n[i] = SLIDES[i].fallback; return n;
      }
      dead.current[i] = true;
      return prev;
    });
  };

  const onLoad = (i: number) =>
    setReady(prev => { if (prev[i]) return prev; const n = [...prev]; n[i] = true; return n; });

  return (
    <div className="hx-hero-cinema" aria-hidden>
      {SLIDES.map((_, i) => (
        <div
          key={i}
          className={`hx-hero-cinema-slide ${ready[i] && i === idx ? "hx-hero-cinema-slide--on" : ""}`}
          style={{ backgroundImage: ready[i] ? `url(${src[i]})` : "none" }}
        >
          <img
            src={src[i]}
            alt=""
            style={{ display: "none" }}
            onLoad={() => onLoad(i)}
            onError={() => onError(i)}
          />
        </div>
      ))}
      {liveCount > 0 && <div className="hx-hero-cinema-veil" />}
    </div>
  );
}
