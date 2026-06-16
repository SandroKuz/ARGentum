import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRooms } from "../hooks/useRooms";
import { getProducts } from "../lib/api";
import { ALL_CATEGORIES } from "../lib/categories";
import { artForCategory } from "../lib/category-art";
import { EmptyState } from "../components/EmptyState";
import { MetaTags } from "../components/MetaTags";
import type { Product } from "../types";

/**
 * RoomsPage — Pinterest-style "Мои комнаты" board.
 *
 * Master-Prompt 2 (Совет / Pinterest + IKEA Kreativ): the buyer composes
 * named rooms from products they've placed in AR. This page is the index —
 * one big card per room showing a 2×2 collage of the latest 4 products +
 * room name + item count. Tap → /rooms/:id for the detail view.
 *
 * Product details are loaded once (parallel fetch across categories, same
 * pattern as WishlistPage guest mode) and joined client-side with the
 * localStorage room records. No backend, no auth wall.
 */
export function RoomsPage() {
  const { rooms } = useRooms();
  const [productsById, setProductsById] = useState<Map<number, Product>>(new Map());
  const [loading, setLoading] = useState(true);

  // Fetch every category once and build an id-keyed map. Cheaper than firing
  // one request per id and the catalogue is small enough to not bloat memory.
  useEffect(() => {
    let alive = true;
    Promise.all(ALL_CATEGORIES.map(c => getProducts(c.slug)))
      .then(lists => {
        if (!alive) return;
        const map = new Map<number, Product>();
        lists.flat().forEach(p => map.set(p.id, p));
        setProductsById(map);
      })
      .catch(() => { /* offline / blocked — collage will fall back to category photos */ })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const total = rooms.length;

  const enrichedRooms = useMemo(() => rooms.map(r => {
    const items = r.productIds
      .slice(0, 4)
      .map(id => productsById.get(id))
      .filter((p): p is Product => !!p);
    return { ...r, items };
  }), [rooms, productsById]);

  return (
    <div className="page rooms-page">
      <MetaTags
        title="Мои комнаты — ARdesign"
        description="Доска вдохновения — сохранённые комнаты из примерок мебели и дверей в AR"
        url="https://ardesign.by/rooms"
      />

      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад" viewTransition>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Мои комнаты {total > 0 && `(${total})`}</h1>
        <div style={{ width: 60 }} />
      </header>

      <main className="page-body rooms-body">
        {loading && rooms.length === 0 ? (
          <div className="rooms-skel-grid">
            {[0, 1, 2, 3].map(i => <div key={i} className="rooms-card rooms-card--skel" />)}
          </div>
        ) : total === 0 ? (
          <EmptyState
            icon={
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />
                <path d="M9 14h6" opacity=".5" />
              </svg>
            }
            title="Комнат пока нет"
            sub="Примерь товар у себя дома и сохрани его в комнату — собирай свой интерьер"
            ctaHref="/doors/entrance"
            ctaLabel="Открыть каталог"
          />
        ) : (
          <div className="rooms-grid">
            {enrichedRooms.map((r, i) => {
              const empty = r.items.length === 0;
              return (
                <Link key={r.id} to={`/rooms/${r.id}`} className="rooms-card" style={{ ['--idx' as never]: i }} viewTransition>
                  <div className={`rooms-collage rooms-collage--${Math.min(r.items.length, 4) || 1}`}>
                    {empty ? (
                      <div className="rooms-collage-empty" aria-hidden>
                        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                          <polyline points="9 22 9 12 15 12 15 22" />
                        </svg>
                      </div>
                    ) : (
                      r.items.map(p => (
                        <img
                          key={p.id}
                          src={p.thumbnail_url || artForCategory(p.category).thumb}
                          alt={p.name}
                          loading="lazy"
                          onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                        />
                      ))
                    )}
                  </div>
                  <div className="rooms-meta">
                    <span className="rooms-name">{r.name}</span>
                    <span className="rooms-count">
                      {r.productIds.length === 0
                        ? "Пусто"
                        : `${r.productIds.length} ${pluralItems(r.productIds.length)}`}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

function pluralItems(n: number): string {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "товар";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "товара";
  return "товаров";
}
