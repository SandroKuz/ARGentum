import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { getProducts, getManufacturers } from "../lib/api";
import type { Manufacturer } from "../types";
import { useWishlist } from "../hooks/useWishlist";
import { useLiveCatalog } from "../hooks/useLiveCatalog";
import { useLocale } from "../hooks/useLocale";
import { WishlistBtn } from "../components/WishlistBtn";
import { LazyImg } from "../components/LazyImg";
import { MetaTags } from "../components/MetaTags";
import { metrica } from "../lib/metrica";
import { CITY_BY_SLUG } from "../lib/cities";
import { VALID_CATEGORIES, CATEGORY_LABELS as CATEGORY_LABELS_GLOBAL, ALL_CATEGORIES } from "../lib/categories";
import { artForCategory, readTriedCategories, TOTAL_CATEGORIES } from "../lib/category-art";
import type { Product } from "../types";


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

export function CatalogPage() {
  const { category, city: citySlug, manufacturer: manufacturerSlug } = useParams<{ category: string; city?: string; manufacturer?: string }>();
  const city = citySlug ? CITY_BY_SLUG[citySlug] : undefined;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useLocale();
  const CATEGORY_LABELS = CATEGORY_LABELS_GLOBAL;

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // Производители для текущей категории
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);

  useEffect(() => {
    if (category && !VALID_CATEGORIES.has(category)) navigate("/", { replace: true });
  }, [category, navigate]);

  useEffect(() => {
    if (category && VALID_CATEGORIES.has(category)) metrica.catalogView();
  }, [category]);

  const reloadProducts = useCallback(async () => {
    if (!category) return;
    try { setProducts(await getProducts(category, manufacturerSlug)); }
    catch { setProducts([]); }
    finally { setLoading(false); }
  }, [category, manufacturerSlug]);

  useEffect(() => {
    if (!category) return;
    setLoading(true);
    void reloadProducts();
  }, [category, manufacturerSlug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Загружаем производителей при смене категории
  useEffect(() => {
    if (!category) return;
    getManufacturers(category)
      .then(list => setManufacturers(list))
      .catch(() => setManufacturers([]));
  }, [category]);

  useLiveCatalog((event) => {
    if (event.type === "catalog_update" || event.type === "product_optimized") reloadProducts();
  });

  const { ids: wishlistIds } = useWishlist();
  const baseTitle = CATEGORY_LABELS[category || ""] || t("catalog.title");
  const title = city ? `${baseTitle} ${city.prepositional}` : baseTitle;
  const art = artForCategory(category);

  // BreadcrumbList — Главная → Каталог категории → (опц.) город.
  // Google Rich Results использует это для site-link иерархии в SERP.
  // Канонический URL базовой категории = /doors/:category; city-вариант =
  // дочерний уровень, чтобы Google не считал их дублями.
  const breadcrumbLd = useMemo(() => {
    if (!category) return null;
    const items: Array<Record<string, unknown>> = [
      { "@type": "ListItem", position: 1, name: "Главная", item: "https://ardesign.by/" },
      { "@type": "ListItem", position: 2, name: baseTitle, item: `https://ardesign.by/doors/${category}` },
    ];
    if (city) {
      items.push({ "@type": "ListItem", position: 3, name: city.ru, item: `https://ardesign.by/c/${city.slug}/doors/${category}` });
    }
    return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items };
  }, [category, city, baseTitle]);

  const itemListLd = useMemo(() => city && category ? {
    "@context": "https://schema.org", "@type": "ItemList", name: title,
    description: `Каталог: ${baseTitle.toLowerCase()} ${city.prepositional}, доставка по ${city.region}.`,
    areaServed: { "@type": "City", name: city.ru, containedInPlace: { "@type": "AdministrativeArea", name: city.region }, addressCountry: "BY" },
    numberOfItems: products.length,
  } : null, [city, category, title, baseTitle, products.length]);

  const combinedLd = useMemo(() => {
    const list: Array<Record<string, unknown>> = [];
    if (breadcrumbLd) list.push(breadcrumbLd);
    if (itemListLd) list.push(itemListLd);
    return list.length ? list : undefined;
  }, [breadcrumbLd, itemListLd]);

  // Read the tried-categories streak from localStorage. Re-read when the tab
  // regains focus so a placement on /model/:id is reflected the moment the
  // buyer returns here.
  const [tried, setTried] = useState<Set<string>>(() => readTriedCategories());
  useEffect(() => {
    const onFocus = () => setTried(readTriedCategories());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  const triedCount = tried.size;
  const triedThis = category ? tried.has(category) : false;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter(p => p.name.toLowerCase().includes(q)) : products;
  }, [search, products]);

  // ── Авто-перелистывание рейла товаров (только горизонтальный режим ≤559px) ──
  const railRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);

  const advanceRail = useCallback((dir: 1 | -1 = 1) => {
    const el = railRef.current;
    if (!el) return;
    // Шаг = ширина первой карточки + gap.
    const first = el.querySelector<HTMLElement>(".cx-card");
    const step = first ? first.offsetWidth + 14 : el.clientWidth * 0.86;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
    if (dir === 1 && atEnd) el.scrollTo({ left: 0, behavior: "smooth" });
    else el.scrollBy({ left: step * dir, behavior: "smooth" });
  }, []);

  // Авто-смена каждые 3.5с. Пауза, когда пользователь сам трогает рейл.
  useEffect(() => {
    const el = railRef.current;
    if (!el || filtered.length < 2) return;
    const isRail = window.matchMedia("(max-width: 559px)").matches;
    if (!isRail) return;
    const pause = () => { pausedRef.current = true; };
    const resumeSoon = () => { window.setTimeout(() => { pausedRef.current = false; }, 6000); };
    el.addEventListener("pointerdown", pause);
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("touchend", resumeSoon, { passive: true });
    const timer = window.setInterval(() => { if (!pausedRef.current) advanceRail(1); }, 3500);
    return () => {
      window.clearInterval(timer);
      el.removeEventListener("pointerdown", pause);
      el.removeEventListener("touchstart", pause);
      el.removeEventListener("touchend", resumeSoon);
    };
  }, [filtered.length, advanceRail]);

  return (
    <div className="catalog-v3">
      <MetaTags
        title={`${title} — примерь в AR | ARdesign`}
        description={city
          ? `${title} с доставкой по ${city.region}. Примерьте у себя дома до покупки — без приложений, прямо в браузере.`
          : `${title} — примерьте у себя дома до покупки. WebAR-каталог, без приложений.`}
        image="https://ardesign.by/og-image.svg"
        url={city ? `https://ardesign.by/c/${city.slug}/doors/${category}` : `https://ardesign.by/doors/${category}`}
        jsonLd={combinedLd}
      />

      {/* Sticky glass header */}
      <header className="cx-header">
        <Link to="/" className="cx-icon-btn" aria-label={t("catalog.back")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <div className="cx-title-wrap">
          {city && category && (
            <nav className="cx-breadcrumbs" aria-label="Хлебные крошки">
              <Link to="/" className="cx-breadcrumb-link">Главная</Link>
              <span className="cx-breadcrumb-sep" aria-hidden>›</span>
              <Link to={`/doors/${category}`} className="cx-breadcrumb-link">{baseTitle}</Link>
              <span className="cx-breadcrumb-sep" aria-hidden>›</span>
              <span className="cx-breadcrumb-current" aria-current="page">{city.ru}</span>
            </nav>
          )}
          <h1 className="cx-title">{title}</h1>
        </div>
        <Link to="/wishlist" className="cx-icon-btn" aria-label={t("catalog.wishlist")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
          {wishlistIds.length > 0 && <span className="cx-wishlist-badge">{wishlistIds.length}</span>}
        </Link>
      </header>

      {/* Category chips — горизонтальный скролл-переключатель.
          Закрывает «как выбрать межкомнатные двери» — раньше переключить
          категорию можно было только с главной. Активная категория coral. */}
      <nav className="cx-cats" aria-label="Категории">
        {ALL_CATEGORIES.map(c => (
          <Link
            key={c.slug}
            to={`/doors/${c.slug}`}
            className={`cx-cat ${c.slug === category ? "cx-cat--active" : ""}`}
          >
            {c.ru}
          </Link>
        ))}
      </nav>

      {/* Производители — показываем ВСЕГДА (фидбек: «Бренд виден только в
          дверях, в остальных пропадает»). Если у категории брендов ещё нет —
          оставляем только пункт «Все», чтобы пользователь видел, что фильтр
          есть и категория просто пока без брендированных позиций. */}
      {category && (
        <>
          {/* Mobile — native <select>, премиум-обёртка */}
          <div className="cx-mfr-select-wrap">
            <label htmlFor="cx-mfr-select" className="cx-mfr-select-label">Бренд</label>
            <div className="cx-mfr-select-pill">
              <select
                id="cx-mfr-select"
                className="cx-mfr-select"
                value={manufacturerSlug ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  navigate(v ? `/doors/${category ?? ""}/${v}` : `/doors/${category ?? ""}`);
                }}
              >
                <option value="">Все бренды</option>
                {manufacturers.map(m => (
                  <option key={m.id} value={m.slug}>{m.name}</option>
                ))}
              </select>
              <svg className="cx-mfr-select-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Desktop / tablet — чип-рейл */}
          <nav className="cx-cats cx-mfr-rail" aria-label="Производители">
            <span className="cx-mfr-label" aria-hidden>Бренд</span>
            <Link
              to={`/doors/${category ?? ""}`}
              className={`cx-cat cx-mfr-chip ${!manufacturerSlug ? "cx-cat--active" : ""}`}
            >
              Все
            </Link>
            {manufacturers.map(m => (
              <Link
                key={m.id}
                to={`/doors/${category ?? ""}/${m.slug}`}
                className={`cx-cat cx-mfr-chip ${m.slug === manufacturerSlug ? "cx-cat--active" : ""}`}
              >
                {m.name}
              </Link>
            ))}
          </nav>
        </>
      )}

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

      {/* Streak chip — only after the buyer has tried at least one category.
          Returns visitors see the quest state immediately on the catalog. */}
      {triedCount > 0 && (
        <div className="cx-streak" role="status" aria-live="polite">
          {triedThis ? (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              <span>Эту категорию уже примерил — пробуй другую</span>
            </>
          ) : (
            <>
              <span className="cx-streak-count">{triedCount}/{TOTAL_CATEGORIES}</span>
              <span>Примерено категорий — давай ещё одну</span>
            </>
          )}
        </div>
      )}

      {/* Товары — горизонтальный свайп-рейл на мобайле (≤559px),
          обычная сетка на планшете и десктопе. */}
      <main className="cx-body">
        {loading ? (
          /* Скелетон: используем cx-rail на мобайле через класс cx-products-wrap */
          <div className="cx-products-wrap">
            {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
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
          /* cx-products-wrap: горизонтальный рейл на мобайле (авто-листание +
             стрелка справа), grid на ≥560px. */
          <div className="cx-rail-wrap">
          <div className="cx-products-wrap" ref={railRef}>
            {filtered.map((p) => (
              <article key={p.id} className="cx-card">
                <Link to={`/model/${p.id}`} className="cx-card-media">
                  <LazyImg
                    src={p.thumbnail_url || art.thumb}
                    alt={p.name}
                    className="cx-card-img"
                    aspect="4 / 5"
                  />
                  {/* Bottom gradient overlay with name — Pinterest pattern.
                      Reads as editorial moodboard, not a checkout grid. */}
                  <span className="cx-card-veil" aria-hidden />
                  <span className="cx-card-name-overlay">{p.name}</span>
                </Link>

                <WishlistBtn productId={p.id} className="cx-wishlist" />

                <Link to={`/model/${p.id}`} className="cx-card-cta-floating" aria-label={`Открыть «${p.name}»`}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </Link>
              </article>
            ))}
          </div>
          {/* Стрелка справа — ручное перелистывание (рейл также листается сам
              каждые 3.5с). Видна только в горизонтальном режиме (≤559px). */}
          {filtered.length > 1 && (
            <button
              type="button"
              className="cx-rail-arrow"
              onClick={() => { pausedRef.current = true; advanceRail(1); }}
              aria-label="Следующая модель"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          )}
          </div>
        )}
      </main>

    </div>
  );
}
