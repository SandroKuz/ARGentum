import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CATEGORY_ART,
  readTriedCategories,
  markCategoryTried as _markCategoryTried,
  TOTAL_CATEGORIES,
} from "../lib/category-art";

// Re-exported so existing call sites (ModelPage) keep working unchanged.
export const markCategoryTried = _markCategoryTried;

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
interface Props {
  /** Category of the product the buyer just placed in AR. */
  currentCategory: string;
  /** Visible only after at least one successful AR placement this session. */
  visible: boolean;
}

export function CategoryNextNudge({ currentCategory, visible }: Props) {
  const [tried, setTried] = useState<Set<string>>(() => readTriedCategories());

  // Re-read on visibility change — covers cross-tab updates and the case where
  // markCategoryTried fires on this same page just before the bar mounts.
  useEffect(() => {
    if (visible) setTried(readTriedCategories());
  }, [visible]);

  // Pick the next category the buyer hasn't tried yet, walking the CATS array
  // starting from the current one. Fallback: simple +1 step (lets the buyer
  // cycle the catalog even after they've tried everything).
  const next = useMemo(() => {
    const N = CATEGORY_ART.length;
    const curIdx = Math.max(0, CATEGORY_ART.findIndex(c => c.slug === currentCategory));
    for (let step = 1; step <= N; step++) {
      const cand = CATEGORY_ART[(curIdx + step) % N];
      if (!tried.has(cand.slug)) return cand;
    }
    return CATEGORY_ART[(curIdx + 1) % N];
  }, [currentCategory, tried]);

  if (!visible) return null;

  const triedCount = tried.size;
  const allDone = triedCount >= TOTAL_CATEGORIES;

  return (
    <section className="cnn" aria-label="Что дальше">
      <div className="cnn-streak" aria-hidden>
        <div className="cnn-streak-dots">
          {CATEGORY_ART.map(c => (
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
            : <>Примерено: <strong>{triedCount} из {TOTAL_CATEGORIES}</strong></>}
        </p>
      </div>

      <Link
        to={`/doors/${next.slug}`}
        className="cnn-card"
        style={{ backgroundColor: next.bg }}
      >
        <img
          src={next.card}
          alt={next.label}
          className="cnn-photo"
          loading="lazy"
          onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
        />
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
