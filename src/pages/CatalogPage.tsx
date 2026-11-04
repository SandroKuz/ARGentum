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
import { VALID_CATEGORIES, CATEGORY_LABELS as CATEGORY_LABELS_GLOBAL } from "../lib/categories";
import { artForCategory, readTriedCategories, TOTAL_CATEGORIES } from "../lib/category-art";
import type { Product } from "../types";


function SkeletonCard() {
  return (
    <div className="sr-pcard sr-pcard--skeleton" aria-hidden>
      <div className="sr-pcard-media sr-skel" />
      <div className="sr-skel sr-skel-line" style={{ width: "70%" }} />
      <div className="sr-skel sr-skel-line" style={{ width: "40%" }} />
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
      { "@type": "ListItem", position: 2, name: baseTitle, item: `https://ardesign.by/${category}` },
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

  // Поиск-инпут убран из каталога — список = все товары категории/бренда.
  const filtered = products;

  // ── Авто-перелистывание рейла товаров (только горизонтальный режим ≤559px) ──
  const railRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);

  const advanceRail = useCallback((dir: 1 | -1 = 1) => {
    const el = railRef.current;
    if (!el) return;
    // Шаг = ширина первой карточки + gap.
    const first = el.querySelector<HTMLElement>(".sr-pcard");
    const step = first ? first.offsetWidth + 16 : el.clientWidth * 0.86;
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

  const countLabel = loading ? "" : `${filtered.length} ${plural(filtered.length, ["модель", "модели", "моделей"])}`;

  return (
    <div className="catalog-v3 sr sr-cat">
      <MetaTags
        title={`${title} — примерь в AR | ARdesign`}
        description={city
          ? `${title} с доставкой по ${city.region}. Примерьте у себя дома до покупки — без приложений, прямо в браузере.`
          : `${title} — примерьте у себя дома до покупки. WebAR-каталог, без приложений.`}
        image="https://ardesign.by/og-image.svg"
        url={city ? `https://ardesign.by/c/${city.slug}/doors/${category}` : `https://ardesign.by/${category}`}
        jsonLd={combinedLd}
      />

      {/* Липкая стеклянная панель: назад · название · избранное */}
      <header className="sr-bar">
        <Link to="/catalog" className="sr-bar-btn" aria-label={t("catalog.back")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <span className="sr-bar-title" aria-hidden>{title}</span>
        <Link to="/wishlist" className="sr-bar-btn" aria-label={t("catalog.wishlist")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
          {wishlistIds.length > 0 && <span className="sr-bar-badge">{wishlistIds.length}</span>}
        </Link>
      </header>

      <div className="sr-cat-in">
        <div className="sr-cat-intro">
          {city && category && (
            <nav className="sr-crumbs" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden>›</span>
              <Link to={`/${category}`}>{baseTitle}</Link><span aria-hidden>›</span>
              <span aria-current="page">{city.ru}</span>
            </nav>
          )}
          <h1 className="sr-h1">{title}</h1>
          <p className="sr-cat-sub">
            {countLabel && <><b>{countLabel}</b> · </>}примерьте у себя в&nbsp;реальном размере
          </p>
        </div>

        {/* Бренд — виден ВСЕГДА (фидбек: «бренд пропадал вне дверей»).
            Телефон — нативный select, планшет/десктоп — сегмент-чипы. */}
        {category && (
          <>
            <div className="sr-brand-select">
              <label htmlFor="sr-mfr-select">Бренд</label>
              <select
                id="sr-mfr-select"
                value={manufacturerSlug ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  navigate(v ? `/${category ?? ""}/${v}` : `/${category ?? ""}`);
                }}
              >
                <option value="">Все бренды</option>
                {manufacturers.map(m => <option key={m.id} value={m.slug}>{m.name}</option>)}
              </select>
            </div>
            <nav className="sr-brands" aria-label="Производители">
              <Link to={`/${category ?? ""}`} className="sr-brand" aria-current={!manufacturerSlug ? "page" : undefined}>Все</Link>
              {manufacturers.map(m => (
                <Link key={m.id} to={`/${category ?? ""}/${m.slug}`} className="sr-brand" aria-current={m.slug === manufacturerSlug ? "page" : undefined}>
                  {m.name}
                </Link>
              ))}
            </nav>
          </>
        )}

      {triedCount > 0 && (
        <div className="sr-streak" role="status" aria-live="polite">
          {triedThis ? (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              <span>Эту категорию уже примерил — пробуй другую</span>
            </>
          ) : (
            <>
              <span className="sr-streak-count">{triedCount}/{TOTAL_CATEGORIES}</span>
              <span>Примерено категорий — давай ещё одну</span>
            </>
          )}
        </div>
      )}

        {/* Товары: телефон — свайп-рейл с авто-листанием (решение основателя),
            следующая карточка выглядывает; планшет/десктоп — сетка. */}
        <main className="sr-cat-body">
          {loading ? (
            <div className="sr-pgrid">
              {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="sr-empty">
              <p className="sr-empty-title">{t("catalog.no_models")}</p>
              <Link to="/catalog" className="sr-link">Другие категории ›</Link>
            </div>
          ) : (
            <div className="sr-rail-wrap">
              <div className="sr-pgrid" ref={railRef}>
                {filtered.map((p) => (
                  <article key={p.id} className="sr-pcard">
                    <Link to={`/model/${p.id}`} className="sr-pcard-link">
                      <span className="sr-pcard-media">
                        <LazyImg src={p.thumbnail_url || art.thumb} alt={p.name} className="sr-pcard-img" aspect="4 / 5" />
                        <span className="sr-card-badge">AR</span>
                      </span>
                      <span className="sr-pcard-name">{p.name}</span>
                      {p.width_mm > 0 && p.height_mm > 0 && (
                        <span className="sr-pcard-dims">{p.width_mm} × {p.height_mm}{p.depth_mm > 0 ? ` × ${p.depth_mm}` : ""} мм</span>
                      )}
                      <span className="sr-pcard-cta">Примерить у себя ›</span>
                    </Link>
                    <WishlistBtn productId={p.id} className="sr-pcard-heart" />
                  </article>
                ))}
              </div>
              {filtered.length > 1 && (
                <button
                  type="button"
                  className="sr-rail-next"
                  onClick={() => { pausedRef.current = true; advanceRail(1); }}
                  aria-label="Следующая модель"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                </button>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/** «1 модель / 2 модели / 5 моделей» */
function plural(n: number, [one, few, many]: [string, string, string]) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
