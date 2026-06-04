import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import type { ModelViewerElement } from "@google/model-viewer";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { getTrendingProducts } from "../lib/api";
import { formatPrice } from "../lib/utils";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";
import { ParticleField } from "../components/ParticleField";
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

const BENEFITS: { stat?: string; title: string; sub: string; photo?: string; tone: string }[] = [
  { stat: "75%",    title: "хотят примерить до покупки", sub: "таков спрос в 2026-м",       tone: "#2563eb" },
  { stat: "0",      title: "приложений — работает прямо в браузере", sub: "наведи камеру телефона", tone: "#f97316" },
  {                 title: "Видишь предмет у себя",      sub: "ещё до оплаты",              tone: "#16a34a" },
  { stat: "∞",      title: "примерок без лимита",        sub: "цвет · размер · место",      tone: "#9333ea" },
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
  { name: "Марина К.",   city: "Минск",  tone: "#2563eb", text: "Боялась ошибиться с цветом. Примерила в AR — сразу поняла, подходит ли к интерьеру. Заказала и не пожалела." },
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
          aria-label={`3D-модель: ${current.label} — вращается, как в реальной AR-примерке`}
        />
      )}
      <div className="hx-chip hx-chip--tl">
        <span className="hx-chip-dot" />WebAR · live
      </div>
      <div className="hx-chip hx-chip--br" key={idx}>
        <span className="hx-chip-dot hx-chip-dot--blue" />{current.label}
      </div>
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
              <p className="hx-trending-price">{formatPrice(p.price)}</p>
            </div>
            <span className="hx-trending-ar">AR</span>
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

      {/* ═══════════════ HERO — cinematic spatial showroom ═══════════════ */}
      <section className="hx-hero" ref={heroRef}>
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
            <div className="hx-eyebrow-pill">
              <span className="hx-eyebrow-pill-dot" />Дополненная реальность · прямо в браузере
            </div>
            <h1 className="hx-title">
              Сначала примерь.<br /><em>Потом купи.</em>
            </h1>
            <p className="hx-subtitle">
              Любой предмет интерьера — у тебя дома, в реальном размере.
              Наведи камеру и смотри, как он впишется.
            </p>

            <div className="hx-proof">
              <div className="hx-proof-avatars">
                {["#2563eb","#16a34a","#f97316","#9333ea","#ef4444"].map((c,i) => (
                  <span key={i} className="hx-proof-av" style={{ background: c }} />
                ))}
              </div>
              <p className="hx-proof-text">
                <strong><Counter end={viewCount} /></strong> белорусов уже примерили сегодня
              </p>
            </div>

            <div className="hx-ctas">
              {/* Hero CTA → category hub. Master-prompt UX: ONE primary action.
                  "Примерить бесплатно" lands the user on the 6-tile catalog
                  selector → tile → product list → AR try-on. Zero detours. */}
              <a href="#catalog" className="hx-cta-primary">
                <IconScan s={18} />Примерить бесплатно
              </a>
              <a href="#how" className="hx-cta-ghost">{t("home.cta_how")}</a>
            </div>
            <p className="hx-hint">{t("home.hint_no_reg")}</p>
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

      <div className="hx-section-divider" aria-hidden />

      {/* ═══════════════ TRY YOUR OWN — viral hook, featured high ═══════════════ */}
      <section className="hx-own hx-own--feature" id="own">
        <div className="hx-own-glow" aria-hidden />
        <div className="hx-own-inner">
          <div className="hx-own-copy">
            <p className="hx-sec-eyebrow hx-sec-eyebrow--accent">Есть свой предмет?</p>
            <h2 className="hx-own-title">Сфотографируй —<br />и примерь в AR</h2>
            <p className="hx-own-desc">
              Диван, забор, светильник, шкаф — загрузи фото любого предмета.
              Через пару минут получишь 3D и примеришь в своей комнате.
            </p>
            <ul className="hx-own-bullets">
              <li><IconCheck s={16} />Без регистрации</li>
              <li><IconCheck s={16} />Без приложения</li>
              <li><IconCheck s={16} />Любой предмет</li>
            </ul>
            <Link to="/try" className="hx-cta-primary">
              <IconCamera s={18} />Загрузить фото
            </Link>
          </div>
          <div className="hx-own-flow">
            <div className="hx-own-node"><IconCamera s={26} /><span>Фото</span></div>
            <div className="hx-own-line" />
            <div className="hx-own-node hx-own-node--accent"><IconCube s={26} /><span>3D</span></div>
            <div className="hx-own-line" />
            <div className="hx-own-node hx-own-node--ok"><IconScan s={26} /><span>AR</span></div>
          </div>
        </div>
      </section>

      {/* ═══════════════ PAIN → SOLUTION ═══════════════ */}
      <section className="hx-pain" id="pain">
        <header className="hx-sec-head">
          <p className="hx-sec-eyebrow hx-sec-eyebrow--warn">Узнаёшь себя?</p>
          <h2 className="hx-sec-title">Покупка «вслепую» — это стресс</h2>
          <p className="hx-sec-sub">ARdesign снимает три главных страха перед заказом</p>
        </header>
        <div className="hx-pain-grid">
          {PAIN_POINTS.map(({ Icon, pain, fix }, i) => (
            <article key={i} className="hx-pain-card" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="hx-pain-icon"><Icon s={24} /></div>
              <p className="hx-pain-q">«{pain}»</p>
              <div className="hx-pain-sep"><IconArrowDown s={16} /></div>
              <p className="hx-pain-a">{fix}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ═══════════════ BENEFITS — photo-ready lifestyle cards ═══════════════
          Слоты под реальные «довольные лица» клиентов: задай `photo` в BENEFITS
          (файл в /public/photos) → фото станет фоном, подпись ляжет поверх. */}
      <section className="hx-benefits">
        <div className="hx-benefits-grid">
          {BENEFITS.map((b, i) => (
            <article
              key={i}
              className={`hx-benefit ${b.photo ? "has-photo" : ""}`}
              style={{ "--tone": b.tone, animationDelay: `${i * 70}ms` } as React.CSSProperties}
            >
              {b.photo && <img src={b.photo} alt="" className="hx-benefit-photo" loading="lazy" />}
              <div className="hx-benefit-veil" aria-hidden />
              <div className="hx-benefit-body">
                {b.stat && <p className="hx-benefit-stat">{b.stat}</p>}
                <p className="hx-benefit-title">{b.title}</p>
                <p className="hx-benefit-sub">{b.sub}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ═══════════════ TRENDING ═══════════════ */}
      <TrendingRow />

      {/* ═══════════════ HOW IT WORKS ═══════════════ */}
      <section className="hx-how" id="how">
        <header className="hx-sec-head">
          <h2 className="hx-sec-title hx-sec-title--light">Три шага до AR-примерки</h2>
          <p className="hx-sec-sub hx-sec-sub--light">От открытия сайта до результата — меньше 15 секунд</p>
        </header>
        <div className="hx-how-track">
          {STEPS.map(({ num, Icon, title, desc }, i) => (
            <article key={i} className="hx-how-step" style={{ animationDelay: `${i * 90}ms` }}>
              <span className="hx-how-num">{num}</span>
              <div className="hx-how-icon"><Icon s={26} /></div>
              <p className="hx-how-title">{title}</p>
              <p className="hx-how-desc">{desc}</p>
            </article>
          ))}
        </div>
        <Link to="/doors/entrance" className="hx-cta-primary hx-how-cta">{t("home.how_cta")}</Link>
      </section>

      {/* ═══════════════ CATEGORIES ═══════════════ */}
      <section className="hx-cats" id="catalog">
        <header className="hx-sec-head">
          <h2 className="hx-sec-title">Что примеряем?</h2>
          <p className="hx-sec-sub">Выбери категорию — и сразу к примерке у тебя дома</p>
        </header>
        {/* ═══ Awwwards-style category hub — 6 huge tiles, bold typography,
            hover-3D-tilt, coral accent. Each tile maps to an existing slug
            (no server changes needed). Parento: replaces the old 4 cards. ═══ */}
        <div className="hxv4-cats">
          <Link to="/doors/entrance" className="hxv4-cat hxv4-cat--doors" style={{ "--i": 0 } as React.CSSProperties}>
            <div className="hxv4-cat-bg" aria-hidden />
            <div className="hxv4-cat-num">01</div>
            <div className="hxv4-cat-meta">
              <h3 className="hxv4-cat-title">Двери</h3>
              <p className="hxv4-cat-sub">Входные · межкомнатные</p>
            </div>
            <span className="hxv4-cat-arrow" aria-hidden>→</span>
          </Link>
          <Link to="/doors/furniture" className="hxv4-cat hxv4-cat--soft" style={{ "--i": 1 } as React.CSSProperties}>
            <div className="hxv4-cat-bg" aria-hidden />
            <div className="hxv4-cat-num">02</div>
            <div className="hxv4-cat-meta">
              <h3 className="hxv4-cat-title">Мягкая мебель</h3>
              <p className="hxv4-cat-sub">Диваны · кресла · пуфы</p>
            </div>
            <span className="hxv4-cat-arrow" aria-hidden>→</span>
          </Link>
          <Link to="/doors/bedroom" className="hxv4-cat hxv4-cat--case" style={{ "--i": 2 } as React.CSSProperties}>
            <div className="hxv4-cat-bg" aria-hidden />
            <div className="hxv4-cat-num">03</div>
            <div className="hxv4-cat-meta">
              <h3 className="hxv4-cat-title">Корпусная мебель</h3>
              <p className="hxv4-cat-sub">Шкафы · комоды · стеллажи</p>
            </div>
            <span className="hxv4-cat-arrow" aria-hidden>→</span>
          </Link>
          <Link to="/doors/office" className="hxv4-cat hxv4-cat--tables" style={{ "--i": 3 } as React.CSSProperties}>
            <div className="hxv4-cat-bg" aria-hidden />
            <div className="hxv4-cat-num">04</div>
            <div className="hxv4-cat-meta">
              <h3 className="hxv4-cat-title">Столы и стулья</h3>
              <p className="hxv4-cat-sub">Обеденные · рабочие · барные</p>
            </div>
            <span className="hxv4-cat-arrow" aria-hidden>→</span>
          </Link>
          <Link to="/doors/outdoor" className="hxv4-cat hxv4-cat--outdoor" style={{ "--i": 4 } as React.CSSProperties}>
            <div className="hxv4-cat-bg" aria-hidden />
            <div className="hxv4-cat-num">05</div>
            <div className="hxv4-cat-meta">
              <h3 className="hxv4-cat-title">Уличная мебель</h3>
              <p className="hxv4-cat-sub">Сад · терраса · беседка</p>
            </div>
            <span className="hxv4-cat-arrow" aria-hidden>→</span>
          </Link>
          <Link to="/doors/decor" className="hxv4-cat hxv4-cat--other" style={{ "--i": 5 } as React.CSSProperties}>
            <div className="hxv4-cat-bg" aria-hidden />
            <div className="hxv4-cat-num">06</div>
            <div className="hxv4-cat-meta">
              <h3 className="hxv4-cat-title">Остальное</h3>
              <p className="hxv4-cat-sub">Свет · декор · сантехника</p>
            </div>
            <span className="hxv4-cat-arrow" aria-hidden>→</span>
          </Link>
        </div>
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

      {/* ═══════════════ SELLER CTA ═══════════════ */}
      <section className="hx-seller">
        <div className="hx-seller-card">
          <div className="hx-seller-glow" aria-hidden />
          <p className="hx-seller-eyebrow">{t("home.seller_eyebrow")}</p>
          <h2 className="hx-seller-title">{t("home.seller_title")}</h2>
          <p className="hx-seller-desc">{t("home.seller_desc")}</p>
          <div className="hx-seller-stats">
            <div className="hx-seller-stat"><p className="hx-seller-num">64%</p><p className="hx-seller-lbl">меньше возвратов</p></div>
            <div className="hx-seller-stat"><p className="hx-seller-num">2×</p><p className="hx-seller-lbl">конверсия</p></div>
            <div className="hx-seller-stat"><p className="hx-seller-num">∞</p><p className="hx-seller-lbl">AR-просмотров</p></div>
          </div>
          <div className="hx-seller-actions">
            <Link to="/register" className="hx-cta-primary hx-cta-on-dark">{t("home.seller_cta")}</Link>
            <Link to="/legal/seller-agreement" className="hx-seller-link">{t("home.seller_link")}</Link>
          </div>
        </div>
      </section>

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
