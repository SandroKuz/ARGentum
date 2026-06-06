import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import type { ModelViewerElement } from "@google/model-viewer";
import { CategoryCarousel } from "../components/CategoryCarousel";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { getTrendingProducts } from "../lib/api";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";
import { ParticleField } from "../components/ParticleField";
import { HeroCinemaBg } from "../components/HeroCinemaBg";
import { StatCounter } from "../components/StatCounter";
import { HomeBeforeAfterStrip } from "../components/HomeBeforeAfterStrip";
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

const BENEFITS: { stat: string; suffix?: string; title: string; sub: string; photo?: string; tone: string }[] = [
  { stat: "75", suffix: "%", title: "хотят примерить до покупки", sub: "таков спрос в 2026-м",        tone: "#2563eb" },
  { stat: "0",               title: "приложений — всё в браузере", sub: "просто наведи камеру",        tone: "#f97316" },
  { stat: "1:1",             title: "реальный размер у тебя дома", sub: "видно ещё до оплаты",          tone: "#16a34a" },
  { stat: "∞",               title: "примерок сколько хочешь",     sub: "цвет · размер · место",        tone: "#9333ea" },
];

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

// `photo` — путь к реальному снимку клиента (положи в /public/photos/…).
// Пока пусто → рендерится элегантный градиент-аватар с инициалом.
const REVIEWS: { name: string; city: string; text: string; photo?: string; tone: string }[] = [
  { name: "Марина К.",   city: "Минск",  tone: "#2563eb", text: "Боялась ошибиться с цветом. Примерила у себя в комнате — сразу поняла, подходит ли к интерьеру. Заказала и не пожалела." },
  { name: "Алексей В.",  city: "Гродно", tone: "#f97316", text: "Удобно, что без приложения. Прямо с телефона посмотрел, как вещь встанет у меня в комнате. Решили за минуту." },
  { name: "Светлана П.", city: "Брест",  tone: "#16a34a", text: "Скинула скриншот мужу — он тоже посмотрел. Выбрали вместе, не выходя из дома. Очень практично." },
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

function Stars() {
  return (
    <span className="hx-stars" aria-label="5 из 5">
      {[0,1,2,3,4].map(i => (
        <svg key={i} width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="m12 2 2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.8 6.1 20l1.3-6.6L2.5 8.9l6.6-.8Z" />
        </svg>
      ))}
    </span>
  );
}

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
          shadow-intensity="1.4"
          shadow-softness="1"
          environment-image="neutral"
          exposure="1.05"
          tone-mapping="neutral"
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

// ── Trending this week row ─────────────────────────────────────────────────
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
      <div className="hx-trending-scroll">
        {items.map(p => (
          <Link key={p.id} to={`/model/${p.id}`} className="hx-trending-card">
            {p.thumbnail_url
              ? <img src={p.thumbnail_url} alt={p.name} className="hx-trending-thumb" loading="lazy" />
              : <div className="hx-trending-thumb hx-trending-thumb--ph" />}
            <div className="hx-trending-meta">
              <p className="hx-trending-name">{p.name}</p>
              <p className="hx-trending-cta">Примерить у себя →</p>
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
          <Link to="/" className="hx-nav-logo"><Logo size={28} withText dark layout="horizontal" /></Link>
          <div className="hx-nav-actions">
            {user ? (
              <>
                <Link to="/dashboard" className="hx-nav-link">{t("nav.dashboard")}</Link>
                <button className="hx-nav-link" onClick={logout}>{t("nav.logout")}</button>
              </>
            ) : (
              <>
                <Link to="/login" className="hx-nav-link">{t("nav.login")}</Link>
                <Link to="/register" className="hx-nav-pill">{t("nav.start_free")}</Link>
              </>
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
              Сначала примерь.<br /><em>Потом купи.</em>
            </h1>
            <p className="hx-subtitle">
              Двери, мебель, свет — у тебя дома за 10 секунд.
            </p>

            <div className="hx-ctas">
              {/* ONE primary CTA. ▶ icon per master-prompt 2 — reads as
                  "Launch" not "Submit". Buyer lands on the 6-tile category
                  hub via #catalog anchor → no detours. */}
              <a href="#catalog" className="hx-cta-primary">
                <svg className="hx-cta-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                Попробовать сейчас
              </a>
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

      {/* Pain "Узнаёшь себя? Стресс!" section removed — anti-Apple manipulation
          through fear. Best products NEVER explain why you need them; the
          first interaction IS the explanation. Path is now: hero → trending →
          categories → AR. Zero objection-handling. */}

      {/* ═══════════════ BENEFITS — premium stat band (Apple/Linear) ═══════════
          Master-Prompt 2 redesign: section header + oversized display stats
          that count up on scroll. Hairline-bordered cards, brand-tinted glow,
          editorial rhythm — every card now carries a big number for symmetry. */}
      <section className="hx-benefits">
        <header className="hx-benefits-head">
          <p className="hx-benefits-eyebrow">Почему ARdesign</p>
          <h2 className="hx-benefits-title">Примерка меняет всё</h2>
        </header>
        <div className="hx-benefits-grid">
          {BENEFITS.map((b, i) => (
            <article
              key={i}
              className="hx-benefit"
              style={{ "--tone": b.tone, animationDelay: `${i * 80}ms` } as React.CSSProperties}
            >
              <div className="hx-benefit-glow" aria-hidden />
              <p className="hx-benefit-stat">
                <StatCounter value={b.stat} suffix={b.suffix} />
              </p>
              <div className="hx-benefit-divider" aria-hidden />
              <p className="hx-benefit-title">{b.title}</p>
              <p className="hx-benefit-sub">{b.sub}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ═══════════════ TRENDING ═══════════════ */}
      <TrendingRow />

      {/* ═══════════════ BEFORE / AFTER — Master-Prompt 2 "До/После" ════════ */}
      <HomeBeforeAfterStrip />

      {/* ═══════════════ CATEGORIES ═══════════════ */}
      <section className="hx-cats hx-cats--carousel" id="catalog">
        <header className="hx-sec-head hx-sec-head--centered">
          <h2 className="hx-sec-title">Что примеряем?</h2>
          <p className="hx-sec-sub">Листай, выбирай — и сразу к примерке у тебя дома</p>
        </header>
        {/* TOONHUB-grade 3D carousel: centre item + 2 close siblings + 1 back
            item, all transitioning over 650ms. Real Unsplash photos per
            category. Tap centre or arrows → open category. Swipe on touch. */}
        <CategoryCarousel />
      </section>

      {/* ═══════════════ STORIES / reviews — photo-ready ═══════════════ */}
      <section className="hx-stories">
        <header className="hx-sec-head">
          <h2 className="hx-sec-title hx-sec-title--light">Истории покупателей</h2>
          <p className="hx-sec-sub hx-sec-sub--light">Реальные решения, принятые дома, без поездок в салон</p>
        </header>
        <div className="hx-stories-scroll">
          {REVIEWS.map((r, i) => (
            <article key={i} className="hx-story">
              <Stars />
              <p className="hx-story-text">«{r.text}»</p>
              <div className="hx-story-author">
                {r.photo
                  ? <img src={r.photo} alt={r.name} className="hx-story-photo" />
                  : <span className="hx-story-mono" style={{ background: `linear-gradient(135deg, ${r.tone}, ${r.tone}99)` }}>{r.name[0]}</span>}
                <span className="hx-story-name">{r.name}<em>{r.city}</em></span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SELLER CTA — hidden from buyers per master-prompt («Продавец видит
          только свои товары/заявки/стату/оплату»; buyers must NEVER see
          seller-targeted copy on the public homepage). Sellers come in via
          invite-only flow → /register with code, not via homepage CTA. */}

      {/* ═══════════════ FOOTER ═══════════════ */}
      <footer className="hx-footer">
        <div className="hx-footer-top">
          <Logo size={28} withText dark layout="horizontal" />
          <p className="hx-footer-tagline">{t("footer.tagline")}</p>
        </div>
        <div className="hx-footer-links">
          <Link to="/legal/oferta">{t("footer.terms")}</Link>
          <Link to="/legal/privacy">{t("footer.privacy")}</Link>
          <Link to="/legal/refund">Возврат средств</Link>
          <Link to="/legal/seller-agreement">{t("footer.sellers")}</Link>
          <Link to="/login">{t("footer.login")}</Link>
        </div>
        <address className="hx-footer-legal">
          ООО «АйСоур» · УНП 291943813 · г. Брест, Республика Беларусь<br />
          <a href="mailto:support@ardesign.by">support@ardesign.by</a>
          {" · "}
          <a href="tel:+375000000000">+375 (00) 000-00-00</a>
        </address>
        <p className="hx-footer-copy">&copy; 2026 ARdesign. {t("footer.rights")}<br />{t("footer.payments")}</p>
      </footer>
    </div>
  );
}
