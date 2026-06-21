/**
 * /r/:slug — публичный snapshot комнаты, расшаренный пользователем.
 *
 * Зайти может любой. Видит название, набор товаров, может тапнуть «Примерить»
 * → попадает в обычный /model/:id и сам собирает свою комнату с теми же
 * товарами. Viral loop: одна расшаренная комната = 5-10 потенциальных
 * пользователей, прошедших AR-онбординг без рекламы.
 */
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getSharedRoom, getProduct, type RoomSharePublic } from "../lib/api";
import { MetaTags } from "../components/MetaTags";
import { artForCategory } from "../lib/category-art";
import type { Product } from "../types";

export function SharedRoomPage() {
  const { slug } = useParams<{ slug: string }>();
  const [room, setRoom] = useState<RoomSharePublic | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    (async () => {
      try {
        const r = await getSharedRoom(slug);
        if (!alive) return;
        setRoom(r);
        // Загружаем карточки товаров (параллельно). getProduct возвращает
        // { product, discount } — извлекаем product, скипаем null'ы.
        const items = await Promise.all(
          r.productIds.map(id => getProduct(id).then(x => x.product).catch(() => null)),
        );
        if (alive) setProducts(items.filter((p): p is Product => !!p));
      } catch {
        if (alive) setError("Комната не найдена или ссылка устарела.");
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [slug]);

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";

  return (
    <div className="page sroom-page">
      <MetaTags
        title={room ? `${room.name} — комната на ARdesign` : "Комната — ARdesign"}
        description={room ? `Готовая подборка интерьера: ${room.productIds.length} товаров. Примерь у себя дома в AR.` : ""}
        url={shareUrl}
      />

      <header className="page-header sroom-header">
        <Link to="/" className="back-btn" aria-label="На главную">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{room?.name ?? "Комната"}</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body sroom-body">
        {loading && <div className="sroom-skel">Загрузка…</div>}
        {error && (
          <div className="sroom-empty">
            <p className="sroom-empty-title">{error}</p>
            <Link to="/catalog" className="sroom-cta">Открыть каталог</Link>
          </div>
        )}
        {room && !loading && (
          <>
            <p className="sroom-lede">
              Подборка из <strong>{room.productIds.length}</strong> {pluralItems(room.productIds.length)}.
              Тапни «Примерить» — увидишь как товар встанет у тебя дома.
            </p>
            <div className="sroom-grid">
              {products.map(p => (
                <Link key={p.id} to={`/model/${p.id}`} className="sroom-card">
                  <span className="sroom-card-thumb">
                    <img
                      src={p.thumbnail_url || artForCategory(p.category).thumb}
                      alt={p.name}
                      loading="lazy"
                      onError={(e) => { const el = e.currentTarget; if (el.src.endsWith(".jpg")) el.src = el.src.replace(/\.jpg$/, ".svg"); }}
                    />
                  </span>
                  <span className="sroom-card-name">{p.name}</span>
                  <span className="sroom-card-cta">
                    Примерить
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M13 5l7 7-7 7" />
                    </svg>
                  </span>
                </Link>
              ))}
            </div>
            <div className="sroom-footer">
              <p className="sroom-footer-line">Нравится? Собери свою комнату из примерок.</p>
              <Link to="/catalog" className="sroom-cta">Открыть каталог</Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function pluralItems(n: number): string {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "товара";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "товаров";
  return "товаров";
}
