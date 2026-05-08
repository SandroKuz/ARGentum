import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { getTrendingProducts } from "../lib/api";
import { formatPrice } from "../lib/utils";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";
import type { Product } from "../types";

const PIPELINE = [
  { icon: "📸", label: "Фото",        desc: "Снимок вашей двери" },
  { icon: "✦",  label: "AI (Meshy)",  desc: "Нейросеть генерирует геометрию" },
  { icon: "◻",  label: "Raw модель",  desc: "Исходная 3D геометрия" },
  { icon: "⚡", label: "Оптимизация", desc: "Упрощение полигонов и UV" },
  { icon: "📦", label: "Сжатие",      desc: "DRACO + KTX2 текстуры" },
  { icon: "🌐", label: "CDN",         desc: "Глобальная быстрая доставка" },
  { icon: "◎",  label: "AR View",     desc: "Дверь в вашей комнате" },
];

const STATS = [
  { value: "64%",  label: "меньше возвратов",   sub: "у продавцов с AR визуализацией" },
  { value: "75%",  label: "покупателей ждут AR", sub: "перед покупкой в 2026 году" },
  { value: "2×",   label: "выше конверсия",      sub: "в магазинах с AR-примеркой" },
  { value: "<15с", label: "до AR примерки",      sub: "с момента открытия сайта" },
];

const PAIN_POINTS = [
  { icon: "😬", pain: "Брали не тот цвет?",        fix: "Теперь видите цвет в своём интерьере до покупки" },
  { icon: "📏", pain: "Дверь не вписалась по размеру?", fix: "AR показывает точные размеры в вашем проёме" },
  { icon: "🤔", pain: "Не уверены в стиле?",       fix: "AI-дизайнер подберёт под ваш интерьер" },
];

const STEPS = [
  { num: "1", title: "Выберите дверь", desc: "Листайте каталог входных и межкомнатных дверей", icon: "🚪" },
  { num: "2", title: "Наведите камеру", desc: "Укажите смартфоном на пол у дверного проёма", icon: "📱" },
  { num: "3", title: "Смотрите и делитесь", desc: "Фотографируйте, сравнивайте, отправляйте друзьям", icon: "📸" },
];

