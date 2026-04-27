import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { getProducts, getManufacturers } from "../lib/api";
import { formatPrice } from "../lib/utils";
import { useWishlist } from "../hooks/useWishlist";
import { useLiveCatalog } from "../hooks/useLiveCatalog";
import { useLocale } from "../hooks/useLocale";
import { WishlistBtn } from "../components/WishlistBtn";
import { DoorVote } from "../components/DoorVote";
import { LazyImg } from "../components/LazyImg";
import { MetaTags } from "../components/MetaTags";
import { CITY_BY_SLUG } from "../lib/cities";
import type { Product, Manufacturer } from "../types";

const VALID_CATEGORIES = new Set([
  "entrance", "interior", "furniture", "lighting",
  "bathroom", "kitchen", "bedroom", "office", "outdoor", "decor",
]);

// Door silhouette SVG placeholder (no heavy 3D model per card)
function DoorThumb({ category }: { category: string }) {
  return (
    <div className="door-thumb">
      <svg
        viewBox="0 0 80 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="door-thumb-svg"
      >
        {/* Frame */}
        <rect x="4" y="2" width="72" height="116" rx="3" fill="#e8e8ed" />
        {/* Panel */}
        <rect x="10" y="8" width="60" height="104" rx="2" fill="#d1d1d6" />
        {/* Upper panel */}
        <rect x="16" y="14" width="48" height="36" rx="1.5" fill="#c7c7cc" />
        {/* Lower panel */}
        <rect x="16" y="58" width="48" height="46" rx="1.5" fill="#c7c7cc" />
        {/* Handle */}
        {category === "entrance" ? (
          <rect x="60" y="58" width="4" height="14" rx="2" fill="#aeaeb2" />
        ) : (
          <rect x="62" y="62" width="3" height="10" rx="1.5" fill="#aeaeb2" />
        )}
      </svg>
    </div>
  );
}

// ── Compare overlay (split-screen) ──────────────────────────────────────────
interface CompareOverlayProps {
  a: Product;
  b: Product;
  onClose: () => void;
}

function CompareOverlay({ a, b, onClose }: CompareOverlayProps) {
  const { t } = useLocale();
  const rows: { label: string; valA: string; valB: string }[] = [
    { label: t("catalog.manufacturer"), valA: a.manufacturer_name ?? "—", valB: b.manufacturer_name ?? "—" },
    { label: t("catalog.width_mm"),    valA: String(a.width_mm),           valB: String(b.width_mm) },
    { label: t("catalog.height_mm"),   valA: String(a.height_mm),          valB: String(b.height_mm) },
    { label: t("catalog.price"),       valA: formatPrice(a.price),         valB: formatPrice(b.price) },
  ];

  return (
    <div className="compare-overlay" role="dialog" aria-modal="true">
      <div className="compare-sheet">
        {/* Header */}
        <div className="compare-header">
          <span className="compare-title">{t("catalog.compare_title")}</span>
          <button className="compare-close" onClick={onClose} aria-label={t("catalog.compare_close")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Product headers */}
        <div className="compare-products">
          {[a, b].map(p => (
            <div key={p.id} className="compare-product-col">
              {p.thumbnail_url
                ? <img className="compare-thumb" src={p.thumbnail_url} alt={p.name} />
                : <div className="compare-thumb-placeholder"><DoorThumb category={p.category} /></div>}
              <p className="compare-product-name">{p.name}</p>
            </div>
          ))}
        </div>

        {/* Attribute rows */}
        <div className="compare-table">
          {rows.map(row => {
            const differs = row.valA !== row.valB;
            return (
              <div key={row.label} className={`compare-row ${differs ? "compare-row-diff" : ""}`}>
                <span className="compare-row-label">{row.label}</span>
                <span className={`compare-row-val ${differs ? "compare-val-a" : ""}`}>{row.valA}</span>
                <span className={`compare-row-val ${differs ? "compare-val-b" : ""}`}>{row.valB}</span>
              </div>
            );
          })}
        </div>

        {/* CTA row */}
        <div className="compare-cta-row">
          <Link to={`/model/${a.id}`} className="compare-cta-btn">AR →</Link>
          <Link to={`/model/${b.id}`} className="compare-cta-btn">AR →</Link>
        </div>
      </div>
    </div>
  );
}

