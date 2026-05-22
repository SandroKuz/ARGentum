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
import { metrica } from "../lib/metrica";
import { CITY_BY_SLUG } from "../lib/cities";
import { VALID_CATEGORIES, CATEGORY_LABELS as CATEGORY_LABELS_GLOBAL } from "../lib/categories";
import type { Product, Manufacturer } from "../types";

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

// ── Compare overlay (split-screen) ──────────────────────────────────────────
interface CompareOverlayProps { a: Product; b: Product; onClose: () => void; }

function CompareOverlay({ a, b, onClose }: CompareOverlayProps) {
  const { t } = useLocale();
  const rows: { label: string; valA: string; valB: string }[] = [
    { label: t("catalog.manufacturer"), valA: a.manufacturer_name ?? "—", valB: b.manufacturer_name ?? "—" },
    { label: t("catalog.width_mm"),    valA: String(a.width_mm),           valB: String(b.width_mm) },
    { label: t("catalog.height_mm"),   valA: String(a.height_mm),          valB: String(b.height_mm) },
    { label: t("catalog.price"),       valA: formatPrice(a.price),         valB: formatPrice(b.price) },
  ];
  return (
    <div className="cx-compare-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="cx-compare-sheet" onClick={e => e.stopPropagation()}>
        <div className="cx-compare-head">
          <span className="cx-compare-title">{t("catalog.compare_title")}</span>
          <button className="cx-compare-close" onClick={onClose} aria-label={t("catalog.compare_close")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="cx-compare-cols">
          {[a, b].map(p => (
            <div key={p.id} className="cx-compare-col">
              {p.thumbnail_url
                ? <img className="cx-compare-thumb" src={p.thumbnail_url} alt={p.name} />
                : <div className="cx-compare-thumb"><ObjectThumb /></div>}
              <p className="cx-compare-name">{p.name}</p>
            </div>
          ))}
        </div>
        <div className="cx-compare-table">
          {rows.map(row => {
            const differs = row.valA !== row.valB;
            return (
              <div key={row.label} className={`cx-compare-row ${differs ? "is-diff" : ""}`}>
                <span className="cx-compare-rowlabel">{row.label}</span>
                <span className="cx-compare-rowval">{row.valA}</span>
                <span className="cx-compare-rowval">{row.valB}</span>
              </div>
            );
          })}
        </div>
        <div className="cx-compare-cta">
          <Link to={`/model/${a.id}`} className="cx-btn-ghost">{a.name} · AR</Link>
          <Link to={`/model/${b.id}`} className="cx-btn-ghost">{b.name} · AR</Link>
        </div>
      </div>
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
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);
  const [search, setSearch] = useState("");
  const selectedMfr = searchParams.get("mfr") ?? "all";
  const setSelectedMfr = useCallback((mfr: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (mfr === "all") next.delete("mfr"); else next.set("mfr", mfr);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<"default" | "price_asc" | "price_desc">("default");
  const selectRef = useRef<HTMLSelectElement>(null);

  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    if (category && !VALID_CATEGORIES.has(category)) navigate("/", { replace: true });
  }, [category, navigate]);

  useEffect(() => {
    if (category && VALID_CATEGORIES.has(category)) metrica.catalogView();
  }, [category]);

  useEffect(() => {
    if (!category) return;
    getManufacturers(category).then(setManufacturers);
  }, [category]);

  const reloadProducts = useCallback(async () => {
    if (!category) return;
    const mfr = selectedMfr === "all" ? undefined : selectedMfr;
    try { setProducts(await getProducts(category, mfr)); }
    catch { setProducts([]); }
    finally { setLoading(false); }
  }, [category, selectedMfr]);

  useEffect(() => {
    if (!category) return;
    setCompareIds([]);
    setLoading(true);
    void reloadProducts();
  }, [category, selectedMfr]); // eslint-disable-line react-hooks/exhaustive-deps

  useLiveCatalog((event) => {
    if (event.type === "catalog_update" || event.type === "product_optimized") reloadProducts();
  });

  const { ids: wishlistIds } = useWishlist();
  const baseTitle = CATEGORY_LABELS[category || ""] || t("catalog.title");
  const title = city ? `${baseTitle} ${city.prepositional}` : baseTitle;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? products.filter(p => p.name.toLowerCase().includes(q) || (p.manufacturer_name ?? "").toLowerCase().includes(q))
      : [...products];
    if (sort === "price_asc")  list.sort((a, b) => a.price - b.price);
    if (sort === "price_desc") list.sort((a, b) => b.price - a.price);
    return list;
  }, [search, products, sort]);

  const toggleCompare = (id: number) => {
    setCompareIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 2) return prev;
      return [...prev, id];
    });
  };

  const compareProducts = products.filter(p => compareIds.includes(p.id));
  const canOpenCompare = compareIds.length === 2;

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

      {/* Controls */}
      <div className="cx-controls">
        <div className="cx-search">
          <svg className="cx-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
          <input className="cx-search-input" type="search" placeholder={t("catalog.search")} value={search} onChange={e => setSearch(e.target.value)} />
          {search && <button className="cx-search-clear" onClick={() => setSearch("")} aria-label={t("catalog.clear")}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>}
        </div>
        <div className="cx-controls-row">
          <div className="cx-select-wrap">
            <select ref={selectRef} className="cx-select" value={selectedMfr} onChange={e => setSelectedMfr(e.target.value)}>
              <option value="all">{t("catalog.all_manufacturers")}</option>
              {manufacturers.map(m => <option key={m.id} value={m.slug}>{m.name}</option>)}
            </select>
            <svg className="cx-select-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </div>
          <div className="cx-sort">
            {(["default", "price_asc", "price_desc"] as const).map(s => (
              <button key={s} className={`cx-sort-btn ${sort === s ? "is-active" : ""}`} onClick={() => setSort(s)}>
                {s === "default" ? t("catalog.sort_popular") : s === "price_asc" ? t("catalog.sort_cheaper") : t("catalog.sort_pricier")}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product grid */}
      <main className="cx-body" style={{ paddingBottom: compareIds.length > 0 ? 104 : undefined }}>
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
            {filtered.map((p, idx) => {
              const inCompare = compareIds.includes(p.id);
              const compareDisabled = compareIds.length >= 2 && !inCompare;
              const has3d = p.model_url && !p.model_url.startsWith("pending:");
              return (
                <article key={p.id} className={`cx-card ${inCompare ? "is-comparing" : ""}`}>
                  <Link to={`/model/${p.id}`} className="cx-card-media">
                    {p.thumbnail_url
                      ? <LazyImg src={p.thumbnail_url} alt={p.name} className="cx-card-img" aspect="4 / 5" />
                      : <ObjectThumb />}
                    {idx === 0 && <span className="cx-badge cx-badge--hit">{t("catalog.hit")}</span>}
                    {idx === 1 && <span className="cx-badge cx-badge--new">{t("catalog.new")}</span>}
                    {has3d && <span className="cx-badge-3d">3D</span>}
                  </Link>

                  <WishlistBtn productId={p.id} className="cx-wishlist" />

                  <button
                    className={`cx-compare ${inCompare ? "is-active" : ""}`}
                    onClick={e => { e.preventDefault(); e.stopPropagation(); toggleCompare(p.id); }}
                    disabled={compareDisabled}
                    aria-label={inCompare ? t("catalog.remove_compare") : t("catalog.add_compare")}
                    title={inCompare ? t("catalog.remove_compare") : t("catalog.add_compare")}
                  >
                    {inCompare
                      ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                      : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>}
                  </button>

                  <div className="cx-card-info">
                    {p.manufacturer_name && <span className="cx-card-mfr">{p.manufacturer_name}</span>}
                    <Link to={`/model/${p.id}`} className="cx-card-name">{p.name}</Link>
                    <div className="cx-card-foot">
                      <span className="cx-card-price">{formatPrice(p.price)}</span>
                      <Link to={`/model/${p.id}?ar=1`} className="cx-card-ar" aria-label={t("catalog.try_ar")}>
                        <IconAR s={14} />AR
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Door voting */}
      {products.length >= 2 && (
        <DoorVote productA={products[0]} productB={products[Math.min(1, products.length - 1)]} />
      )}

      {/* Compare bar */}
      {compareIds.length > 0 && (
        <div className="cx-compare-bar">
          <div className="cx-compare-slots">
            {[0, 1].map(i => {
              const p = compareProducts[i];
              return (
                <div key={i} className={`cx-compare-slot ${p ? "is-filled" : ""}`}>
                  {p ? (
                    <>
                      <span className="cx-compare-slot-name">{p.name}</span>
                      <button className="cx-compare-slot-x" onClick={() => toggleCompare(p.id)} aria-label={t("catalog.remove_compare")}>×</button>
                    </>
                  ) : <span className="cx-compare-slot-empty">{t("catalog.door_slot", { n: String(i + 1) })}</span>}
                </div>
              );
            })}
          </div>
          <button className="cx-compare-go" disabled={!canOpenCompare} onClick={() => setShowCompare(true)}>
            {canOpenCompare ? t("catalog.compare") : t("catalog.choose_more", { n: String(2 - compareIds.length) })}
          </button>
        </div>
      )}

      {showCompare && compareProducts.length === 2 && (
        <CompareOverlay a={compareProducts[0]} b={compareProducts[1]} onClose={() => setShowCompare(false)} />
      )}
    </div>
  );
}
