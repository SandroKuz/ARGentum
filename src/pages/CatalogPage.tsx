import { useEffect, useState, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { getProducts, getManufacturers } from "../lib/api";
import { useWishlist } from "../hooks/useWishlist";
import { WishlistBtn } from "../components/WishlistBtn";
import { MetaTags } from "../components/MetaTags";
import type { Product, Manufacturer } from "../types";

const CATEGORY_LABELS: Record<string, string> = {
  entrance: "Входные двери",
  interior: "Межкомнатные двери",
};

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

export function CatalogPage() {
  const { category } = useParams<{ category: string }>();
  const navigate = useNavigate();

  const [products, setProducts] = useState<Product[]>([]);
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);
  const [selectedMfr, setSelectedMfr] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (category !== "entrance" && category !== "interior") {
      navigate("/", { replace: true });
    }
  }, [category, navigate]);

  // Load manufacturers for dropdown
  useEffect(() => {
    if (!category) return;
    getManufacturers(category).then(setManufacturers);
  }, [category]);

  // Load products (re-run on manufacturer filter change)
  useEffect(() => {
    if (!category) return;
    setLoading(true);
    const mfr = selectedMfr === "all" ? undefined : selectedMfr;
    getProducts(category, mfr).then(p => {
      setProducts(p);
      setLoading(false);
    });
  }, [category, selectedMfr]);

  const { ids: wishlistIds } = useWishlist();
  const title = CATEGORY_LABELS[category || ""] || "Двери";
  const formatPrice = (p: number) => p.toLocaleString("ru-RU") + " BYN";

  return (
    <div className="page catalog-page">
      <MetaTags title={title} description={`${title} в AR — примерьте в своей комнате до покупки. Без приложений, прямо в браузере.`} />
      {/* Header */}
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{title}</h1>
        <Link to="/wishlist" className="icon-btn" aria-label="Избранное" style={{ position: "relative" }}>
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
            <option value="all">Все производители</option>
            {manufacturers.map(m => (
              <option key={m.id} value={m.slug}>{m.name}</option>
            ))}
          </select>
          <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      </div>

      {/* Product grid */}
      <main className="page-body catalog-body">
        {loading ? (
          <div className="loading-spinner" />
        ) : products.length === 0 ? (
          <p className="empty-state">Нет моделей по выбранному фильтру</p>
        ) : (
          <div className="product-grid">
            {products.map((p, idx) => (
              <div key={p.id} className="product-card product-card-v2">
                {idx === 0 && <span className="product-badge hit">Хит</span>}
                {idx === 1 && <span className="product-badge new">Новинка</span>}
                <WishlistBtn productId={p.id} className="product-wishlist-btn" />

                {/* AR pill — top right */}
                <Link to={`/model/${p.id}?ar=1`} className="product-ar-pill" aria-label="Примерить в AR">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  AR
                </Link>

                {/* Tap card → model detail */}
                <Link to={`/model/${p.id}`} className="product-card-link">
                  <DoorThumb category={p.category} />
                  <div className="product-info">
                    <span className="product-name">{p.name}</span>
                    <span className="product-price">{formatPrice(p.price)}</span>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
