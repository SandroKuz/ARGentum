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
  const rootRef = useRef<HTMLElement | null>(null);

  // Preload all card images so navigation has no flash — but only once the
  // carousel approaches the viewport. On the home page it sits far below the
  // fold; preloading on mount pulled ~1.9 MB of JPEGs during the first screen.
  useEffect(() => {
    const el = rootRef.current;
    const preload = () => ITEMS.forEach((c) => { const img = new Image(); img.src = c.card; });
    if (!el || typeof IntersectionObserver === "undefined") { preload(); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { preload(); io.disconnect(); }
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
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
      ref={rootRef}
      className="cc-hero"
      style={{ backgroundColor: cur.bg }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      aria-roledescription="carousel"
    >
      {/* Grain overlay — adds organic warmth on flat colour backdrops. */}
      <div className="cc-grain" aria-hidden />

      {/* Название категории + счётчик — спокойная подпись, как в галерее.
          Гигантский фоновый «ПРИМЕРЬ» убран (ноябрь 2026: «дёшево»). */}
      <p className="cc-top-title">
        {cur.label}
        <span className="cc-top-count">{active + 1} / {N}</span>
      </p>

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
              to={`/${c.slug}`}
              className={`cc-item cc-item--${role}${isMobile ? " cc-item--mobile" : ""}`}
              aria-label={c.label}
              aria-hidden={role === "hidden"}
              tabIndex={role === "center" ? 0 : -1}
            >
              <img
                src={c.card}
                alt={c.label}
                draggable={false}
                // Карусель далеко ниже первого экрана → lazy для всех; соседей
                // заранее подгружает preload выше, когда карусель близко.
                loading="lazy"
                onError={(e) => {
                  // .jpg ещё не залит в репо → откатываемся на .svg, потом прячем.
                  const el = e.currentTarget;
                  if (el.src.endsWith(".jpg")) el.src = el.src.replace(/\.jpg$/, ".svg");
                  else el.style.visibility = "hidden";
                }}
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

      {/* Стрелки по бокам от картинки (по эскизу): prev слева, next справа. */}
      <button className="cc-side-arrow cc-side-arrow--left" onClick={() => navigate("prev")} aria-label="Предыдущая категория">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
      <button className="cc-side-arrow cc-side-arrow--right" onClick={() => navigate("next")} aria-label="Следующая категория">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>

      {/* Действие — пилюля по центру снизу, обычный регистр. */}
      <Link to={`/${cur.slug}`} className="cc-discover cc-discover--center" aria-label={`Открыть раздел «${cur.label}»`}>
        <span>{tried.has(cur.slug) ? "Смотреть ещё" : "Открыть раздел"}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </Link>
    </section>
  );
}
