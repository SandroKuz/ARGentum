/**
 * achievements.ts — buyer-side gamification badges.
 *
 * Master-Prompt 2 (Совет / Duolingo + Nike): "достижения, коллекции, рейтинг
 * дизайнов, челленджи" — but applied surgically. Three badges total — not a
 * full achievement tree. Why three: Duolingo research shows users abandon
 * gamification systems with >5 badges per surface; Nike Run Club's most-shared
 * milestones are first-run / 5-run / 100k. We mirror that arc.
 *
 * Source-of-truth: tried-categories streak (already persisted in
 * src/lib/category-art.ts as ard_tried_cats_v1). When the streak hits a
 * threshold, the matching badge is "unlocked" and surfaced in the AhaToast
 * + the Achievements ribbon at the bottom of the product page.
 *
 * Newly-earned state is itself in localStorage (ard_seen_badges_v1) so the
 * unlock animation fires exactly once per badge, even across reloads.
 */
import { Ruler, Palette, Trophy, type LucideIcon } from "lucide-react";
import { readTriedCategories, TOTAL_CATEGORIES } from "./category-art";

export interface Badge {
  id:        "first" | "trio" | "champion";
  /** Min number of distinct categories tried to unlock this badge. */
  threshold: number;
  icon:      LucideIcon;
  title:     string;
  /** One-line shareable description used in toast + ribbon. */
  blurb:     string;
}

export const BADGES: Badge[] = [
  {
    id: "first",     threshold: 1,
    icon: Ruler,     title: "Первая примерка",
    blurb: "Ты примерил товар у себя дома — добро пожаловать в ARdesign.",
  },
  {
    id: "trio",      threshold: 3,
    icon: Palette,   title: "Дизайнер недели",
    blurb: "Три категории за один заход — твой интерьер становится цельным.",
  },
  {
    id: "champion",  threshold: TOTAL_CATEGORIES,
    icon: Trophy,    title: "Чемпион ARdesign",
    blurb: "Все категории пройдены — вы видели весь каталог.",
  },
];

const LS_SEEN_KEY = "ard_seen_badges_v1";

function readSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_SEEN_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === "string") : []);
  } catch { return new Set(); }
}

function writeSeen(set: Set<string>): void {
  try { localStorage.setItem(LS_SEEN_KEY, JSON.stringify([...set])); } catch { /* */ }
}

/** Which badges has the buyer earned (count >= threshold)? */
export function earnedBadges(triedCount?: number): Badge[] {
  const count = triedCount ?? readTriedCategories().size;
  return BADGES.filter(b => count >= b.threshold);
}

/**
 * Returns the badge that was JUST unlocked (earned but not yet seen) and
 * marks it as seen so the next call returns null. Use in a useEffect that
 * runs when arWasPlaced flips true — the toast/confetti fires exactly once
 * per badge for the buyer's lifetime on this device.
 */
export function popNewlyEarned(triedCount?: number): Badge | null {
  const earned = earnedBadges(triedCount);
  if (earned.length === 0) return null;
  const seen = readSeen();
  const fresh = earned.find(b => !seen.has(b.id));
  if (!fresh) return null;
  seen.add(fresh.id);
  writeSeen(seen);
  return fresh;
}

/** Pure-read variant for ribbons that need "earned vs locked" state without
    affecting the just-unlocked toast machinery. */
export function isBadgeEarned(badge: Badge, triedCount?: number): boolean {
  const count = triedCount ?? readTriedCategories().size;
  return count >= badge.threshold;
}
