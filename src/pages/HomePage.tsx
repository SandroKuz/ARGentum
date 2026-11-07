import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ModelViewerElement } from "@google/model-viewer";
import { CategoryCarousel } from "../components/CategoryCarousel";
import { artForCategory } from "../lib/category-art";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { getTrendingProducts } from "../lib/api";
import { Logo } from "../components/Logo";
import { ParticleInfinity } from "../components/ParticleInfinity";
import { RoomHotspots } from "../components/RoomHotspots";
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


/* ── «Свет в темноте» — первый экран ──────────────────────────────────────
   Лента реакций: настоящие эмоции людей в момент «вау, это работает»
   (Pexels, коммерческое использование разрешено; сцены, НЕ отзывы и НЕ
   «наши клиенты» — лицензия Pexels + МАРТ). Рядом — крупный 3D-предмет на
   светящемся кольце AR с неоновыми размерами из bbox. Первый экран — живой
   знак: лента Мёбиуса из точек (ParticleInfinity). ── */
/* Ролик-петля: семья примеряет дверь у своего дома (кадры из нашего промо,
   Pexels + наши 3D-модели). Без звука, автозапуск как у Apple; при
   prefers-reduced-motion — постер и кнопка «Смотреть». */
function HeroFilm() {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [reduce] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const [playing, setPlaying] = useState(!reduce);
  return (
    <figure className="sr-film">
      <video
        ref={ref}
        className="sr-film-video"
        src="/video/hero-loop.mp4"
        poster="/video/hero-poster.jpg"
        muted
        loop
        playsInline
        autoPlay={!reduce}
        preload="metadata"
        aria-label="Семья примеряет входную дверь в проёме своего дома через телефон и радуется выбору"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      {playing ? (
        // Петля длиннее 5 с рядом с текстом → нужна пауза (WCAG 2.2.2).
        <button type="button" className="sr-film-pause" onClick={() => ref.current?.pause()} aria-label="Остановить ролик">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
        </button>
      ) : (
        <button type="button" className="sr-film-play" onClick={() => ref.current?.play()} aria-label="Смотреть ролик">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
        </button>
      )}
    </figure>
  );
}

