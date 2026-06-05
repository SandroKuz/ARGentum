/**
 * category-art.ts — single source of truth for the buyer-visible visual
 * identity of each category. Used by:
 *   - CategoryCarousel (home rotating showcase)
 *   - CategoryNextNudge (post-AR game prompt)
 *   - CatalogPage (per-card photo fallback)
 *   - ModelPage / PhotoHero (per-product photo fallback)
 *
 * Photos are Unsplash CDN (free hotlinking, licensed) so the catalogue ships
 * with real imagery on day one. `bg` is the dark mood-colour shown behind the
 * centred figure in the carousel; reused as a tint on the catalog cards so
 * they read as part of the same visual story.
 *
 * `?w=` is set to the largest place the image is rendered (1200 for hero
 * photos, 800 for carousel, 480 for grid cards). Override per call site if
 * you want a smaller fetch.
 */

export interface CategoryArt {
  slug:  string;
  label: string;
  sub:   string;
  /** Full-size landscape photo for hero / centre stage (1200w). */
  hero:  string;
  /** Mid photo for carousel + next-nudge card (800w). */
  card:  string;
  /** Small thumb for catalog grid (480w). */
  thumb: string;
  bg:    string;
}

const U = (id: string, w: number, q = 80) =>
  `https://images.unsplash.com/${id}?w=${w}&q=${q}&auto=format&fit=crop`;

function entry(slug: string, label: string, sub: string, photoId: string, bg: string): CategoryArt {
  return {
    slug, label, sub, bg,
    hero:  U(photoId, 1200, 85),
    card:  U(photoId, 800),
    thumb: U(photoId, 480),
  };
}

export const CATEGORY_ART: CategoryArt[] = [
  entry("entrance",  "Двери",            "Входные · межкомнатные",      "photo-1558618047-3c8c76ca7d13", "#1a0e0a"),
  entry("furniture", "Мягкая мебель",    "Диваны · кресла · пуфы",       "photo-1555041469-a586c61ea9bc", "#13182a"),
  entry("bedroom",   "Корпусная мебель", "Шкафы · комоды · стеллажи",    "photo-1538688525198-9b88f6f53126", "#1a1410"),
  entry("office",    "Столы и стулья",   "Обеденные · рабочие · барные", "photo-1577140917170-285929fb55b7", "#0d1814"),
  entry("outdoor",   "Уличная мебель",   "Сад · терраса · беседка",      "photo-1605116959581-1c2d35ce4a76", "#11180c"),
  entry("decor",     "Свет и декор",     "Лампы · вазы · картины",       "photo-1513506003901-1e6a229e2d15", "#15101a"),
];

const BY_SLUG = new Map<string, CategoryArt>(CATEGORY_ART.map(c => [c.slug, c]));
// Aliases that show up in the product catalog data but share visuals with a
// canonical category (interior doors → entrance photo, lighting → decor).
BY_SLUG.set("interior", BY_SLUG.get("entrance")!);
BY_SLUG.set("lighting", BY_SLUG.get("decor")!);

export function artForCategory(slug: string | undefined | null): CategoryArt {
  if (slug && BY_SLUG.has(slug)) return BY_SLUG.get(slug)!;
  return CATEGORY_ART[0];
}

/* ── Tried-categories streak — shared between AR placement, home carousel,
   catalog header. Kept here (next to the canonical category list) so the
   streak and the catalogue can never drift apart. ───────────────────── */
const LS_KEY = "ard_tried_cats_v1";

export function readTriedCategories(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function markCategoryTried(slug: string): void {
  if (!slug) return;
  try {
    const set = readTriedCategories();
    set.add(slug);
    localStorage.setItem(LS_KEY, JSON.stringify([...set]));
  } catch { /* quota / SSR */ }
}

export const TOTAL_CATEGORIES = CATEGORY_ART.length;
