/**
 * BY market geo allowlist for programmatic-SEO catalog pages.
 *
 * URL pattern: /c/:city/doors/:category — city slug must be in CITIES.
 * Anything else 404s. Keeps path-injection from creating phantom indexable URLs.
 */

export interface CityInfo {
  slug: string;             // URL slug (ASCII)
  ru: string;               // Nominative case "Минск"
  prepositional: string;    // "в Минске" — for headers / JSON-LD
  region: string;           // "Минская область"
  population: number;       // For sitemap priority weighting
}

export const CITIES: CityInfo[] = [
  { slug: "minsk",    ru: "Минск",    prepositional: "в Минске",    region: "Минская область",  population: 2_000_000 },
  { slug: "gomel",    ru: "Гомель",   prepositional: "в Гомеле",    region: "Гомельская область", population: 510_000 },
  { slug: "vitebsk",  ru: "Витебск",  prepositional: "в Витебске",  region: "Витебская область",  population: 360_000 },
  { slug: "grodno",   ru: "Гродно",   prepositional: "в Гродно",    region: "Гродненская область", population: 360_000 },
  { slug: "mogilev",  ru: "Могилёв",  prepositional: "в Могилёве",  region: "Могилёвская область", population: 350_000 },
  { slug: "brest",    ru: "Брест",    prepositional: "в Бресте",    region: "Брестская область",  population: 340_000 },
];

export const CITY_BY_SLUG: Record<string, CityInfo> = Object.fromEntries(
  CITIES.map(c => [c.slug, c]),
);

/**
 * Categories that get programmatic SEO landing pages per city (top-of-funnel).
 * Curated subset of ALL_CATEGORIES — high BY search volume, leaves long-tail
 * categories out of the sitemap to keep crawl budget focused.
 *
 * 6 cities × 6 categories = 36 indexable city-scoped URLs.
 */
export const SEO_CATEGORIES = ["entrance", "interior", "furniture", "lighting", "stairs", "fence"] as const;
export type SeoCategory = typeof SEO_CATEGORIES[number];

/** True if a slug is one of the indexable BY cities. Constant-time lookup. */
export function isCity(slug: string | undefined): slug is string {
  return !!slug && Object.hasOwn(CITY_BY_SLUG, slug);
}
