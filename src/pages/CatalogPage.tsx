import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { getProducts } from "../lib/api";
import { useWishlist } from "../hooks/useWishlist";
import { useLiveCatalog } from "../hooks/useLiveCatalog";
import { useLocale } from "../hooks/useLocale";
import { WishlistBtn } from "../components/WishlistBtn";
import { LazyImg } from "../components/LazyImg";
import { MetaTags } from "../components/MetaTags";
import { metrica } from "../lib/metrica";
import { CITY_BY_SLUG } from "../lib/cities";
import { VALID_CATEGORIES, CATEGORY_LABELS as CATEGORY_LABELS_GLOBAL } from "../lib/categories";
import type { Product } from "../types";

/* Premium fallback when a product has no photo — a dimensional object tile,
   not a flat grey rectangle. Reads as "3D model" on the dark catalog. */
function ObjectThumb() {
  return (
    <div className="cx-thumb-fallback" aria-hidden>
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" />
        <path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" />
      </svg>
    </div>
  );
}


function SkeletonCard() {
  return (
    <div className="cx-card cx-card--skeleton">
      <div className="cx-skel cx-skel-thumb" />
      <div className="cx-card-info">
        <div className="cx-skel cx-skel-line" style={{ width: "70%" }} />
        <div className="cx-skel cx-skel-line" style={{ width: "40%", marginTop: 8 }} />
      </div>
    </div>
  );
}

const IconAR = ({ s = 14 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" />
  </svg>
);

export function CatalogPage() {
  const { category, city: citySlug } = useParams<{ category: string; city?: string }>();
  const city = citySlug ? CITY_BY_SLUG[citySlug] : undefined;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useLocale();
  const CATEGORY_LABELS = CATEGORY_LABELS_GLOBAL;

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (category && !VALID_CATEGORIES.has(category)) navigate("/", { replace: true });
  }, [category, navigate]);

  useEffect(() => {
    if (category && VALID_CATEGORIES.has(category)) metrica.catalogView();
  }, [category]);

  const reloadProducts = useCallback(async () => {
    if (!category) return;
    try { setProducts(await getProducts(category)); }
    catch { setProducts([]); }
    finally { setLoading(false); }
  }, [category]);

  useEffect(() => {
    if (!category) return;
    setLoading(true);
    void reloadProducts();
  }, [category]); // eslint-disable-line react-hooks/exhaustive-deps

  useLiveCatalog((event) => {
    if (event.type === "catalog_update" || event.type === "product_optimized") reloadProducts();
  });

  const { ids: wishlistIds } = useWishlist();
  const baseTitle = CATEGORY_LABELS[category || ""] || t("catalog.title");
  const title = city ? `${baseTitle} ${city.prepositional}` : baseTitle;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter(p => p.name.toLowerCase().includes(q)) : products;
  }, [search, products]);

  return (
    <div className="catalog-v3">
      <MetaTags
        title={title}
        description={city
          ? `${title} с доставкой по ${city.region}. Примерьте в AR в своей комнате до покупки. Без приложений, прямо в браузере.`
          : `${title} в AR — примерьте в своей комнате до покупки. Без приложений, прямо в браузере.`}
        url={city ? `https://ardesign.by/c/${city.slug}/doors/${category}` : `https://ardesign.by/doors/${category}`}
        jsonLd={city ? {
          "@context": "https://schema.org", "@type": "ItemList", name: title,
          description: `Каталог: ${baseTitle.toLowerCase()} ${city.prepositional}, доставка по ${city.region}.`,
          areaServed: { "@type": "City", name: city.ru, containedInPlace: { "@type": "AdministrativeArea", name: city.region }, addressCountry: "BY" },
          numberOfItems: products.length,
        } : undefined}
      />

      {/* Sticky glass header */}
      <header className="cx-header">
        <Link to="/" className="cx-icon-btn" aria-label={t("catalog.back")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <h1 className="cx-title">{title}</h1>
        <Link to="/wishlist" className="cx-icon-btn" aria-label={t("catalog.wishlist")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
          {wishlistIds.length > 0 && <span className="cx-wishlist-badge">{wishlistIds.length}</span>}
        </Link>
      </header>

      {/* Search only */}
      <div className="cx-controls">
        <div className="cx-search">
          <svg className="cx-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
          <input className="cx-search-input" type="search" placeholder={t("catalog.search")} value={search} onChange={e => setSearch(e.target.value)} />
          {search && <button className="cx-search-clear" onClick={() => setSearch("")} aria-label={t("catalog.clear")}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>}
        </div>
      </div>

      {/* Product grid */}
      <main className="cx-body">
        {loading ? (
          <div className="cx-grid">{Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}</div>
        ) : filtered.length === 0 ? (
          <div className="cx-empty">
            {search ? (
              <>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
                <p>{t("catalog.not_found", { q: search })}</p>
                <button className="cx-btn-ghost" onClick={() => setSearch("")}>{t("catalog.reset_search")}</button>
              </>
            ) : <p>{t("catalog.no_models")}</p>}
          </div>
        ) : (
          <div className="cx-grid">
            {filtered.map((p) => (
              <article key={p.id} className="cx-card">
                <Link to={`/model/${p.id}`} className="cx-card-media">
                  {p.thumbnail_url
                    ? <LazyImg src={p.thumbnail_url} alt={p.name} className="cx-card-img" aspect="4 / 5" />
                    : <ObjectThumb />}
                  <span className="cx-badge-ar">AR</span>
                </Link>

                <WishlistBtn productId={p.id} className="cx-wishlist" />

                <div className="cx-card-info">
                  <Link to={`/model/${p.id}`} className="cx-card-name">{p.name}</Link>
                  <Link to={`/model/${p.id}`} className="cx-card-ar-cta">
                    Примерить в AR
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

    </div>
  );
}
