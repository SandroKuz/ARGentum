import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWishlist } from "../hooks/useWishlist";
import { useSession } from "../hooks/useSession";
import { getWishlist } from "../lib/api";
import { getProducts } from "../lib/api";
import { formatPrice } from "../lib/utils";
import { ALL_CATEGORIES } from "../lib/categories";
import { artForCategory } from "../lib/category-art";
import { WishlistBtn } from "../components/WishlistBtn";
import { EmptyState } from "../components/EmptyState";
import { MetaTags } from "../components/MetaTags";
import type { Product } from "../types";

function WishlistSkeleton() {
  return (
    <div className="wishlist-grid">
      {[1, 2, 3, 4].map(i => (
        <div key={i} className="wishlist-card">
          <div className="wishlist-card-img">
            <div className="skeleton" style={{ width: "100%", height: "100%" }} />
          </div>
          <div className="wishlist-card-info">
            <div className="skeleton" style={{ height: 14, width: "80%", marginBottom: 6 }} />
            <div className="skeleton" style={{ height: 12, width: "50%", marginBottom: 6 }} />
            <div className="skeleton" style={{ height: 12, width: "40%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function WishlistPage() {
  const { ids, count, clear } = useWishlist();
  const { user } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (ids.length === 0) { setProducts([]); setLoading(false); return; }
    setLoading(true);

    const load = user
      // Authenticated: use /api/wishlist which already has product details
      ? getWishlist().then(data => data.items as unknown as Product[])
      // Guest: fetch every category in parallel and filter by local IDs.
      // Adding a new category in lib/categories.ts auto-includes it here.
      : Promise.all(ALL_CATEGORIES.map(c => getProducts(c.slug)))
          .then(lists => lists.flat().filter(p => ids.includes(p.id)));

    load.catch(() => [] as Product[])
      .then(setProducts)
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.length, user?.id]);

  return (
    <div className="page wishlist-page">
      <MetaTags title="Избранное" description="Сохранённые товары — вернитесь и примерьте у себя дома в любое время" />

      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад" viewTransition>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Избранное {count > 0 && `(${count})`}</h1>
        {count > 0
          ? <button className="link-btn" onClick={clear} style={{ color: "#ff3b30" }}>Очистить</button>
          : <div style={{ width: 60 }} />}
      </header>

      <main className="page-body wishlist-body">
        {loading ? (
          <WishlistSkeleton />
        ) : products.length === 0 ? (
          <EmptyState
            icon="♡"
            title="Избранное пусто"
            sub="Нажимайте ♡ на карточках чтобы сохранять"
            ctaHref="/doors/entrance"
            ctaLabel="Смотреть каталог"
          />
        ) : (
          <div className="wishlist-grid">
            {products.map(p => (
              <div key={p.id} className="wishlist-card">
                <WishlistBtn productId={p.id} className="wishlist-card-heart" />
                <Link to={`/model/${p.id}`} className="wishlist-card-link" viewTransition>
                  <div className="wishlist-card-img">
                    <img
                      src={p.thumbnail_url || artForCategory(p.category).thumb}
                      alt={p.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                    />
                  </div>
                  <div className="wishlist-card-info">
                    <p className="wishlist-card-name">{p.name}</p>
                    {p.manufacturer_name && <p className="wishlist-card-brand">{p.manufacturer_name}</p>}
                    <p className="wishlist-card-price">{formatPrice(p.price)}</p>
                  </div>
                </Link>
                <Link to={`/model/${p.id}?ar=1`} className="wishlist-ar-btn" viewTransition>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  Примерить у себя
                </Link>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