function GlowStage() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [mvLoaded, setMvLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const mvRef = useRef<ModelViewerElement | null>(null);

  // Сцена — второй экран. Раньше model-viewer + диван грузились через 300 мс
  // после старта и занимали главный поток (WebGL, разбор GLB) во время первого
  // экрана. Теперь — как TyoPreview: монтируем, когда секция подъезжает к экрану.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } },
      { rootMargin: "400px 0px" },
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
    // Фокус внутри shadow DOM model-viewer не даёт хосту :focus-visible →
    // кольцо фокуса включаем сами, только когда пришли клавишей Tab.
    const kbdOn = (e: KeyboardEvent) => { if (e.key === "Tab") el.classList.add("is-kbd-focus"); };
    const kbdOff = () => el.classList.remove("is-kbd-focus");
    el.addEventListener("keyup", kbdOn);
    el.addEventListener("blur", kbdOff);
    el.addEventListener("pointerdown", kbdOff);
    return () => {
      el.removeEventListener("load", onLoad);
      el.removeEventListener("keyup", kbdOn);
      el.removeEventListener("blur", kbdOff);
      el.removeEventListener("pointerdown", kbdOff);
    };
  }, [mvLoaded]);

  return (
    <div className={`sr-glow ${ready ? "is-ready" : ""}`} ref={wrapRef}>
      <span className="sr-glow-floor" aria-hidden />
      <span className="sr-glow-ring" aria-hidden />
      {mvLoaded && (
        <model-viewer
          ref={mvRef}
          src="/models/sofa.glb"
          camera-controls=""
          auto-rotate=""
          auto-rotate-delay="2400"
          rotation-per-second="10deg"
          interaction-prompt="none"
          disable-zoom=""
          disable-tap=""
          disable-pan=""
          touch-action="pan-y"
          shadow-intensity="1.4"
          shadow-softness="0.7"
          environment-image="neutral"
          exposure="1.15"
          tone-mapping="aces"
          loading="eager"
          camera-orbit="-26deg 76deg auto"
          field-of-view="24deg"
          aria-label="3D-модель дивана на кольце AR, размеры подписаны. Можно покрутить."
        >
          <DimensionOverlay mv={mvRef} ready={ready} />
        </model-viewer>
      )}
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
    // Декор (aria-hidden): inert убирает model-viewer из Tab-порядка —
    // иначе фокус попадал в скрытый от скринридера элемент без имени.
    <div className={`sr-tyo-stage ${ready ? "is-ready" : ""}`} ref={wrapRef} aria-hidden inert>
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
                alt="" /* имя товара — текстом ниже в той же ссылке */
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
            <span className="sr-card-cta">Примерить у&nbsp;себя <span aria-hidden="true">›</span></span>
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

  // Скроллим ВНУТРИ .home-v3 (внутренний скролл-контейнер). scrollIntoView в
  // iOS Safari подвисает на внутренних скроллерах → считаем offset руками;
  // ретраи через rAF, пока секция не смонтируется.
  const scrollToCatalog = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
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
  };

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
      <main id="main">
      <section className="sr-hero sr-night sr-orbit sr-orbit--film">
        <nav className="sr-nav">
          <Link to="/" className="sr-nav-logo" aria-label="ARdesign — на главную"><Logo size={30} withText layout="horizontal" animate dark /></Link>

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
                  : <Link to="/me" className="sr-nav-link">Кабинет</Link>}
                <button className="sr-nav-link" onClick={logout}>{t("nav.logout")}</button>
              </>
            ) : (
              // Покупатель не видит регистрацию (master-prompt: только по инвайту
              // для продавцов). Вход — тихий круглый чип.
              <Link to="/login" className="sr-nav-avatar" aria-label={t("nav.login")}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                </svg>
              </Link>
            )}
          </div>
        </nav>

        <div className="sr-stagehero">
          <div className="sr-stagehero-copy">
            <h1 className="sr-orbit-title">
              <span className="sr-line">Сначала&nbsp;примерь.</span>
              <span className="sr-line">Потом&nbsp;купи.</span>
            </h1>
            <p className="sr-orbit-lede">
              Наведите телефон на&nbsp;свою комнату — дверь, диван или лестница встанут там
              в&nbsp;настоящем размере. Выбирайте всей семьёй, ещё до&nbsp;покупки.
            </p>
            <div className="sr-night-ctas">
              <button type="button" className="sr-btn sr-btn--primary" onClick={scrollToCatalog}>
                Примерить у&nbsp;себя
              </button>
              <Link to="/catalog" className="sr-night-link">Весь каталог</Link>
            </div>
            <p className="sr-stagehero-note">Бесплатно · без приложений · iPhone и&nbsp;Android</p>
          </div>
          <div className="sr-stagehero-media">
            <ParticleInfinity className="sr-stagehero-mark" label="Знак ARdesign" />
            <HeroFilm />
          </div>
        </div>
      </section>

      {/* Shop-the-look: предметы прямо в комнате → раздел каталога. */}
      <RoomHotspots />

      {/* Доказательство: настоящий 3D-предмет на кольце AR — можно покрутить. */}
      <section className="sr-night sr-demo" aria-labelledby="sr-demo-title">
        <div className="sr-night-copy">
          <h2 id="sr-demo-title" className="sr-night-title">
            <span className="sr-line">Навели телефон —</span>
            <span className="sr-line">и&nbsp;всё на&nbsp;месте.</span>
          </h2>
          <p className="sr-night-lede">
            Покрутите диван пальцем: размеры подписаны прямо на&nbsp;модели. Так же он встанет
            у&nbsp;вас в&nbsp;комнате — в&nbsp;натуральную величину.
          </p>
        </div>
        <GlowStage />
      </section>

      {/* ═══════════════ ЗАЧЕМ — страховка от ошибки ═══════════════
          Продаём уверенность, а не технологию. Без выдуманных процентов (МАРТ/99-З). */}
      <section className="sr-life" aria-labelledby="sr-life-title">
        <h2 id="sr-life-title" className="sr-h2 sr-reveal">
          Мебель и&nbsp;двери — это надолго. <span className="sr-quiet">Пусть решение будет спокойным.</span>
        </h2>
        <div className="sr-life-grid">
          <figure className="sr-life-card sr-life-card--big sr-reveal">
            <picture>
              <source type="image/avif" srcSet="/img/life/laugh-1400.avif" />
              <img src="/img/life/laugh-1400.jpg" alt="Семья смеётся на диване в новой гостиной" loading="lazy" decoding="async" />
            </picture>
            <figcaption>
              <span className="sr-life-icon"><IconRuler s={20} /></span>
              <b>Влезет по&nbsp;размеру?</b>
              <span>Предмет встаёт у&nbsp;вас в&nbsp;натуральную величину — по&nbsp;размерам из&nbsp;карточки товара.</span>
            </figcaption>
          </figure>
          <figure className="sr-life-card sr-reveal">
            <picture>
              <source type="image/avif" srcSet="/img/life/choose-1100.avif" />
              <img src="/img/life/choose-1100.jpg" alt="Семья в светлой гостиной" loading="lazy" decoding="async" />
            </picture>
            <figcaption>
              <span className="sr-life-icon"><IconPalette s={20} /></span>
              <b>Подойдёт цвет?</b>
              <span>На&nbsp;своём фоне и&nbsp;при своём свете, а&nbsp;не&nbsp;на&nbsp;студийном фото.</span>
            </figcaption>
          </figure>
          <figure className="sr-life-card sr-reveal">
            <picture>
              <source type="image/avif" srcSet="/img/life/ar-screen-1100.avif" />
              <img src="/img/life/ar-screen-1100.jpg" alt="Телефон показывает кресло в комнате через AR" loading="lazy" decoding="async" />
            </picture>
            <figcaption>
              <span className="sr-life-icon"><IconCheck s={20} /></span>
              <b>А&nbsp;вдруг пожалеем?</b>
              <span>Решение принято до&nbsp;оплаты — без возвратов и&nbsp;лишних поездок.</span>
            </figcaption>
          </figure>
        </div>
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
      </main>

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
