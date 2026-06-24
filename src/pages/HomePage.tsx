import React, { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ModelViewerElement } from "@google/model-viewer";
import { CategoryCarousel } from "../components/CategoryCarousel";
import { artForCategory } from "../lib/category-art";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { getTrendingProducts } from "../lib/api";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";
import { ParticleField } from "../components/ParticleField";
import { HeroCinemaBg } from "../components/HeroCinemaBg";
import { VideoTestimonials } from "../components/VideoTestimonials";
import { SocialProofWall } from "../components/SocialProofWall";
import { BusinessLeadForm } from "../components/BusinessLeadForm";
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
const IconSpark = ({ s }: IconProps) => (
  <svg {...stroke(s)}>
    <path d="M12 3c.4 3.6 1.4 4.6 5 5-3.6.4-4.6 1.4-5 5-.4-3.6-1.4-4.6-5-5 3.6-.4 4.6-1.4 5-5Z" />
    <path d="M18.5 14c.2 1.6.7 2.1 2.3 2.3-1.6.2-2.1.7-2.3 2.3-.2-1.6-.7-2.1-2.3-2.3 1.6-.2 2.1-.7 2.3-2.3Z" />
  </svg>
);
const IconScan = ({ s }: IconProps) => (
  <svg {...stroke(s)}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
    <circle cx="12" cy="12" r="3" />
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
const IconArrowDown = ({ s }: IconProps) => (
  <svg {...stroke(s)}><path d="M12 5v14M6 13l6 6 6-6" /></svg>
);

const PAIN_POINTS = [
  { Icon: IconPalette, pain: "Взяли не тот цвет?",        fix: "Видите цвет в своём интерьере ещё до покупки" },
  { Icon: IconRuler,   pain: "Не вписалось по размеру?",  fix: "AR показывает точные габариты прямо в комнате" },
  { Icon: IconSpark,   pain: "Сомневаетесь в стиле?",     fix: "AI-дизайнер подбирает под ваш интерьер" },
];

const STEPS = [
  { num: "01", Icon: IconCube,   title: "Выберите предмет", desc: "Двери, мебель, свет, экстерьер — или загрузите свой по фото" },
  { num: "02", Icon: IconScan,   title: "Наведите камеру",  desc: "Укажите смартфоном на пол или стену в комнате" },
  { num: "03", Icon: IconCamera, title: "Смотрите и делитесь", desc: "Фотографируйте, сравнивайте, отправляйте близким" },
];

// Live hero carousel — real GLBs (decoder-free), proving "примерь любой предмет".
const HERO_MODELS = [
  { src: "/models/hero-door.glb", label: "Входная дверь" },
  { src: "/models/sofa.glb",      label: "Диван" },
  { src: "/models/chair.glb",     label: "Кресло" },
];

// Animated counter — memo prevents re-mounting on parent re-renders
const Counter = React.memo(function Counter({ end, suffix = "" }: { end: number; suffix?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const step = Math.ceil(end / 40);
    const timer = setInterval(() => {
      setCount(c => {
        if (c + step >= end) { clearInterval(timer); return end; }
        return c + step;
      });
    }, 30);
    return () => clearInterval(timer);
  }, [end]);
  return <>{count.toLocaleString("ru-RU")}{suffix}</>;
});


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

/* ── Live 3D hero stage — a rotating carousel of real GLBs (door → sofa →
   chair), proving "примерь любой предмет". model-viewer (≈290 KB gzip) loads
   lazily AFTER first paint; a styled poster holds the space until ready. ─── */
