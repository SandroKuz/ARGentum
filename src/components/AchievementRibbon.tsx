import { useEffect, useState } from "react";
import { BADGES, isBadgeEarned } from "../lib/achievements";
import { readTriedCategories } from "../lib/category-art";

/**
 * AchievementRibbon — small earned/locked badge row.
 *
 * Surfaced post-AR (next to the CategoryNextNudge). Three pills total —
 * each shows emoji + title + an unlock indicator. Locked badges are
 * desaturated and show their threshold so the buyer knows what to do next
 * (Duolingo pattern: the locked goal IS the motivation).
 *
 * Refreshes when the window regains focus so streak earned on /model/:id
 * appears here without a manual reload.
 */
export function AchievementRibbon() {
  const [triedCount, setTriedCount] = useState(() => readTriedCategories().size);

  useEffect(() => {
    const onFocus = () => setTriedCount(readTriedCategories().size);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  return (
    <section className="ach-ribbon" aria-label="Достижения">
      {BADGES.map((b) => {
        const earned = isBadgeEarned(b, triedCount);
        return (
          <div
            key={b.id}
            className={`ach-pill ${earned ? "ach-pill--earned" : "ach-pill--locked"}`}
            title={earned ? b.blurb : `Откроется на ${b.threshold} категориях`}
          >
            <span className="ach-pill-emoji" aria-hidden><b.icon size={18} strokeWidth={1.8} /></span>
            <span className="ach-pill-text">
              <span className="ach-pill-title">{b.title}</span>
              <span className="ach-pill-sub">
                {earned ? "Получено" : `${triedCount}/${b.threshold}`}
              </span>
            </span>
          </div>
        );
      })}
    </section>
  );
}