// Skeleton card while loading
function SkeletonCard() {
  return (
    <div className="product-card product-card-v2 skeleton-card">
      <div className="skeleton skeleton-thumb" />
      <div className="product-info" style={{ padding: "10px 12px 12px" }}>
        <div className="skeleton skeleton-text" style={{ width: "72%", marginBottom: 8 }} />
        <div className="skeleton skeleton-text" style={{ width: "40%" }} />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────

export function CatalogPage() {
  const { category, city: citySlug } = useParams<{ category: string; city?: string }>();
  const city = citySlug ? CITY_BY_SLUG[citySlug] : undefined;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useLocale();

  // Category label map — uses t() for locale-aware labels
  const CATEGORY_LABELS: Record<string, string> = {
    entrance:  t("catalog.entrance"),
    interior:  t("catalog.interior"),
    furniture: t("catalog.furniture"),
    lighting:  t("catalog.lighting"),
    bathroom:  t("catalog.bathroom"),
    kitchen:   t("catalog.kitchen"),
    bedroom:   t("catalog.bedroom"),
    office:    t("catalog.office"),
    outdoor:   t("catalog.outdoor"),
    decor:     t("catalog.decor"),
  };

  const [products, setProducts] = useState<Product[]>([]);
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);
  const [search, setSearch] = useState("");
  // Manufacturer filter is persisted in URL as ?mfr=slug
  const selectedMfr = searchParams.get("mfr") ?? "all";
  const setSelectedMfr = useCallback((mfr: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (mfr === "all") next.delete("mfr");
      else next.set("mfr", mfr);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<"default" | "price_asc" | "price_desc">("default");
  const selectRef = useRef<HTMLSelectElement>(null);

  // Compare mode
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    if (category && !VALID_CATEGORIES.has(category)) {
      navigate("/", { replace: true });
    }
  }, [category, navigate]);

  // Load manufacturers for dropdown
  useEffect(() => {
    if (!category) return;
    getManufacturers(category).then(setManufacturers);
  }, [category]);

  // Load products (re-run on manufacturer filter change)
  // Also reset compare selection to avoid comparing across filters
  const reloadProducts = useCallback(async () => {
    if (!category) return;
    const mfr = selectedMfr === "all" ? undefined : selectedMfr;
    try {
      const p = await getProducts(category, mfr);
      setProducts(p);
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [category, selectedMfr]);

  useEffect(() => {
    if (!category) return;
    setCompareIds([]);
    setLoading(true);
    void reloadProducts();
  }, [category, selectedMfr]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live catalog: refresh silently when server pushes catalog_update
  useLiveCatalog((event) => {
    if (event.type === "catalog_update" || event.type === "product_optimized") {
      reloadProducts();
    }
  });

  const { ids: wishlistIds } = useWishlist();
  const baseTitle = CATEGORY_LABELS[category || ""] || t("catalog.title");
  const title = city ? `${baseTitle} ${city.prepositional}` : baseTitle;

  // Memoized search filter + sort
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = q
      ? products.filter(p =>
          p.name.toLowerCase().includes(q) ||
          (p.manufacturer_name ?? "").toLowerCase().includes(q),
        )
      : [...products];
    if (sort === "price_asc")  list.sort((a, b) => a.price - b.price);
    if (sort === "price_desc") list.sort((a, b) => b.price - a.price);
    return list;
  }, [search, products, sort]);

  const toggleCompare = (id: number) => {
    setCompareIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 2) return prev; // max 2
      return [...prev, id];
    });
  };

  const compareProducts = products.filter(p => compareIds.includes(p.id));
  const canOpenCompare = compareIds.length === 2;

  return (
    <div className="page catalog-page">
      <MetaTags
        title={title}
        description={
          city
            ? `${title} с доставкой по ${city.region}. Примерьте в AR в своей комнате до покупки. Без приложений, прямо в браузере.`
            : `${title} в AR — примерьте в своей комнате до покупки. Без приложений, прямо в браузере.`
        }
        url={
          city
            ? `https://ardesign.by/c/${city.slug}/doors/${category}`
            : `https://ardesign.by/doors/${category}`
        }
        jsonLd={
          city
            ? {
                "@context": "https://schema.org",
                "@type": "ItemList",
                name: title,
                description: `Каталог: ${baseTitle.toLowerCase()} ${city.prepositional}, доставка по ${city.region}.`,
                areaServed: {
                  "@type": "City",
                  name: city.ru,
                  containedInPlace: { "@type": "AdministrativeArea", name: city.region },
                  addressCountry: "BY",
                },
                numberOfItems: products.length,
              }
            : undefined
        }
      />
      {/* Header */}
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label={t("catalog.back")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{title}</h1>
        <Link to="/wishlist" className="icon-btn" aria-label={t("catalog.wishlist")} style={{ position: "relative" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          {wishlistIds.length > 0 && (
            <span className="wishlist-badge">{wishlistIds.length}</span>
          )}
        </Link>
      </header>

      {/* Manufacturer dropdown — 1 step instead of separate page */}
      <div className="mfr-filter">
        <div className="select-wrap">
          <select
            ref={selectRef}
            className="mfr-select"
            value={selectedMfr}
            onChange={e => setSelectedMfr(e.target.value)}
          >
            <option value="all">{t("catalog.all_manufacturers")}</option>
            {manufacturers.map(m => (
              <option key={m.id} value={m.slug}>{m.name}</option>
            ))}
          </select>
          <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      </div>

      {/* Search bar */}
      <div className="catalog-search-wrap">
        <div className="catalog-search-box">
          <svg className="catalog-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            className="catalog-search-input"
            type="search"
            placeholder={t("catalog.search")}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button className="catalog-search-clear" onClick={() => setSearch("")} aria-label={t("catalog.clear")}>×</button>
          )}
        </div>
      </div>

      {/* Sort strip */}
      <div className="catalog-sort-strip">
        {(["default", "price_asc", "price_desc"] as const).map(s => (
          <button
            key={s}
            className={`catalog-sort-btn ${sort === s ? "active" : ""}`}
            onClick={() => setSort(s)}
          >
            {s === "default" ? t("catalog.sort_popular") : s === "price_asc" ? t("catalog.sort_cheaper") : t("catalog.sort_pricier")}
          </button>
        ))}
      </div>

      {/* Compare bar — floats above grid when any product selected */}
      {compareIds.length > 0 && (
        <div className="compare-bar">
          <div className="compare-bar-slots">
            {[0, 1].map(i => {
              const p = compareProducts[i];
              return (
                <div key={i} className={`compare-slot ${p ? "compare-slot-filled" : ""}`}>
                  {p ? (
                    <>
                      <span className="compare-slot-name">{p.name}</span>
                      <button className="compare-slot-remove" onClick={() => toggleCompare(p.id)} aria-label={t("catalog.remove_compare")}>×</button>
                    </>
                  ) : (
                    <span className="compare-slot-empty">{t("catalog.door_slot", { n: String(i + 1) })}</span>
                  )}
                </div>
              );
            })}
          </div>
          <button
            className={`compare-bar-btn ${canOpenCompare ? "compare-bar-btn-ready" : ""}`}
            disabled={!canOpenCompare}
            onClick={() => setShowCompare(true)}
          >
            {canOpenCompare ? t("catalog.compare") : t("catalog.choose_more", { n: String(2 - compareIds.length) })}
          </button>
        </div>
      )}

      {/* Product grid */}
      <main className="page-body catalog-body" style={{ paddingBottom: compareIds.length > 0 ? "96px" : undefined }}>
        {loading ? (
          <div className="product-grid">
            {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            {search ? (
              <>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 8 }}>
                  <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                </svg>
                <p>{t("catalog.not_found", { q: search })}</p>
                <button className="btn-ghost" style={{ marginTop: 12 }} onClick={() => setSearch("")}>{t("catalog.reset_search")}</button>
              </>
            ) : (
              <p>{t("catalog.no_models")}</p>
            )}
          </div>
        ) : (
          <div className="product-grid">
            {filtered.map((p, idx) => {
              const inCompare = compareIds.includes(p.id);
              const compareDisabled = compareIds.length >= 2 && !inCompare;
              return (
                <div key={p.id} className={`product-card product-card-v2 ${inCompare ? "product-card-comparing" : ""}`}>
                  {idx === 0 && <span className="product-badge hit">{t("catalog.hit")}</span>}
                  {idx === 1 && <span className="product-badge new">{t("catalog.new")}</span>}
                  <WishlistBtn productId={p.id} className="product-wishlist-btn" />

                  {/* Compare toggle — bottom-left of card */}
                  <button
                    className={`product-compare-btn ${inCompare ? "product-compare-btn-active" : ""}`}
                    onClick={e => { e.preventDefault(); e.stopPropagation(); toggleCompare(p.id); }}
                    disabled={compareDisabled}
                    aria-label={inCompare ? t("catalog.remove_compare") : t("catalog.add_compare")}
                    title={inCompare ? t("catalog.remove_compare") : t("catalog.add_compare")}
                  >
                    {inCompare ? (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
                      </svg>
                    )}
                  </button>

                  {/* AR pill — top right */}
                  <Link to={`/model/${p.id}?ar=1`} className="product-ar-pill" aria-label={t("catalog.try_ar")}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                      <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    AR
                  </Link>

                  {/* Tap card → model detail */}
                  <Link to={`/model/${p.id}`} className="product-card-link">
                    <div className="product-thumb-wrap">
                      {p.thumbnail_url
                        ? <LazyImg src={p.thumbnail_url} alt={p.name} className="product-thumb" aspect="4 / 5" />
                        : <DoorThumb category={p.category} />}
                      {p.model_url && !p.model_url.startsWith("pending:") && (
                        <span className="product-3d-badge" title="Есть 3D-модель для AR">3D</span>
                      )}
                    </div>
                    <div className="product-info">
                      {p.manufacturer_name && (
                        <span className="product-mfr">{p.manufacturer_name}</span>
                      )}
                      <span className="product-name">{p.name}</span>
                      <span className="product-price">{formatPrice(p.price)}</span>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Door voting — pick two random products from the list */}
      {products.length >= 2 && (
        <DoorVote
          productA={products[0]}
          productB={products[Math.min(1, products.length - 1)]}
        />
      )}

      {/* Compare overlay */}
      {showCompare && compareProducts.length === 2 && (
        <CompareOverlay
          a={compareProducts[0]}
          b={compareProducts[1]}
          onClose={() => setShowCompare(false)}
        />
      )}
    </div>
  );
}