function HeroStage() {
  const [mvLoaded, setMvLoaded] = useState(false);  // custom element registered
  const [modelReady, setModelReady] = useState(false); // current GLB rendered
  const [idx, setIdx] = useState(0);                // which model is showing
  const mvRef = useRef<ModelViewerElement | null>(null);

  useEffect(() => {
    let alive = true;
    // Defer to idle so it never competes with first paint / interactivity.
    const start = () => { import("@google/model-viewer").then(() => { if (alive) setMvLoaded(true); }).catch(() => {}); };
    const useIdle = "requestIdleCallback" in window;
    const id = useIdle ? window.requestIdleCallback(start) : window.setTimeout(start, 200);
    return () => {
      alive = false;
      if (useIdle) window.cancelIdleCallback(id); else clearTimeout(id);
    };
  }, []);

  // React's `onLoad` is unreliable on custom elements — listen to the real
  // event. Persists across src swaps; fires once per model load.
  useEffect(() => {
    if (!mvLoaded) return;
    const el = mvRef.current;
    if (!el) return;
    const onLoad = () => setModelReady(true);
    if (el.loaded) setModelReady(true);
    el.addEventListener("load", onLoad);
    return () => el.removeEventListener("load", onLoad);
  }, [mvLoaded]);

  // Cycle through the objects once the viewer is live.
  useEffect(() => {
    if (!mvLoaded) return;
    const id = window.setInterval(() => {
      setModelReady(false);                            // fade out during swap
      setIdx(i => (i + 1) % HERO_MODELS.length);
    }, 5200);
    return () => clearInterval(id);
  }, [mvLoaded]);

  const current = HERO_MODELS[idx];
  return (
    <div className={`hx-stage ${modelReady ? "is-ready" : ""}`}>
      <div className="hx-stage-glow" aria-hidden />
      <div className="hx-stage-ring" aria-hidden />
      {!modelReady && (
        <div className="hx-stage-poster" aria-hidden>
          <IconCube s={88} />
        </div>
      )}
      {mvLoaded && (
        <model-viewer
          ref={mvRef}
          src={current.src}
          camera-controls=""
          auto-rotate=""
          auto-rotate-delay="0"
          rotation-per-second="18deg"
          interaction-prompt="none"
          disable-zoom=""
          disable-tap=""
          shadow-intensity="1.5"
          shadow-softness="0.8"
          environment-image="/models/env/studio_small.hdr"
          exposure="1.0"
          tone-mapping="aces"
          loading="eager"
          camera-orbit="25deg 80deg 105%"
          field-of-view="28deg"
          style={{ width: "100%", height: "100%", background: "transparent" }}
          aria-label={`Модель: ${current.label}`}
        />
      )}
      <div className="hx-stage-base" aria-hidden />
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
    <div className={`tyo-preview ${ready ? "is-ready" : ""}`} ref={wrapRef} aria-hidden>
      <div className="tyo-preview-glow" />
      {/* Photo chip morphing into the spinning model — visual «фото → 3D» */}
      <div className="tyo-preview-photo">
        <IconCamera s={26} />
      </div>
      {!ready && <div className="tyo-preview-poster"><IconCube s={64} /></div>}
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
          shadow-intensity="1.3"
          environment-image="/models/env/studio_small.hdr"
          exposure="1.0"
          tone-mapping="aces"
          loading="eager"
          camera-orbit="25deg 80deg 110%"
          field-of-view="30deg"
          style={{ width: "100%", height: "100%", background: "transparent" }}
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
    <section className="hx-trending">
      <div className="hx-trending-head">
        <h2 className="hx-trending-title">{t("home.trending_title")}</h2>
        <span className="hx-trending-sub">{t("home.trending_sub")}</span>
      </div>
      <div className="hx-trending-rail">
        {items.map(p => (
          <Link key={p.id} to={`/model/${p.id}`} className="hx-trending-card">
            <div className="hx-trending-media">
              {/* Если у товара нет своего фото (продавец залил только GLB) —
                  показываем обложку категории, чтобы не было пустого квадрата. */}
              <img
                src={p.thumbnail_url || artForCategory(p.category).thumb}
                alt={p.name}
                className="hx-trending-thumb"
                loading="lazy"
                onError={(e) => {
                  const el = e.currentTarget;
                  if (!el.src.endsWith(".svg")) el.src = artForCategory(p.category).thumb.replace(/\.jpg$/, ".svg");
                }}
              />
              <span className="hx-trending-veil" aria-hidden />
              <span className="hx-trending-name">{p.name}</span>
              <span className="hx-trending-cta" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function HomePage() {
  const { user, logout } = useSession();
  const { t } = useLocale();
  // Stable random value — no re-init on re-renders
  const viewCount = useRef(1240 + Math.floor(Math.random() * 30)).current;
  const heroRef = useRef<HTMLElement>(null);

  // Надёжный скролл к секции (#catalog / #business). Снимаем фокус, чтобы на
  // мобайле не требовался второй тап, и скроллим к точному элементу.
  const scrollToSection = (id: string) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    else if (id === "catalog") window.location.href = "/entrance";
  };

  const navigate = useNavigate();

  // Cursor parallax — sets --px/--py (-1..1) on the hero; CSS drifts the mesh,
  // particles and tilts the 3D stage for depth. Desktop pointer only.
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia?.("(pointer: fine)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const py = ((e.clientY - r.top) / r.height - 0.5) * 2;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--px", px.toFixed(3));
        el.style.setProperty("--py", py.toFixed(3));
      });
    };
    el.addEventListener("pointermove", onMove);
    return () => { el.removeEventListener("pointermove", onMove); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="home-v3">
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

      {/* ═══════════════ HERO — cinematic spatial showroom ═══════════════
          Layered, back-to-front:
            1. HeroCinemaBg  — cross-fading premium interior photos (master-prompt 2)
            2. hx-hero-mesh / blob3 / grid-floor  — brand colour wash on top
            3. ParticleField + grain  — kinetic noise so the photo doesn't feel flat
            4. nav / copy / HeroStage  — content
       */}
      <section className="hx-hero" ref={heroRef}>
        <HeroCinemaBg />
        <div className="hx-hero-mesh" aria-hidden />
        <div className="hx-hero-blob3" aria-hidden />
        <div className="hx-grid-floor" aria-hidden />
        <ParticleField className="hx-particles" />
        <div className="hx-hero-grain" aria-hidden />

        <nav className="hx-nav">
          <Link to="/" className="hx-nav-logo"><Logo size={38} withText dark layout="horizontal" /></Link>

          {/* Desktop-only menu (≥960px). Mobile сохраняет app-like flow:
              avatar-chip справа + bottom-nav. Adaptive нужен потому что
              B2B/инвестор открывает с десктопа и ждёт классическую шапку,
              а покупатель — мобайл-пользователь без шапки. */}
          <div className="hx-nav-menu" role="navigation" aria-label="Основная навигация">
            {/* JS-scroll вместо #hash — нативный hash-jump прятал секцию под
                sticky-шапкой и на части устройств скроллил не туда. */}
            <button type="button" className="hx-nav-menu-link" onClick={() => scrollToSection("catalog")}>Каталог</button>
            <button type="button" className="hx-nav-menu-link" onClick={() => scrollToSection("business")}>Для бизнеса</button>
            <Link to="/legal/contacts" className="hx-nav-menu-link">Контакты</Link>
          </div>

          <div className="hx-nav-actions">
            {user ? (
              <>
                {(user.role === "seller" || user.role === "admin")
                  ? <Link to="/dashboard" className="hx-nav-link">{t("nav.dashboard")}</Link>
                  : <Link to="/settings" className="hx-nav-link">Профиль</Link>}
                <button className="hx-nav-link" onClick={logout}>{t("nav.logout")}</button>
              </>
            ) : (
              // Buyer never sees signup CTA (master-prompt: «Регистрация только
              // по инвайту для продавцов»). Login becomes a quiet round avatar
              // chip — minimal, brand-coral, doesn't compete with the hero.
              <Link to="/login" className="hx-nav-avatar" aria-label={t("nav.login")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                </svg>
              </Link>
            )}
          </div>
        </nav>

        <LiveNotification />

        <div className="hx-hero-body">
          <div className="hx-hero-copy">
            {/* BRUTALIST HERO — one thought, one action, oversized type.
                Apple-style. No tech jargon, no eyebrows, no social proof
                with stock avatars. Type IS the UI. */}
            <h1 className="hx-title">
              {/* Каждая строка — отдельный nowrap-span: «Сначала примерь.»
                  всегда в одну строку, «Потом купи.» — во вторую, без
                  переноса даже на узких экранах (фидбек). */}
              <span className="hx-title-line">Сначала&nbsp;примерь.</span>
              <span className="hx-title-line"><em>Потом&nbsp;купи.</em></span>
            </h1>
            <p className="hx-subtitle">
              Не угадывайте. Посмотрите, как двери, мебель и свет встанут именно
              у&nbsp;вас дома — ещё до оплаты. Без риска ошибиться.
            </p>

            <div className="hx-ctas">
              {/* ONE primary CTA. ▶ icon per master-prompt 2 — reads as
                  "Launch" not "Submit". Buyer lands on the 6-tile category
                  hub via #catalog anchor → no detours. */}
              <button
                type="button"
                className="hx-cta-primary"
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
                <svg className="hx-cta-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                Попробовать сейчас
              </button>
            </div>
            <p className="hx-hint">Бесплатно. Без приложений.</p>
          </div>

          <div className="hx-stage-tilt" style={{ position: "relative" }}>
            <div className="hx-scan-tl" aria-hidden />
            <div className="hx-scan-tr" aria-hidden />
            <div className="hx-scan-bl" aria-hidden />
            <div className="hx-scan-br" aria-hidden />
            <div className="hx-scan-line" aria-hidden />
            <HeroStage />
          </div>
        </div>

        <a href="#own" className="hx-scroll-cue" aria-label="Листай вниз">
          <span>листай</span><IconArrowDown s={16} />
        </a>
      </section>

      {/* Daily vibe — ротация стиля дня (Notion pattern). Возвращающиеся юзеры
          видят новое каждый день → +return rate. Без backend'а, выбор по
          new Date() seed. */}
      {/* DailyVibe («Сегодня примеряем») убран по фидбеку — закрывал слабую
          боль (engagement-крючок), но добавлял шум на и без того длинной
          главной. Приоритет — чистый путь к каталогу. */}

      {/* CONFIDENCE BAND — позиционирование «страховка от ошибки», не «AR».
          Продаём результат (уверенность), а не технологию. Без выдуманных
          процентов (МАРТ/99-З), только качественные формулировки. */}
      <section className="hx-confband" aria-label="Зачем это нужно">
        <p className="hx-confband-lead">Мебель и двери — это надолго и дорого.<br />Ошибиться с размером или цветом — обидно.</p>
        <div className="hx-confband-row">
          <div className="hx-confband-item">
            <span className="hx-confband-q">Влезет по размеру?</span>
            <span className="hx-confband-a">Видно в реальном масштабе у вас в комнате</span>
          </div>
          <div className="hx-confband-item">
            <span className="hx-confband-q">Подойдёт цвет?</span>
            <span className="hx-confband-a">Смотрите на своём фоне, при своём свете</span>
          </div>
          <div className="hx-confband-item">
            <span className="hx-confband-q">А вдруг пожалею?</span>
            <span className="hx-confband-a">Решение принято до оплаты — без возвратов</span>
          </div>
        </div>
        <p className="hx-confband-foot">ARdesign убирает риск ошибки за 30 секунд — бесплатно, без приложений.</p>
      </section>

      {/* BENEFITS stat band removed (founder field-test): "бесполезно".
          Replaced by VideoTestimonials — короткие ролики довольных клиентов,
          которые примерили у себя дома. Renders nothing until clips exist, so
          no dead space on the page. */}
      <VideoTestimonials />

      {/* ═══════════════ TRENDING ═══════════════ */}
      <TrendingRow />

      {/* BEFORE / AFTER strip removed (founder field-test: "не смотрится"). */}

      {/* ═══════════════ CATEGORIES ═══════════════ */}
      <section className="hx-cats hx-cats--carousel" id="catalog">
        <CategoryCarousel />
      </section>

      {/* ═══════════════ ЗАГРУЗИ СВОЁ ФОТО → 3D → AR ═══════════════
          Hero-сила продукта: своё фото превращается в AR-модель. Ведёт на /try
          (за регистрацией). Master-prompt: «загрузи фото — Meshy делает 3D». */}
      <section className="tyo">
        <div className="tyo-card">
          <div className="tyo-body">
            <p className="tyo-eyebrow">Вашего предмета нет в каталоге?</p>
            <h2 className="tyo-title">Сфоткайте — и оно оживёт в 3D</h2>
            <p className="tyo-sub">
              Наведите камеру на любую вещь — дверь, диван, лампу. Через минуту
              она закружится в 3D, как вживую, и вы примерите её у себя дома.
            </p>
            <Link to="/try" className="tyo-cta">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.2" />
              </svg>
              Навести камеру
            </Link>
          </div>
          <TyoPreview />
        </div>
      </section>

      {/* ═══════════════ SOCIAL PROOF — реальные истории (Master-Prompt 2) ═══════
          Replaces the old templated "Истории покупателей" (Марина К. / Алексей В.
          / Светлана П. — hardcoded). Now drop-in: probes /social-proof/{slug}-face.jpg
          and only renders entries with real photos. Zero entries → "Будь первым"
          CTA, never fake content. */}
      <SocialProofWall />

      {/* ═══════════════ B2B — лидген для подключения магазинов ═══════════════
          Не противоречит master-prompt (регистрация продавца по инвайту):
          форма НЕ создаёт seller-аккаунт. Это только сбор email в /api/leads
          source=b2b-seller, дальше admin@ardesign.by вручную проверяет и
          высылает инвайт. Покупатель скроллит дальше без шума, B2B-посетитель
          и инвестор видят бизнес-track. */}
      <BusinessLeadForm />

      {/* ═══════════════ FOOTER ═══════════════ */}
      <footer className="hx-footer">
        <div className="hx-footer-top">
          <Logo size={28} withText dark layout="horizontal" />
          <p className="hx-footer-tagline">{t("footer.tagline")}</p>
        </div>
        <div className="hx-footer-links">
          <Link to="/legal/oferta">{t("footer.terms")}</Link>
          <Link to="/legal/privacy">{t("footer.privacy")}</Link>
          <Link to="/legal/cookies">Cookie</Link>
          <Link to="/legal/refund">Возврат средств</Link>
          <Link to="/business">Для магазинов</Link>
          <Link to="/login">{t("footer.login")}</Link>
        </div>
        {/* Прямые контакты в подвал — мастер-промт «инвесторы и клиенты должны
            видеть, что за сайтом стоят люди». Телефон-плейсхолдер убран:
            фейк-номер вреднее отсутствия. Когда появится реальный — заменим. */}
        <div className="hx-footer-contacts">
          <a className="hx-footer-contact" href="mailto:admin@ardesign.by">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22 6 12 13 2 6"/></svg>
            admin@ardesign.by
          </a>
          <a className="hx-footer-contact" href="https://t.me/ARdesign_by" target="_blank" rel="noopener noreferrer">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212-.07-.062-.174-.041-.249-.024-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z"/></svg>
            t.me/ARdesign_by
          </a>
          <a className="hx-footer-contact" href="mailto:admin@ardesign.by">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4"/></svg>
            Для магазинов: admin@ardesign.by
          </a>
        </div>
        <address className="hx-footer-legal">
          ООО «АйСоур» · УНП 291943813 · г. Брест, Республика Беларусь
        </address>
        <p className="hx-footer-copy">&copy; 2026 ARdesign. {t("footer.rights")}<br />{t("footer.payments")}</p>
      </footer>
    </div>
  );
}
