import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CATEGORY_ART,
  readTriedCategories,
  TOTAL_CATEGORIES,
  type CategoryArt,
} from "../lib/category-art";
import { ProgressRing } from "./ProgressRing";

/**
 * CategoryCarousel — TOONHUB-style 3D category carousel.
 *
 * One centre item + two close siblings + one back item, all animating
 * simultaneously over 650ms. Background fades through brand moods.
 * Adapted from the founder's reference: 4-role logic stretched over 6
 * categories with a swipe + arrows, plus a touch-friendly Apple-grade
 * easing curve.
 *
 * Streak (Примерено: X из 6) is rendered under the bottom-left title so
 * returning buyers see their progress immediately — the catalogue reads
 * as a small quest, not a flat grid. A small check mark sits on each
 * category the buyer has already tried.
 */
type Role = "center" | "left" | "right" | "back" | "hidden";

const ITEMS: CategoryArt[] = CATEGORY_ART;

export function CategoryCarousel() {
  const [active, setActive] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [tried, setTried] = useState<Set<string>>(() => readTriedCategories());
  const touchX = useRef<number | null>(null);

  // Preload all card images so navigation has no flash.
  useEffect(() => {
    ITEMS.forEach((c) => { const img = new Image(); img.src = c.card; });
  }, []);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Re-read streak when the tab regains focus (buyer may have come back
  // after a successful AR placement on another route).
  useEffect(() => {
    const onFocus = () => setTried(readTriedCategories());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const navigate = (dir: "next" | "prev") => {
    if (animating) return;
    setAnimating(true);
    setActive((p) => dir === "next" ? (p + 1) % ITEMS.length : (p + ITEMS.length - 1) % ITEMS.length);
    window.setTimeout(() => setAnimating(false), 650);
  };

  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    if (Math.abs(dx) > 50) navigate(dx < 0 ? "next" : "prev");
    touchX.current = null;
  };

  // Role assignment: distance modulo N decides where the item sits.
  const N = ITEMS.length;
  const roleOf = (i: number): Role => {
    const offset = ((i - active) % N + N) % N;
    if (offset === 0)         return "center";
    if (offset === 1)         return "right";
    if (offset === N - 1)     return "left";
    if (offset === 2 || offset === N - 2) return "back";
    return "hidden";
  };

  const cur = ITEMS[active];
  const triedCount = tried.size;

  return (
    <section
      className="cc-hero"
      style={{ backgroundColor: cur.bg }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      aria-roledescription="carousel"
    >
      {/* Grain overlay — adds organic warmth on flat colour backdrops. */}
      <div className="cc-grain" aria-hidden />

      {/* Ghost display text behind the figures. */}
      <div className="cc-ghost" aria-hidden>ПРИМЕРЬ</div>

      {/* Eyebrow, top-left. */}
      <p className="cc-brand">ВЫБЕРИ СВОЙ ДИЗАЙН</p>

      {/* Quest progress ring — показывается ТОЛЬКО когда уже есть прогресс.
          Founder field-test: 0/6 для новичка демотивирует. Пустое кольцо =
          сигнал «у тебя ничего нет» вместо «попробуй». Когда triedCount === 0,
          скрываем ring; первая успешная примерка → ring появляется с pulse. */}
      {triedCount > 0 && (
        <div className="cc-progress">
          <ProgressRing value={triedCount} total={TOTAL_CATEGORIES} size={64} caption="примерено" />
        </div>
      )}

      {/* The carousel stage. */}
      <div className="cc-stage" aria-live="polite">
        {ITEMS.map((c, i) => {
          const role = roleOf(i);
          return (
            <Link
              key={c.slug}
              to={`/doors/${c.slug}`}
              className={`cc-item cc-item--${role}${isMobile ? " cc-item--mobile" : ""}`}
              aria-label={c.label}
              aria-hidden={role === "hidden"}
              tabIndex={role === "center" ? 0 : -1}
            >
              <img
                src={c.card}
                alt={c.label}
                draggable={false}
                loading={role === "center" || role === "left" || role === "right" ? "eager" : "lazy"}
                onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
              />
              {tried.has(c.slug) && (
                <span className="cc-tried-mark" aria-label="Уже примерил">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Bottom-left: title + sub + streak dots + nav arrows. */}
      <div className="cc-bottom-left">
        <p className="cc-title">{cur.label}</p>
        <p className="cc-sub">{cur.sub}</p>
        <div className="cc-nav">
          <button className="cc-nav-btn" onClick={() => navigate("prev")} aria-label="Предыдущая категория">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <button className="cc-nav-btn" onClick={() => navigate("next")} aria-label="Следующая категория">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Swipe-подсказка — «листай вправо». Показывается на мобайле, пока
          пользователь не пролистал ни разу (intuitive affordance). */}
      {isMobile && active === 0 && (
        <div className="cc-swipe-hint" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 5l7 7-7 7" />
          </svg>
          <span>листай вправо</span>
        </div>
      )}

      {/* Bottom-right: discover/CTA link. */}
      <Link to={`/doors/${cur.slug}`} className="cc-discover">
        <span>{tried.has(cur.slug) ? "ЕЩЁ" : "ПРИМЕРИТЬ"}</span>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      </Link>
    </section>
  );
}
