/**
 * Single source of truth for product categories.
 *
 * Used by:
 *   - lib/validate.ts (Zod enum for createProduct)
 *   - routes/{seller,catalog,import}.ts (server allowlist)
 *   - src/pages/{Catalog,MyProducts,Admin,AddProduct,Import,Wishlist}Page.tsx (UI labels)
 *   - src/lib/cities.ts SEO_CATEGORIES (programmatic SEO subset)
 *
 * Adding a new category? Edit ALL_CATEGORIES below — every consumer picks it
 * up automatically (no 12-place manual sync). To EXPOSE it as a city-scoped
 * landing page, also add the slug to SEO_CATEGORIES in src/lib/cities.ts.
 */

export interface CategoryInfo {
  slug:    string;       // URL slug + DB enum value
  ru:      string;       // Full Russian label ("Входные двери")
  short:   string;       // Compact label for chips/badges ("Входная")
  group:   "doors" | "interior" | "exterior";
  emoji?:  string;       // Optional visual hint
}

/**
 * Order matters — UI dropdowns/grids render in this order. Doors first
 * (legacy product line), then interior, then exterior. Add to the END
 * of the relevant group when extending.
 */
export const ALL_CATEGORIES: CategoryInfo[] = [
  // ── Doors ──
  { slug: "entrance",  ru: "Входные двери",        short: "Входная",   group: "doors",    emoji: "🚪" },
  { slug: "interior",  ru: "Межкомнатные двери",   short: "Межком.",   group: "doors",    emoji: "🚪" },

  // ── Interior furniture & fittings ──
  { slug: "furniture", ru: "Мебель",                short: "Мебель",   group: "interior", emoji: "🛋️" },
  { slug: "lighting",  ru: "Освещение",             short: "Свет",     group: "interior", emoji: "💡" },
  { slug: "bathroom",  ru: "Сантехника",            short: "Ванная",   group: "interior", emoji: "🛁" },
  { slug: "kitchen",   ru: "Кухонная мебель",       short: "Кухня",    group: "interior", emoji: "🍳" },
  { slug: "bedroom",   ru: "Мебель для спальни",    short: "Спальня",  group: "interior", emoji: "🛏️" },
  { slug: "office",    ru: "Офисная мебель",        short: "Офис",     group: "interior", emoji: "💼" },
  { slug: "decor",     ru: "Декор",                  short: "Декор",   group: "interior", emoji: "🖼️" },

  // ── Exterior + landscape ──
  { slug: "outdoor",   ru: "Садовая мебель",        short: "Сад",      group: "exterior", emoji: "⛱️" },
  { slug: "stairs",    ru: "Лестницы",              short: "Лестница", group: "exterior", emoji: "🪜" },
  { slug: "fence",     ru: "Заборы и ограждения",   short: "Забор",    group: "exterior", emoji: "🚧" },
  { slug: "windows",   ru: "Окна",                  short: "Окна",     group: "exterior", emoji: "🪟" },
  { slug: "gate",      ru: "Ворота",                short: "Ворота",   group: "exterior", emoji: "🏡" },
];

/** Constant-time slug lookup. */
export const CATEGORY_BY_SLUG: Record<string, CategoryInfo> = Object.fromEntries(
  ALL_CATEGORIES.map(c => [c.slug, c]),
);

/** Set of valid slugs — for `.has(category)` allowlist checks on the server. */
export const VALID_CATEGORIES = new Set(ALL_CATEGORIES.map(c => c.slug));

/** Slug → full Russian label. */
export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  ALL_CATEGORIES.map(c => [c.slug, c.ru]),
);

/** Slug → short label for tight UI (chips, badges, dropdown options). */
export const CATEGORY_SHORT_LABELS: Record<string, string> = Object.fromEntries(
  ALL_CATEGORIES.map(c => [c.slug, c.short]),
);

/** Tuple of all slugs — for Zod enum (z.enum requires a tuple, not a Set). */
export const CATEGORY_SLUGS = ALL_CATEGORIES.map(c => c.slug) as [string, ...string[]];

export type CategorySlug = typeof ALL_CATEGORIES[number]["slug"];
