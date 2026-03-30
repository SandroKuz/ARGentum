import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";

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
  { value: "64%", label: "меньше возвратов", sub: "по данным исследований AR в ритейле" },
  { value: "75%", label: "покупателей", sub: "ожидают AR перед покупкой в 2026 году" },
  { value: "2×", label: "выше конверсия", sub: "у продавцов с AR визуализацией" },
  { value: "<2с", label: "время загрузки", sub: "WebAR без установки приложения" },
];

export function HomePage() {
  const { user, logout } = useSession();

  return (
    <div className="home-v2">
      {/* ── HERO ───────────────────────────────────────────────── */}
      <section className="hero-section">
        {/* Nav */}
        <nav className="hero-nav">
          <span className="logo hero-logo">Design<span className="logo-accent">AR</span></span>
          <div className="hero-nav-actions">
            {user ? (
              <>
                <Link to="/dashboard" className="hero-nav-link">Дашборд</Link>
                <button className="hero-nav-link" onClick={logout}>Выйти</button>
              </>
            ) : (
              <>
                <Link to="/login" className="hero-nav-link">Войти</Link>
                <Link to="/register" className="hero-nav-pill">Начать</Link>
              </>
            )}
          </div>
        </nav>

        {/* Hero body */}
        <div className="hero-body">
          <p className="hero-eyebrow">WebAR · без приложений</p>
          <h1 className="hero-title">
            Примерьте дверь<br />в своей комнате
          </h1>
          <p className="hero-subtitle">
            AR прямо в браузере — укажите камерой на пол<br />и выберите дверь из каталога
          </p>
          <div className="hero-ctas">
            <Link to="/doors/entrance" className="btn-primary">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              Попробовать AR бесплатно
            </Link>
            <a href="#how-it-works" className="btn-ghost">
              Как это работает ↓
            </a>
          </div>
        </div>

        {/* Floating AR badge */}
        <div className="hero-ar-badge">
          <div className="hero-ar-dot" />
          <span>WebXR · работает на iPhone и Android</span>
        </div>
      </section>

      {/* ── STATS ──────────────────────────────────────────────── */}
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

      {/* ── CATEGORIES ─────────────────────────────────────────── */}
      <section className="cats-section">
        <div className="cats-header">
          <h2 className="section-title">Каталог дверей</h2>
          <p className="section-sub">Входные и межкомнатные с AR примеркой</p>
        </div>
        <div className="cats-grid">
          <Link to="/doors/entrance" className="cat-card cat-card-entrance">
            <div className="cat-card-content">
              <div className="cat-card-icon">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="2" width="18" height="20" rx="2" />
                  <path d="M9 22V2" />
                  <circle cx="15" cy="12" r="1" />
                </svg>
              </div>
              <h3 className="cat-card-title">Входные двери</h3>
              <p className="cat-card-desc">Стальные, утеплённые, с отделкой</p>
              <span className="cat-card-cta">Смотреть →</span>
            </div>
          </Link>

          <Link to="/doors/interior" className="cat-card cat-card-interior">
            <div className="cat-card-content">
              <div className="cat-card-icon">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="5" y="2" width="14" height="20" rx="1" />
                  <circle cx="15" cy="12" r="1" />
                </svg>
              </div>
              <h3 className="cat-card-title">Межкомнатные</h3>
              <p className="cat-card-desc">Массив, шпон, эмаль, экошпон</p>
              <span className="cat-card-cta">Смотреть →</span>
            </div>
          </Link>
        </div>
      </section>

      {/* ── PIPELINE ───────────────────────────────────────────── */}
      <section className="pipeline-section" id="how-it-works">
        <div className="pipeline-header">
          <h2 className="section-title section-title-dark">Как это работает</h2>
          <p className="section-sub section-sub-dark">От фото двери до AR в вашей комнате — за 2 минуты</p>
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

      {/* ── SELLER CTA ─────────────────────────────────────────── */}
      <section className="seller-section">
        <div className="seller-card">
          <p className="seller-eyebrow">Для продавцов</p>
          <h2 className="seller-title">Добавьте AR к своему каталогу</h2>
          <p className="seller-desc">
            Загрузите фото — AI создаст 3D модель. Покупатели сразу примерят вашу дверь у себя дома.
          </p>
          <div className="seller-actions">
            <Link to="/register" className="btn-primary">
              Зарегистрироваться
            </Link>
            <Link to="/legal/seller-agreement" className="seller-link">
              Условия для продавцов →
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────────────────── */}
      <footer className="home-footer-v2">
        <div className="footer-v2-top">
          <span className="logo">Design<span className="logo-accent">AR</span></span>
          <p className="footer-v2-tagline">AR без приложений, прямо в браузере</p>
        </div>
        <div className="footer-v2-links">
          <Link to="/legal/oferta">Оферта</Link>
          <Link to="/legal/privacy">Конфиденциальность</Link>
          <Link to="/legal/seller-agreement">Продавцам</Link>
        </div>
        <p className="footer-v2-copy">&copy; 2026 DesignAR.by — Минск, Беларусь</p>
      </footer>
    </div>
  );
}
