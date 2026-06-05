import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

/**
 * CategoryNextNudge — game-style "next-category" prompt + tried-streak counter.
 *
 * Shown after the buyer has placed at least one product in AR. Tracks which
 * categories the buyer has *actually tried* (persisted to localStorage so the
 * streak survives reloads and revisits), then nudges them to the next category
 * in a fixed loop. The flow is intentionally "sticky": the more they try,
 * the bigger the streak — and the next-category card always reads as a fresh
 * micro-quest, not as an upsell.
 *
 * Rule (founder): no "AR/3D/scan" jargon. Buyer sees "Что дальше?" + a real
 * photo + a single arrow CTA — same visual language as the home carousel.
 */
interface Cat {
  slug:  string;
  label: string;
  sub:   string;
  image: string;
  bg:    string;
}

const CATS: Cat[] = [
  {
    slug: "entrance",
    label: "Двери",
    sub: "Входные · межкомнатные",
    image: "https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=800&q=80&auto=format&fit=crop",
    bg: "#1a0e0a",
  },
  {
    slug: "furniture",
    label: "Мягкая мебель",
    sub: "Диваны · кресла · пуфы",
    image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80&auto=format&fit=crop",
    bg: "#13182a",
  },
  {
    slug: "bedroom",
    label: "Корпусная мебель",
    sub: "Шкафы · комоды · стеллажи",
    image: "https://images.unsplash.com/photo-1538688525198-9b88f6f53126?w=800&q=80&auto=format&fit=crop",
    bg: "#1a1410",
  },
  {
    slug: "office",
    label: "Столы и стулья",
    sub: "Обеденные · рабочие · барные",
    image: "https://images.unsplash.com/photo-1577140917170-285929fb55b7?w=800&q=80&auto=format&fit=crop",
    bg: "#0d1814",
  },
  {
    slug: "outdoor",
    label: "Уличная мебель",
    sub: "Сад · терраса · беседка",
    image: "https://images.unsplash.com/photo-1605116959581-1c2d35ce4a76?w=800&q=80&auto=format&fit=crop",
    bg: "#11180c",
  },
  {
    slug: "decor",
    label: "Свет и декор",
    sub: "Лампы · вазы · картины",
    image: "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=800&q=80&auto=format&fit=crop",
    bg: "#15101a",
  },
];

const LS_KEY = "ard_tried_cats_v1";

function readTried(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function writeTried(set: Set<string>) {
  try { localStorage.setItem(LS_KEY, JSON.stringify([...set])); } catch { /* */ }
}

/** Mark a category as tried — call this from the AR-placed effect on ModelPage. */
export function markCategoryTried(slug: string) {
  if (!slug) return;
  const set = readTried();
  set.add(slug);
  writeTried(set);
}

interface Props {
  /** Category of the product the buyer just placed in AR. */
  currentCategory: string;
  /** Visible only after at least one successful AR placement this session. */
  visible: boolean;
}

export function CategoryNextNudge({ currentCategory, visible }: Props) {
  const [tried, setTried] = useState<Set<string>>(() => readTried());

  // Re-read on visibility change — covers cross-tab updates and the case where
  // markCategoryTried fires on this same page just before the bar mounts.
  useEffect(() => {
    if (visible) setTried(readTried());
  }, [visible]);

  // Pick the next category the buyer hasn't tried yet, walking the CATS array
  // starting from the current one. Fallback: simple +1 step (lets the buyer
  // cycle the catalog even after they've tried everything).
  const next = useMemo<Cat>(() => {
    const curIdx = Math.max(0, CATS.findIndex(c => c.slug === currentCategory));
    for (let step = 1; step <= CATS.length; step++) {
      const cand = CATS[(curIdx + step) % CATS.length];
      if (!tried.has(cand.slug)) return cand;
    }
    return CATS[(curIdx + 1) % CATS.length];
  }, [currentCategory, tried]);

  if (!visible) return null;

  const triedCount = tried.size;
  const total = CATS.length;
  const allDone = triedCount >= total;

  return (
    <section className="cnn" aria-label="Что дальше">
      <div className="cnn-streak" aria-hidden>
        <div className="cnn-streak-dots">
          {CATS.map(c => (
            <span
              key={c.slug}
              className={`cnn-dot ${tried.has(c.slug) ? "cnn-dot--on" : ""}`}
              title={c.label}
            />
          ))}
        </div>
        <p className="cnn-streak-text">
          {allDone
            ? <>Ты примерил <strong>все категории</strong>. Чемпион.</>
            : <>Примерено: <strong>{triedCount} из {total}</strong></>}
        </p>
      </div>

      <Link
        to={`/doors/${next.slug}`}
        className="cnn-card"
        style={{ backgroundColor: next.bg }}
      >
        <img src={next.image} alt={next.label} className="cnn-photo" loading="lazy" />
        <div className="cnn-body">
          <p className="cnn-eyebrow">{allDone ? "Ещё раунд" : "Что дальше?"}</p>
          <p className="cnn-title">{next.label}</p>
          <p className="cnn-sub">{next.sub}</p>
        </div>
        <div className="cnn-arrow" aria-hidden>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </div>
      </Link>
    </section>
  );
}
