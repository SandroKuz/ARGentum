import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ModelViewerElement } from "@google/model-viewer";
import { CategoryCarousel } from "../components/CategoryCarousel";
import { artForCategory } from "../lib/category-art";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { getTrendingProducts } from "../lib/api";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";
import { VideoTestimonials } from "../components/VideoTestimonials";
import { SocialProofWall } from "../components/SocialProofWall";
import { BusinessLeadForm } from "../components/BusinessLeadForm";
import { DimensionOverlay } from "../components/DimensionOverlay";
import type { Product } from "../types";

/* ────────────────────────────────────────────────────────────────────────
   Crafted line/duotone icon set — replaces every emoji on the landing.
   Stroke icons inherit `currentColor`; sized via the `s` prop.
──────────────────────────────────────────────────────────────────────── */
type IconProps = { s?: number };
const stroke = (s = 24) => ({
  width: s, height: s, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.6,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
});

const IconPalette = ({ s }: IconProps) => (
  <svg {...stroke(s)}>
    <path d="M12 2a10 10 0 1 0 0 20 2.5 2.5 0 0 0 2-4 2.5 2.5 0 0 1 2-4h2a4 4 0 0 0 4-4 10 10 0 0 0-10-8Z" />
    <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="16.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);
const IconRuler = ({ s }: IconProps) => (
  <svg {...stroke(s)}>
    <path d="M3 8.5 8.5 3 21 15.5 15.5 21Z" />
    <path d="M7 9.5 8.5 11M10 6.5 12 8.5M13 9.5 14.5 11M9.5 13 11 14.5" />
  </svg>
);
const IconCamera = ({ s }: IconProps) => (
  <svg {...stroke(s)}>
    <path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
    <circle cx="12" cy="13" r="3.2" />
  </svg>
);
const IconCube = ({ s }: IconProps) => (
  <svg {...stroke(s)}>
    <path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" />
    <path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" />
  </svg>
);
const IconCheck = ({ s }: IconProps) => (
  <svg {...stroke(s)}><path d="m4 12.5 5 5L20 6.5" /></svg>
);

// Предметы на «поворотном столе» героя. Только модели с реальным масштабом
// (проверено по bbox GLB): размерные линии показывают настоящие мм.
// Модели с неверной ориентацией (дверь боком) сюда не брать — линии врут.
// spin=false: дверь читается только почти анфас — при вращении её ловит
// ребром и линия ширины схлопывается. Она стоит в ¾, крутится пальцем.
const HERO_MODELS = [
  { src: "/models/sofa.glb",                  label: "Диван",  spin: true,  orbit: "-28deg 74deg 104%" },
  { src: "/models/russian_entrance_door.glb", label: "Дверь",  spin: false, orbit: "-22deg 84deg 104%" },
  { src: "/models/chair.glb",                 label: "Кресло", spin: true,  orbit: "-28deg 74deg 108%" },
];

// Live activity notification — real data from /api/ar/recent
interface ArRecentItem { product_name: string; category: string; minutes_ago: number; }

function LiveNotification() {
  const [visible, setVisible] = useState(false);
  const [item, setItem] = useState<ArRecentItem | null>(null);
  const feedRef = useRef<ArRecentItem[]>([]);
  const idxRef  = useRef(0);
  const { t } = useLocale();

  useEffect(() => {
    fetch("/api/ar/recent")
      .then(r => r.ok ? r.json() : [])
      .then((data: ArRecentItem[]) => { if (data.length) feedRef.current = data; })
      .catch(() => {/* silent */});

    const show = () => {
      const feed = feedRef.current;
      if (!feed.length) return;
      const entry = feed[idxRef.current % feed.length];
      idxRef.current++;
      setItem(entry);
      setVisible(true);
      setTimeout(() => setVisible(false), 4000);
    };

    const t1 = setTimeout(show, 5000);
    const interval = setInterval(show, 12000 + Math.random() * 6000);
    return () => { clearTimeout(t1); clearInterval(interval); };
  }, []);

  if (!visible || !item) return null;
  return (
    <div className="live-notification">
      <div className="live-notif-dot" />
      <div className="live-notif-body">
        <p className="live-notif-text">{t("home.live_just_viewed")}</p>
        <p className="live-notif-door">{item.product_name} — {item.minutes_ago} {t("home.live_min_ago")}</p>
      </div>
    </div>
  );
}

/* ── Hero stage — «поворотный стол»: реальный предмет крутится в студийном
   свете, вокруг него живые размерные линии в мм (из bbox модели). Сегментный
   переключатель: Дверь · Диван · Кресло. Авто-смена каждые 7 с, пока человек
   сам не тронул сцену. model-viewer грузится в idle после первого кадра. ── */
function HeroStage() {
  const [mvLoaded, setMvLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const [idx, setIdx] = useState(0);
  const [touched, setTouched] = useState(false);
  const mvRef = useRef<ModelViewerElement | null>(null);

  useEffect(() => {
    let alive = true;
    const start = () => { import("@google/model-viewer").then(() => { if (alive) setMvLoaded(true); }).catch(() => {}); };
    const useIdle = "requestIdleCallback" in window;
    const id = useIdle ? window.requestIdleCallback(start) : window.setTimeout(start, 200);
    return () => {
      alive = false;
      if (useIdle) window.cancelIdleCallback(id); else clearTimeout(id);
    };
  }, []);

  // React onLoad ненадёжен на custom elements — слушаем настоящее событие.
  useEffect(() => {
    if (!mvLoaded) return;
    const el = mvRef.current;
    if (!el) return;
    const onLoad = () => setReady(true);
    if (el.loaded) setReady(true);
    el.addEventListener("load", onLoad);
    return () => el.removeEventListener("load", onLoad);
  }, [mvLoaded]);

  // Авто-смена отсчитывается ТОЛЬКО от момента, когда модель показана.
  // Раньше фиксированный интервал менял предмет до окончания загрузки — на
  // медленном мобильном интернете человек не видел ни одной модели.
  useEffect(() => {
    if (!ready || touched) return;
    const id = window.setTimeout(() => select((idx + 1) % HERO_MODELS.length), 6500);
    return () => clearTimeout(id);
  }, [ready, touched, idx]);

  function select(i: number) {
    if (i === idx) return;
    setReady(false);
    setIdx(i);
  }

  const current = HERO_MODELS[idx];
  return (
    <div className="sr-stage-wrap">
      <div className={`sr-stage ${ready ? "is-ready" : ""}`} onPointerDown={() => setTouched(true)}>
        <div className="sr-stage-poster" aria-hidden><IconCube s={72} /></div>
        {mvLoaded && (
          <model-viewer
            ref={mvRef}
            src={current.src}
            camera-controls=""
            auto-rotate={current.spin ? "" : undefined}
            auto-rotate-delay="1200"
            rotation-per-second="14deg"
            interaction-prompt="none"
            disable-zoom=""
            disable-tap=""
            shadow-intensity="1.2"
            shadow-softness="0.9"
            environment-image="neutral"
            exposure="1.05"
            tone-mapping="aces"
            loading="eager"
            camera-orbit={current.orbit}
            field-of-view="26deg"
            aria-label={`3D-модель: ${current.label}. Покрутите пальцем.`}
          >
            <DimensionOverlay mv={mvRef} ready={ready} />
          </model-viewer>
        )}
      </div>
      <div className="sr-seg" role="group" aria-label="Какой предмет показать">
        {HERO_MODELS.map((m, i) => (
          <button
            key={m.src}
            type="button"
            className="sr-seg-btn"
            aria-pressed={i === idx}
            onClick={() => { setTouched(true); select(i); }}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="sr-stage-caption">Покрутите пальцем. <b>Размеры — настоящие</b>, прямо из 3D-модели.</p>
    </div>
  );
}

/* ── TyoPreview — «вставь фото, и оно крутится в 3D». model-viewer монтируется
   лениво ТОЛЬКО когда секция в зоне видимости (IntersectionObserver), чтобы
   не конкурировать со стартовым hero за GPU/первый кадр. Показывает реальный
   GLB с auto-rotate — буквально «как сверху крутится диван/дверь/стул». ──── */
function TyoPreview() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [mvLoaded, setMvLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const mvRef = useRef<ModelViewerElement | null>(null);

  // Mount model-viewer only once the card scrolls near the viewport.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    let alive = true;
    import("@google/model-viewer").then(() => { if (alive) setMvLoaded(true); }).catch(() => {});
    return () => { alive = false; };
  }, [inView]);

  useEffect(() => {
    if (!mvLoaded) return;
    const el = mvRef.current;
    if (!el) return;
    const onLoad = () => setReady(true);
    if (el.loaded) setReady(true);
    el.addEventListener("load", onLoad);
    return () => el.removeEventListener("load", onLoad);
  }, [mvLoaded]);

  return (
    <div className={`sr-tyo-stage ${ready ? "is-ready" : ""}`} ref={wrapRef} aria-hidden>
      {/* Чип «фото → 3D»: читается как «было фото — стала модель». */}
      <span className="sr-tyo-chip"><IconCamera s={16} /> Фото → 3D за ~1 минуту</span>
      {!ready && <div className="sr-stage-poster"><IconCube s={64} /></div>}
      {mvLoaded && (
        <model-viewer
          ref={mvRef}
          src="/models/chair.glb"
          auto-rotate=""
          auto-rotate-delay="0"
          rotation-per-second="26deg"
          interaction-prompt="none"
          disable-zoom=""
          disable-tap=""
          shadow-intensity="1.2"
          environment-image="neutral"
          exposure="1.05"
          tone-mapping="aces"
          loading="eager"
          camera-orbit="25deg 78deg 110%"
          field-of-view="28deg"
        />
      )}
    </div>
  );
}

// ── Trending this week — grid с фото-карточками ───────────────────────────
// Founder field-test: список ссылок в строку никто не замечает. Превратили в
// полноценную сетку (1→2→3 cols), фото-плитка во весь borderbox + overlay-name.
function TrendingRow() {
  const { t } = useLocale();
  const [items, setItems] = useState<Product[]>([]);
  useEffect(() => {
    getTrendingProducts(6).then(setItems).catch(() => {});
  }, []);
  if (!items.length) return null;
  return (
    <section className="sr-rail-sec" aria-labelledby="sr-trending-title">
      <div className="sr-rail-head sr-reveal">
        <h2 id="sr-trending-title" className="sr-h2">{t("home.trending_title")}</h2>
        <p>{t("home.trending_sub")}</p>
      </div>
      <div className="sr-rail">
        {items.map(p => (
          <Link key={p.id} to={`/model/${p.id}`} className="sr-card">
            <div className="sr-card-media">
              {/* Нет своего фото (продавец залил только GLB) → обложка категории. */}
              <img
                src={p.thumbnail_url || artForCategory(p.category).thumb}
                alt={p.name}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  const el = e.currentTarget;
                  if (!el.src.endsWith(".svg")) el.src = artForCategory(p.category).thumb.replace(/\.jpg$/, ".svg");
                }}
              />
              <span className="sr-card-badge">AR</span>
            </div>
            <p className="sr-card-name">{p.name}</p>
            <span className="sr-card-cta">Примерить у себя ›</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function HomePage() {
  const { user, logout } = useSession();
  const { t } = useLocale();

  // Надёжный скролл к секции (#catalog / #business). Снимаем фокус, чтобы на
  // мобайле не требовался второй тап, и скроллим к точному элементу.
  const scrollToSection = (id: string) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    else if (id === "catalog") window.location.href = "/entrance";
  };

  const navigate = useNavigate();

  return (
    <div className="home-v3 sr">
      <MetaTags
        title="ARdesign — примерь интерьер в AR до покупки"
        description="Примерьте мебель, двери, освещение и любой предмет интерьера или экстерьера в своём пространстве через камеру телефона — без приложений, прямо в браузере."
        url="https://ardesign.by/"
        image="https://ardesign.by/og/home.jpg"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "ARdesign.by",
            url: "https://ardesign.by",
            logo: "https://ardesign.by/logo.png",
            description: "WebAR примерка любого предмета интерьера и экстерьера — без приложений, прямо в браузере.",
            areaServed: { "@type": "Country", name: "Беларусь" },
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "ARdesign.by",
            url: "https://ardesign.by",
            inLanguage: "ru-BY",
            potentialAction: {
              "@type": "SearchAction",
              target: "https://ardesign.by/doors/entrance?q={search_term_string}",
              "query-input": "required name=search_term_string",
            },
          },
        ]}
      />

      {/* ═══════════════ HERO — «Шоурум» ═══════════════
          Apple-принцип: продукт — герой. Одна мысль, одна кнопка, предмет на
          поворотном столе с живыми размерами. Без звёзд/частиц/сеток. */}
      <section className="sr-hero">
        <nav className="sr-nav">
          <Link to="/" className="sr-nav-logo" aria-label="ARdesign — на главную"><Logo size={30} withText layout="horizontal" animate /></Link>

          {/* Desktop-only меню (≥960px). Mobile — app-like: аватар + bottom-nav.
              JS-скролл вместо #hash: нативный hash-jump прятал секцию под шапкой. */}
          <div className="sr-nav-menu" role="navigation" aria-label="Основная навигация">
            <button type="button" className="sr-nav-menu-link" onClick={() => scrollToSection("catalog")}>Каталог</button>
            <button type="button" className="sr-nav-menu-link" onClick={() => scrollToSection("business")}>Для бизнеса</button>
            <Link to="/legal/contacts" className="sr-nav-menu-link">Контакты</Link>
          </div>

          <div className="sr-nav-actions">
            {user ? (
              <>
                {(user.role === "seller" || user.role === "admin")
                  ? <Link to="/dashboard" className="sr-nav-link">{t("nav.dashboard")}</Link>
                  : <Link to="/settings" className="sr-nav-link">Профиль</Link>}
                <button className="sr-nav-link" onClick={logout}>{t("nav.logout")}</button>
              </>
            ) : (
              // Покупатель не видит регистрацию (master-prompt: только по инвайту
              // для продавцов). Вход — тихий круглый чип.
              <Link to="/login" className="sr-nav-avatar" aria-label={t("nav.login")}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                </svg>
              </Link>
            )}
          </div>
        </nav>

        <LiveNotification />

        <div className="sr-hero-copy">
          <h1 className="sr-display">
            {/* Каждая строка nowrap: «Сначала примерь.» всегда одной строкой (фидбек). */}
            <span className="sr-line">Сначала&nbsp;примерь.</span>
            <span className="sr-line sr-line--accent">Потом&nbsp;купи.</span>
          </h1>
          <p className="sr-lede">
            Посмотрите, как двери, мебель и свет встанут именно у&nbsp;вас дома —
            в&nbsp;настоящем размере, ещё до оплаты.
          </p>
          <div className="sr-hero-ctas">
            {/* ONE primary CTA (master-prompt 2). ▶ — «запуск», не «отправка». */}
              <button
                type="button"
                className="sr-btn sr-btn--primary"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  (document.activeElement as HTMLElement | null)?.blur?.();
                  // Скроллим ВНУТРИ .home-v3 (page = internal scroll container).
                  // scrollIntoView в iOS Safari иногда подвисает на внутренних
                  // скроллерах → считаем offset руками и пишем в scrollTop.
                  // Ретраи через rAF — пока секция не смонтируется (Suspense).
                  let tries = 0;
                  const tryScroll = () => {
                    const el = document.getElementById("catalog");
                    const sc = document.querySelector<HTMLElement>(".home-v3");
                    if (el && sc) {
                      const top = el.getBoundingClientRect().top + sc.scrollTop - sc.getBoundingClientRect().top;
                      sc.scrollTo({ top: Math.max(0, top - 8), behavior: "smooth" });
                      return;
                    }
                    if (tries++ < 40) requestAnimationFrame(tryScroll);
                    else navigate("/catalog");
                  };
                  tryScroll();
                }}
              >
                <svg className="sr-btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                Попробовать сейчас
              </button>
          </div>
          <p className="sr-hero-hint">Бесплатно. Без приложений.</p>
        </div>

        <HeroStage />
      </section>

      {/* ═══════════════ ЗАЧЕМ — страховка от ошибки ═══════════════
          Продаём уверенность, а не технологию. Без выдуманных процентов (МАРТ/99-З). */}
      <section className="sr-proof" aria-labelledby="sr-proof-title">
        <h2 id="sr-proof-title" className="sr-h2 sr-reveal">
          Мебель и&nbsp;двери — это надолго. <span className="sr-quiet">Ошибиться с&nbsp;размером или&nbsp;цветом — обидно.</span>
        </h2>
        <div className="sr-tiles">
          <article className="sr-tile sr-reveal">
            <span className="sr-tile-icon"><IconRuler s={22} /></span>
            <h3 className="sr-tile-q">Влезет по размеру?</h3>
            <p className="sr-tile-a">Предмет встаёт у вас в комнате в натуральную величину — по размерам из карточки товара.</p>
          </article>
          <article className="sr-tile sr-reveal">
            <span className="sr-tile-icon"><IconPalette s={22} /></span>
            <h3 className="sr-tile-q">Подойдёт цвет?</h3>
            <p className="sr-tile-a">Смотрите на своём фоне и при своём свете, а не на студийном фото.</p>
          </article>
          <article className="sr-tile sr-reveal">
            <span className="sr-tile-icon"><IconCheck s={22} /></span>
            <h3 className="sr-tile-q">А вдруг пожалею?</h3>
            <p className="sr-tile-a">Решение принято до оплаты — без возвратов и лишних поездок.</p>
          </article>
        </div>
        <p className="sr-proof-foot sr-reveal">ARdesign убирает риск ошибки за 30 секунд — бесплатно и без приложений.</p>
      </section>

      {/* BENEFITS stat band removed (founder field-test): "бесполезно".
          VideoTestimonials рендерит пусто, пока нет роликов. */}
      <VideoTestimonials />

      <TrendingRow />

      {/* BEFORE / AFTER strip removed (founder field-test: "не смотрится"). */}

      {/* ═══════════════ КАТЕГОРИИ — тёмный «момент» ═══════════════
          Полноэкранная фото-карусель задумана тёмной: даём ей свою полосу. */}
      <div className="sr-dark">
        <section className="hx-cats hx-cats--carousel" id="catalog">
          <CategoryCarousel />
        </section>
      </div>

      {/* ═══════════════ СВОЁ ФОТО → 3D → AR ═══════════════ */}
      <section className="sr-tyo" style={{ paddingTop: "clamp(80px, 11vw, 140px)" }}>
        <div className="sr-tyo-card sr-reveal">
          <div className="sr-tyo-body">
            <p className="sr-tyo-eyebrow">Вашего предмета нет в каталоге?</p>
            <h2 className="sr-h2">Сфоткайте — и&nbsp;оно оживёт в&nbsp;3D.</h2>
            <p className="sr-lede">
              Наведите камеру на любую вещь — дверь, диван, лампу. Через минуту она
              закружится в 3D, и вы примерите её у себя дома.
            </p>
            <Link to="/try" className="sr-btn sr-btn--primary">
              <IconCamera s={18} />
              Навести камеру
            </Link>
          </div>
          <TyoPreview />
        </div>
      </section>

      {/* SOCIAL PROOF (только реальные фото) + B2B-лидген — тёмный «момент». */}
      <div className="sr-dark">
        <SocialProofWall />
        <BusinessLeadForm />
      </div>

      {/* ═══════════════ FOOTER ═══════════════ */}
      <footer className="sr-footer">
        <div className="sr-footer-in">
          <div className="sr-footer-top">
            <Logo size={24} withText layout="horizontal" />
            <p className="sr-footer-tagline">{t("footer.tagline")}</p>
          </div>
          <div className="sr-footer-cols">
            <div className="sr-footer-col">
              <h3>Покупателям</h3>
              <Link to="/catalog">Каталог</Link>
              <Link to="/try">Своё фото → 3D</Link>
              <Link to="/wishlist">Избранное</Link>
            </div>
            <div className="sr-footer-col">
              <h3>Магазинам</h3>
              <Link to="/business">Для магазинов</Link>
              <a href="mailto:admin@ardesign.by">admin@ardesign.by</a>
              <a href="https://t.me/ARdesign_by" target="_blank" rel="noopener noreferrer">Telegram</a>
              <Link to="/login">{t("footer.login")}</Link>
            </div>
            <div className="sr-footer-col">
              <h3>Документы</h3>
              <Link to="/legal/oferta">{t("footer.terms")}</Link>
              <Link to="/legal/privacy">{t("footer.privacy")}</Link>
              <Link to="/legal/cookies">Cookie</Link>
              <Link to="/legal/refund">Возврат средств</Link>
            </div>
          </div>
          {/* Реквизиты обязательны для сайта юрлица РБ. Фейк-телефона нет:
              он вреднее отсутствия — добавим реальный, когда появится. */}
          <address className="sr-footer-legal">ООО «АйСоур» · УНП 291943813 · г. Брест, Республика Беларусь</address>
          <p className="sr-footer-copy">&copy; 2026 ARdesign. {t("footer.rights")} {t("footer.payments")}</p>
        </div>
      </footer>
    </div>
  );
}
