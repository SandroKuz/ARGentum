/**
 * Public seller profile page — /seller/:slug
 * Shows all products by that seller with AR CTA and referral links.
 */
import { useEffect, useState } from "react";
import { DoorOpen } from "lucide-react";
import { useParams, Link } from "react-router-dom";
import { getProducts } from "../lib/api";
import { formatPrice } from "../lib/utils";
import { LazyImg } from "../components/LazyImg";
import { MetaTags } from "../components/MetaTags";
import type { Product } from "../types";

function sellerDisplayName(slug: string) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

export function SellerPage() {
  const { slug } = useParams<{ slug: string }>();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const storeName = sellerDisplayName(slug ?? "");

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    // Fetch products filtered by seller slug
    getProducts(undefined, undefined, slug)
      .then(p => { setProducts(p); setLoading(false); })
      .catch(() => setLoading(false));
  }, [slug]);

  return (
    <div className="page seller-page">
      <MetaTags
        title={`${storeName} — AR примерка дверей`}
        description={`Магазин ${storeName}: примерьте двери в своей комнате прямо в браузере. AR без приложений.`}
      />

      <header className="seller-page-header">
        <Link to="/" className="back-btn" aria-label="Главная">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div className="seller-page-identity">
          <div className="seller-page-avatar">
            {storeName.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="seller-page-name">{storeName}</h1>
            <p className="seller-page-sub">Официальный магазин на ARdesign</p>
          </div>
        </div>
      </header>

      {/* Store stats bar */}
      <div className="seller-page-stats">
        <div className="seller-page-stat">
          <p className="seller-page-stat-num">{loading ? "—" : products.length}</p>
          <p className="seller-page-stat-lbl">Моделей</p>
        </div>
        <div className="seller-page-stat-divider" />
        <div className="seller-page-stat">
          <p className="seller-page-stat-num">AR</p>
          <p className="seller-page-stat-lbl">Без приложений</p>
        </div>
        <div className="seller-page-stat-divider" />
        <div className="seller-page-stat">
          <p className="seller-page-stat-num">Бесплатно</p>
          <p className="seller-page-stat-lbl">Примерка</p>
        </div>
      </div>

      {/* AR invitation banner */}
      <div className="seller-ar-invite">
        <div className="seller-ar-invite-icon" aria-hidden="true"><DoorOpen size={28} strokeWidth={1.6} /></div>
        <div>
          <p className="seller-ar-invite-title">Примерьте дверь у себя дома</p>
          <p className="seller-ar-invite-sub">Без приложений · Наведите камеру на пол</p>
        </div>
      </div>

      <main className="page-body seller-page-body">
        {loading ? (
          <div className="loading-spinner" />
        ) : products.length === 0 ? (
          <div className="empty-state">
            <p style={{ marginBottom: 8 }} aria-hidden="true"><DoorOpen size={48} strokeWidth={1.4} /></p>
            <p>У этого продавца пока нет AR моделей</p>
          </div>
        ) : (
          <div className="product-grid">
            {products.map(p => (
              <Link
                key={p.id}
                // Referral link — free AR for buyer, attribution for seller
                to={`/s/${slug}/${p.id}`}
                className="product-card product-card-v2"
              >
                <span className="product-ar-pill" aria-label="AR">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  AR
                </span>
                {p.thumbnail_url
                  ? <LazyImg src={p.thumbnail_url} alt={p.name} className="product-thumb" aspect="4 / 5" />
                  : (
                    <div className="door-thumb">
                      <svg viewBox="0 0 80 120" fill="none" className="door-thumb-svg">
                        <rect x="4" y="2" width="72" height="116" rx="3" fill="#e8e8ed" />
                        <rect x="10" y="8" width="60" height="104" rx="2" fill="#d1d1d6" />
                        <rect x="16" y="14" width="48" height="36" rx="1.5" fill="#c7c7cc" />
                        <rect x="16" y="58" width="48" height="46" rx="1.5" fill="#c7c7cc" />
                        <rect x="60" y="58" width="4" height="14" rx="2" fill="#aeaeb2" />
                      </svg>
                    </div>
                  )}
                <div className="product-info">
                  <span className="product-name">{p.name}</span>
                  <span className="product-price">{formatPrice(p.price)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      {/* Footer CTA for sellers */}
      <div className="seller-page-footer-cta">
        <p>Хотите так же показывать свои двери в AR?</p>
        <Link to="/register" className="btn-primary">Зарегистрировать магазин</Link>
      </div>
    </div>
  );
}