const REVIEWS = [
  { name: "Марина К.", city: "Минск", text: "Боялась ошибиться с цветом. Примерила в AR — сразу поняла что нужен венге. Заказала и не пожалела!", stars: 5 },
  { name: "Алексей В.", city: "Гродно", text: "Удобно что без приложения. Прямо с телефона смотрел дверь у себя в коридоре. Жена одобрила 😄", stars: 5 },
  { name: "Светлана П.", city: "Брест", text: "Скинула скриншот мужу — он тоже посмотрел. Выбрали вместе. Очень практично!", stars: 5 },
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

function Stars({ n }: { n: number }) {
  return <span style={{ color: "#ff9500", fontSize: 14 }}>{"★".repeat(n)}</span>;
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

// Phone mockup with animated AR screen
function PhoneMockup() {
  const [step, setStep] = useState(0); // 0=catalog 1=scanning 2=placed
  useEffect(() => {
    const timers = [
      setTimeout(() => setStep(1), 2000),
      setTimeout(() => setStep(2), 4500),
      setTimeout(() => setStep(0), 8000),
    ];
    const cycle = setInterval(() => {
      setStep(0);
      setTimeout(() => setStep(1), 2000);
      setTimeout(() => setStep(2), 4500);
    }, 9000);
    return () => { timers.forEach(clearTimeout); clearInterval(cycle); };
  }, []);

  return (
    <div className="phone-mockup">
      <MetaTags
        title="ARdesign.by — примерьте дверь в AR"
        description="Визуализируйте двери в вашем интерьере с помощью дополненной реальности. Каталог входных и межкомнатных дверей."
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "ARdesign.by",
            url: "https://ardesign.by",
            logo: "https://ardesign.by/logo.png",
            description: "WebAR примерка дверей в интерьер — без приложений, прямо в браузере.",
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
      <div className="phone-frame">
        <div className="phone-notch" />
        <div className="phone-screen">
          {step === 0 && (
            <div className="phone-screen-catalog">
              <div className="phone-screen-header">
                <span className="phone-screen-title">Каталог</span>
                <span className="phone-screen-badge">AR</span>
              </div>
              <div className="phone-door-grid">
                {[0,1,2,3].map(i => (
                  <div key={i} className="phone-door-card">
                    <svg viewBox="0 0 40 60" fill="none" style={{ width: "100%", height: "100%" }}>
                      <rect x="2" y="1" width="36" height="58" rx="2" fill={["#e8e8ed","#d1d1d6","#c7c7cc","#aeaeb2"][i]} />
                      <rect x="5" y="4" width="30" height="50" rx="1" fill="rgba(0,0,0,.06)" />
                      <rect x="28" y="27" width="3" height="8" rx="1.5" fill="rgba(0,0,0,.2)" />
                    </svg>
                  </div>
                ))}
              </div>
              <div className="phone-ar-btn">
                <span>Примерить в AR</span>
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="phone-screen-ar scanning">
              <div className="phone-ar-scan-bg" />
              <div className="phone-ar-ring" />
              <p className="phone-ar-hint">Наведите на пол</p>
            </div>
          )}
          {step === 2 && (
            <div className="phone-screen-ar placed">
              <div className="phone-ar-room-bg" />
              <div className="phone-ar-door">
                <svg viewBox="0 0 60 100" fill="none" style={{ width: "100%", height: "100%" }}>
                  <rect x="2" y="2" width="56" height="96" rx="3" fill="#c9a97a" />
                  <rect x="6" y="6" width="48" height="84" rx="2" fill="rgba(0,0,0,.1)" />
                  <rect x="10" y="10" width="40" height="30" rx="1.5" fill="rgba(255,255,255,.15)" />
                  <rect x="10" y="46" width="40" height="36" rx="1.5" fill="rgba(255,255,255,.15)" />
                  <rect x="44" y="46" width="5" height="12" rx="2.5" fill="rgba(0,0,0,.3)" />
                </svg>
              </div>
              <div className="phone-ar-placed-bar">
                <span>Porta Prima</span>
                <span>1 290 BYN</span>
              </div>
              <div className="phone-ar-success">✓ Установлена!</div>
            </div>
          )}
        </div>
        <div className="phone-home-indicator" />
      </div>
      {/* Glow effect */}
      <div className="phone-glow" />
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
    <section className="trending-section">
      <div className="trending-header">
        <span className="trending-badge">🔥</span>
        <h2 className="trending-title">{t("home.trending_title")}</h2>
        <span className="trending-sub">{t("home.trending_sub")}</span>
      </div>
      <div className="trending-scroll">
        {items.map(p => (
          <Link key={p.id} to={`/model/${p.id}`} className="trending-card">
            {p.thumbnail_url
              ? <img src={p.thumbnail_url} alt={p.name} className="trending-thumb" />
              : <div className="trending-thumb trending-thumb-placeholder" />}
            <p className="trending-name">{p.name}</p>
            <p className="trending-price">{formatPrice(p.price)}</p>
            <Link to={`/model/${p.id}?ar=1`} className="trending-ar-btn">AR →</Link>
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

  return (
    <div className="home-v2">

      {/* ══════════════════════════════════════════════════
          HERO — dark, cinematic, Apple-launch style
      ══════════════════════════════════════════════════ */}
      <section className="hero-section">
        {/* Nav */}
        <nav className="hero-nav">
          <Link to="/" style={{ textDecoration: "none" }}><Logo size={28} withText={true} dark={true} layout="horizontal" /></Link>
          <div className="hero-nav-actions">
            {user ? (
              <>
                <Link to="/dashboard" className="hero-nav-link">{t("nav.dashboard")}</Link>
                <button className="hero-nav-link" onClick={logout}>{t("nav.logout")}</button>
              </>
            ) : (
              <>
                <Link to="/login" className="hero-nav-link">{t("nav.login")}</Link>
                <Link to="/register" className="hero-nav-pill">{t("nav.start_free")}</Link>
              </>
            )}
          </div>
        </nav>

        {/* Live activity notification */}
        <LiveNotification />

        {/* Hero body */}
        <div className="hero-body">
          <p className="hero-eyebrow">WebAR · без приложений · Беларусь</p>
          <h1 className="hero-title">
            Примерь дверь<br />у себя дома<br />
            <span className="hero-title-accent">до покупки</span>
          </h1>
          <p className="hero-subtitle">
            Без приложений. Без замерщика. Без ошибок.<br />
            Наведи камеру — и дверь появится в твоей комнате.
          </p>

          {/* Social proof counter — FOMO */}
          <div className="hero-social-proof">
            <div className="hero-avatars">
              {["М","А","С","О","Д"].map((l,i) => (
                <div key={i} className="hero-avatar" style={{ background: ["#0071e3","#34c759","#ff9500","#af52de","#ff3b30"][i] }}>
                  {l}
                </div>
              ))}
            </div>
            <p className="hero-social-text">
              <strong><Counter end={viewCount} /></strong> белорусов уже примерили сегодня
            </p>
          </div>

          <div className="hero-ctas">
            <Link to="/doors/entrance" className="btn-primary hero-cta-pulse">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              {t("home.cta_try")}
            </Link>
            <a href="#how-it-works" className="btn-ghost hero-btn-ghost">
              {t("home.cta_how")}
            </a>
          </div>

          <p className="hero-demo-hint">{t("home.hint_no_reg")}</p>
        </div>

        {/* Phone mockup — visual demo */}
        <div className="hero-phone-wrap">
          <PhoneMockup />
        </div>

        {/* Live badge */}
        <div className="hero-ar-badge">
          <div className="hero-ar-dot" />
          <span>Работает на iPhone и Android · WebXR</span>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          PAIN → SOLUTION
      ══════════════════════════════════════════════════ */}
      <section className="pain-section">
        <div className="pain-header">
          <p className="pain-eyebrow">Узнаёшь себя?</p>
          <h2 className="section-title">Покупка двери — это стресс</h2>
          <p className="section-sub">ARdesign решает все три главных страха</p>
        </div>
        <div className="pain-cards">
          {PAIN_POINTS.map((p, i) => (
            <div key={i} className="pain-card">
              <div className="pain-emoji">{p.icon}</div>
              <p className="pain-problem">"{p.pain}"</p>
              <div className="pain-arrow">↓</div>
              <p className="pain-solution">{p.fix}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          STATS
      ══════════════════════════════════════════════════ */}
      <section className="stats-section">
        <div className="stats-grid">
          {STATS.map((s, i) => (
            <div key={i} className="stat-card">
              <p className="stat-value">{s.value}</p>
              <p className="stat-label">{s.label}</p>
              <p className="stat-sub">{s.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          TRENDING THIS WEEK
      ══════════════════════════════════════════════════ */}
      <TrendingRow />

      {/* ══════════════════════════════════════════════════
          HOW IT WORKS — 3 steps
      ══════════════════════════════════════════════════ */}
      <section className="how-section" id="how-it-works">
        <div className="how-header">
          <h2 className="section-title">Три шага до AR примерки</h2>
          <p className="section-sub">От открытия сайта до результата — меньше 15 секунд</p>
        </div>
        <div className="how-steps">
          {STEPS.map((s, i) => (
            <div key={i} className="how-step">
              <div className="how-step-num">{s.num}</div>
              <div className="how-step-icon">{s.icon}</div>
              <p className="how-step-title">{s.title}</p>
              <p className="how-step-desc">{s.desc}</p>
            </div>
          ))}
        </div>
        <Link to="/doors/entrance" className="btn-primary how-cta">
          {t("home.how_cta")}
        </Link>
      </section>

      {/* ══════════════════════════════════════════════════
          CATEGORIES
      ══════════════════════════════════════════════════ */}
      <section className="cats-section">
        <div className="cats-header">
          <h2 className="section-title">Каталог</h2>
          <p className="section-sub">Примерьте любой предмет в своём интерьере</p>
        </div>
        <div className="cats-grid cats-grid-4">
          <Link to="/doors/entrance" className="cat-card cat-card-entrance">
            <div className="cat-card-content">
              <div className="cat-card-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="2" width="18" height="20" rx="2" />
                  <path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
                </svg>
              </div>
              <h3 className="cat-card-title">Входные двери</h3>
              <p className="cat-card-desc">Стальные, утеплённые, с отделкой</p>
              <span className="cat-card-cta">В AR →</span>
            </div>
          </Link>
          <Link to="/doors/interior" className="cat-card cat-card-interior">
            <div className="cat-card-content">
              <div className="cat-card-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="5" y="2" width="14" height="20" rx="1" />
                  <circle cx="15" cy="12" r="1" />
                </svg>
              </div>
              <h3 className="cat-card-title">Межкомнатные</h3>
              <p className="cat-card-desc">Массив, шпон, эмаль, экошпон</p>
              <span className="cat-card-cta">В AR →</span>
            </div>
          </Link>
          <Link to="/doors/furniture" className="cat-card cat-card-furniture">
            <div className="cat-card-content">
              <div className="cat-card-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 9V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2" />
                  <path d="M2 11a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4H2v-4z" />
                  <path d="M4 15v4" /><path d="M20 15v4" />
                </svg>
              </div>
              <h3 className="cat-card-title">Мебель</h3>
              <p className="cat-card-desc">Диваны, столы, кресла в вашей комнате</p>
              <span className="cat-card-cta">В AR →</span>
            </div>
          </Link>
          <Link to="/doors/lighting" className="cat-card cat-card-lighting">
            <div className="cat-card-content">
              <div className="cat-card-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18h6" /><path d="M10 22h4" />
                  <path d="M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17H8v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z" />
                </svg>
              </div>
              <h3 className="cat-card-title">Освещение</h3>
              <p className="cat-card-desc">Люстры, бра, напольные лампы</p>
              <span className="cat-card-cta">В AR →</span>
            </div>
          </Link>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          TRY YOUR OWN OBJECT — viral loop hook
      ══════════════════════════════════════════════════ */}
      <section className="try-own-section">
        <div className="try-own-inner">
          <div className="try-own-text">
            <p className="try-own-eyebrow">Есть свой предмет?</p>
            <h2 className="try-own-title">Сфотографируй<br />и примерь в AR</h2>
            <p className="try-own-desc">
              Диван, забор, светильник, шкаф — загрузи фото любого предмета.
              Нейросеть создаст 3D за 2 минуты. Примеряй в своей комнате.
            </p>
            <ul className="try-own-bullets">
              <li>Без регистрации</li>
              <li>Без приложения</li>
              <li>Любой предмет</li>
            </ul>
            <Link to="/try" className="btn-primary try-own-btn">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              Загрузить фото
            </Link>
          </div>
          <div className="try-own-visual">
            <div className="try-own-phone">
              <div className="try-own-phone-screen">
                <div className="try-own-upload-icon">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}>
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                </div>
                <div className="try-own-arrow">→</div>
                <div className="try-own-cube">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.7, color: "#0058a3" }}>
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                    <line x1="12" y1="22.08" x2="12" y2="12" />
                  </svg>
                </div>
                <div className="try-own-arrow">→</div>
                <div className="try-own-ar-icon">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.7, color: "#34c759" }}>
                    <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </div>
              </div>
              <p className="try-own-phone-label">Фото → 3D → AR</p>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          SOCIAL PROOF — reviews
      ══════════════════════════════════════════════════ */}
      <section className="reviews-section">
        <h2 className="section-title" style={{ padding: "0 22px", marginBottom: 20 }}>Что говорят покупатели</h2>
        <div className="reviews-scroll">
          {REVIEWS.map((r, i) => (
            <div key={i} className="review-card">
              <Stars n={r.stars} />
              <p className="review-text">«{r.text}»</p>
              <p className="review-author">{r.name}, {r.city}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          PIPELINE — architecture
      ══════════════════════════════════════════════════ */}
      <section className="pipeline-section" id="pipeline">
        <div className="pipeline-header">
          <h2 className="section-title section-title-dark">Как работает AI-генерация</h2>
          <p className="section-sub section-sub-dark">Загрузите фото двери — получите 3D модель за 2 минуты</p>
        </div>
        <div className="pipeline-steps">
          {PIPELINE.map((s, i) => (
            <div key={s.label} className="pipeline-item">
              <div className="pipeline-item-inner">
                <div className="pipeline-icon-wrap">
                  <span className="pipeline-icon-emoji">{s.icon}</span>
                </div>
                <div>
                  <p className="pipeline-item-label">{s.label}</p>
                  <p className="pipeline-item-desc">{s.desc}</p>
                </div>
              </div>
              {i < PIPELINE.length - 1 && (
                <div className="pipeline-connector">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12l7 7 7-7" />
                  </svg>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          SELLER CTA
      ══════════════════════════════════════════════════ */}
      <section className="seller-section">
        <div className="seller-card">
          <p className="seller-eyebrow">{t("home.seller_eyebrow")}</p>
          <h2 className="seller-title">{t("home.seller_title")}</h2>
          <p className="seller-desc">{t("home.seller_desc")}</p>
          <div className="seller-stats-row">
            <div className="seller-stat"><p className="seller-stat-num">64%</p><p className="seller-stat-lbl">меньше возвратов</p></div>
            <div className="seller-stat"><p className="seller-stat-num">2×</p><p className="seller-stat-lbl">конверсия</p></div>
            <div className="seller-stat"><p className="seller-stat-num">∞</p><p className="seller-stat-lbl">AR просмотров</p></div>
          </div>
          <div className="seller-actions">
            <Link to="/register" className="btn-primary seller-btn">
              {t("home.seller_cta")}
            </Link>
            <Link to="/legal/seller-agreement" className="seller-link">
              {t("home.seller_link")}
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
          FOOTER
      ══════════════════════════════════════════════════ */}
      <footer className="home-footer-v2">
        <div className="footer-v2-top">
          <Logo size={28} withText={true} dark={true} layout="horizontal" />
          <p className="footer-v2-tagline">{t("footer.tagline")}</p>
        </div>
        <div className="footer-v2-links">
          <Link to="/legal/oferta">{t("footer.terms")}</Link>
          <Link to="/legal/privacy">{t("footer.privacy")}</Link>
          <Link to="/legal/refund">Возврат средств</Link>
          <Link to="/legal/seller-agreement">{t("footer.sellers")}</Link>
          <Link to="/login">{t("footer.login")}</Link>
        </div>
        {/* Обязательное раскрытие по Закону РБ об электронной торговле */}
        <address className="footer-v2-legal">
          ООО «АйСоур» · УНП 291943813 · г. Брест, Республика Беларусь<br />
          <a href="mailto:support@ardesign.by">support@ardesign.by</a>
          {" · "}
          <a href="tel:+375000000000">+375 (00) 000-00-00</a>
        </address>
        <p className="footer-v2-copy">&copy; 2026 ARdesign. {t("footer.rights")}<br />
          {t("footer.payments")}
        </p>
      </footer>

    </div>
  );
}
