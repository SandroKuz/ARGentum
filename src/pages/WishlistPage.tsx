import { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { useWishlist } from "../hooks/useWishlist";
import { useSession } from "../hooks/useSession";
import { getWishlist } from "../lib/api";
import { getProducts } from "../lib/api";
import { ALL_CATEGORIES } from "../lib/categories";
import { artForCategory } from "../lib/category-art";
import { WishlistBtn } from "../components/WishlistBtn";
import { EmptyState } from "../components/EmptyState";
import { MetaTags } from "../components/MetaTags";
import type { Product } from "../types";

/**
 * WishlistPage — Pinterest-style "доска вдохновения".
 *
 * Master-Prompt 2 (Совет): "ИЗБРАННОЕ — Должно работать как Pinterest…
 * Сохраняются: комнаты, двери, мебель, подборки. Цены скрыть."
 *
 * Implementation:
 * - CSS-columns masonry with deterministic per-id height variance → the
 *   organic Pinterest rhythm without a JS layout engine.
 * - "Подборки" = category filter chips so a saved board can be sliced by
 *   room type (двери / мягкая / корпусная …).
 * - Prices removed from the card entirely (founder + master-prompt rule).
 *   The buyer browses on desire, not on number-shopping; price surfaces only
 *   on the product page via the seller's inquiry flow.
 * - Hover/tap overlay: "Примерить у себя" arrow — the board pushes back into
 *   the AR quest instead of dead-ending.
 */
function WishlistSkeleton() {
  return (
    <div className="pin-masonry">
      {[0, 1, 2, 3, 4, 5].map(i => (
        <div key={i} className="pin-card pin-card--skeleton" style={{ aspectRatio: i % 2 ? "3 / 4" : "4 / 5" }}>
          <div className="skeleton" style={{ width: "100%", height: "100%" }} />
        </div>
      ))}
    </div>
  );
}

// Deterministic aspect ratio per product id — same product always lands in the
// same shape, so re-renders don't reshuffle the board. Three Pinterest-ish
// ratios in a fixed cycle.
const RATIOS = ["3 / 4", "4 / 5", "1 / 1", "3 / 5", "4 / 5", "1 / 1.2"];
function ratioFor(id: number) {
  return RATIOS[id % RATIOS.length];
}

export function WishlistPage() {
  const { ids, count, clear, reconcile } = useWishlist();
  const { user } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCollection, setActiveCollection] = useState<string>("all");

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

    load
      .then(list => {
        setProducts(list);
        // Чистим «мёртвые» id (товар удалён) → бейдж перестаёт врать.
        reconcile(list.map(p => p.id));
      })
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.length, user?.id]);

  // "Подборки" — only show chips for categories actually present on the board.
  const collections = useMemo(() => {
    const present = new Set<string>(products.map(p => p.category));
    return ALL_CATEGORIES.filter(c => present.has(c.slug));
  }, [products]);

  const visible = useMemo(() => {
    if (activeCollection === "all") return products;
    return products.filter(p => p.category === activeCollection);
  }, [products, activeCollection]);

  return (
    <div className="page wishlist-page">
      <MetaTags
        title="Моя доска — ARdesign"
        description="Доска вдохновения — сохранённые товары, которые можно примерить у себя дома в любое время"
        url="https://ardesign.by/wishlist"
      />

      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад" viewTransition>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Моя доска {count > 0 && `(${count})`}</h1>
        {count > 0
          ? <button className="link-btn" onClick={clear} style={{ color: "#ff3b30" }}>Очистить</button>
          : <div style={{ width: 60 }} />}
      </header>

      {/* Подборки — collection chips. Only render when the buyer has saved
          items spanning more than one category. */}
      {!loading && collections.length > 1 && (
        <div className="pin-collections" role="tablist" aria-label="Подборки">
          <button
            role="tab"
            aria-selected={activeCollection === "all"}
            className={`pin-chip ${activeCollection === "all" ? "pin-chip--on" : ""}`}
            onClick={() => setActiveCollection("all")}
          >
            Все
          </button>
          {collections.map(c => (
            <button
              key={c.slug}
              role="tab"
              aria-selected={activeCollection === c.slug}
              className={`pin-chip ${activeCollection === c.slug ? "pin-chip--on" : ""}`}
              onClick={() => setActiveCollection(c.slug)}
            >
              {c.short}
            </button>
          ))}
        </div>
      )}

      <main className="page-body wishlist-body">
        {loading ? (
          <WishlistSkeleton />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Heart size={40} strokeWidth={1.4} aria-hidden="true" />}
            title="Доска пуста"
            sub="Нажимай на сердечко у товаров — собирай свою доску вдохновения"
            ctaHref="/entrance"
            ctaLabel="Смотреть каталог"
          />
        ) : (
          <div className="pin-masonry">
            {visible.map(p => (
              <Link
                key={p.id}
                to={`/model/${p.id}`}
                className="pin-card"
                style={{ aspectRatio: ratioFor(p.id) }}
                viewTransition
              >
                <img
                  src={p.thumbnail_url || artForCategory(p.category).card}
                  alt={p.name}
                  className="pin-photo"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                />

                {/* Heart stays top-right for one-tap un-save. stopPropagation
                    so it doesn't trigger the card's navigation. */}
                <span className="pin-heart" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
                  <WishlistBtn productId={p.id} />
                </span>

                {/* Bottom gradient overlay with name + "примерить" CTA — the
                    board pushes back into the AR quest. No price (master-prompt). */}
                <span className="pin-overlay">
                  <span className="pin-name">{p.name}</span>
                  <span className="pin-try">
                    Примерить у себя
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
