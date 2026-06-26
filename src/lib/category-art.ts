/**
 * category-art.ts — single source of truth for the buyer-visible visual
 * identity of each category. Used by:
 *   - CategoryCarousel (home rotating showcase)
 *   - CategoryNextNudge (post-AR game prompt)
 *   - CatalogPage (per-card photo fallback)
 *   - ModelPage / PhotoHero (per-product photo fallback)
 *
 * COVER IMAGES — self-hosted, не Unsplash.
 * ──────────────────────────────────────────────────────────────────────
 * History: we hotlinked Unsplash, which kept breaking in the field — CSP
 * blocks, wrong-subject IDs, dead IDs (founder field-test screens). The
 * fragility is gone: every category now ships a hand-built gradient cover
 * SVG in /public/categories/{slug}.svg. They are vector (size-agnostic),
 * same-origin (zero CSP/network risk), and can never 404.
 *
 * TO DROP IN A REAL PHOTO (when the founder supplies them):
 *   1. Put the file at  public/categories/{slug}.jpg
 *   2. Change COVER_EXT[slug] below to "jpg"
 * That's the entire change — every surface (carousel, catalog, hero,
 * wishlist, rooms) picks it up automatically because they all read through
 * artForCategory(). Keep the .svg as the graceful onError fallback.
 *
 * `bg` is the dark mood-colour shown behind the centred figure in the
 * carousel; reused as a tint on the catalog cards so they read as part of
 * the same visual story (and matches each cover's gradient).
 */

export interface CategoryArt {
  slug:  string;
  label: string;
  sub:   string;
  /** Full-bleed cover for hero / centre stage. */
  hero:  string;
  /** Cover for carousel + next-nudge card. */
  card:  string;
  /** Cover for catalog grid thumb. */
  thumb: string;
  bg:    string;
}

// Per-category cover extension. Flip a slug to "jpg" the moment a real photo
// lands at public/categories/{slug}.jpg — see file header.
// Реальные фото добавлены — переключаем на .jpg. ВАЖНО: файлы должны лежать в
// РЕПО public/categories/{slug}.jpg (не только на сервере), иначе rsync-деплой
// их сотрёт. Если jpg не загрузится — компоненты падают на .svg через onError.
const COVER_EXT: Record<string, "svg" | "jpg"> = {
  entrance:  "jpg",
  interior:  "jpg",
  lighting:  "jpg",
  bathroom:  "jpg",
  kitchen:   "jpg",
  stairs:    "jpg",
  fence:     "jpg",
  windows:   "jpg",
  gate:      "jpg",
  furniture: "jpg",
  bedroom:   "jpg",
  office:    "jpg",
  outdoor:   "jpg",
  decor:     "jpg",
};

const cover = (slug: string) => `/categories/${slug}.${COVER_EXT[slug] ?? "svg"}`;

function entry(slug: string, label: string, sub: string, bg: string): CategoryArt {
  // One cover serves all three sizes — SVGs are vector, and a single product
  // photo is fine cropped to card/thumb. Per-size raster variants can be added
  // later if bandwidth matters.
  const src = cover(slug);
  return { slug, label, sub, bg, hero: src, card: src, thumb: src };
}

// Все 14 категорий каталога (синхронно с ALL_CATEGORIES в categories.ts).
// Для slug'ов без фото cover() отдаёт .svg-заглушку (COVER_EXT по умолчанию
// "svg") — карусель не пустует, при добавлении public/categories/<slug>.jpg
// просто флипнуть COVER_EXT в "jpg".
export const CATEGORY_ART: CategoryArt[] = [
  entry("entrance",  "Входные двери",     "Металлические · уличные",      "#140a06"),
  entry("interior",  "Межкомнатные",      "Распашные · купе · стекло",    "#16100a"),
  entry("furniture", "Мягкая мебель",     "Диваны · кресла · пуфы",       "#0b0f1c"),
  entry("kitchen",   "Кухни",             "Гарнитуры · фасады · острова", "#0f1310"),
  entry("bedroom",   "Спальня",           "Шкафы · комоды · кровати",     "#150f08"),
  entry("office",    "Столы и стулья",    "Обеденные · рабочие · барные", "#08130f"),
  entry("lighting",  "Освещение",         "Люстры · бра · торшеры",       "#12100a"),
  entry("bathroom",  "Сантехника",        "Ванны · раковины · душевые",   "#0a1014"),
  entry("decor",     "Декор",             "Вазы · картины · зеркала",     "#120c1a"),
  entry("outdoor",   "Садовая мебель",    "Сад · терраса · беседка",      "#0a1207"),
  entry("stairs",    "Лестницы",          "Маршевые · винтовые",          "#0e0a14"),
  entry("fence",     "Заборы",            "Сварные · кованые · еврозабор","#0c1208"),
  entry("windows",   "Окна",              "Пластиковые · деревянные",     "#0a1216"),
  entry("gate",      "Ворота",            "Откатные · распашные · секц.", "#100c0a"),
];

const BY_SLUG = new Map<string, CategoryArt>(CATEGORY_ART.map(c => [c.slug, c]));
// interior и lighting теперь собственные записи в CATEGORY_ART — алиасы
// больше не нужны. Оставлен только safety-fallback в artForCategory.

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
