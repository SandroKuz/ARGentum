import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";

export function HomePage() {
  const { user, logout } = useSession();

  return (
    <div className="page home">
      <header className="home-header">
        <span className="logo">Design<span className="logo-accent">AR</span></span>
        <div className="home-auth">
          {user ? (
            <>
              <span className="home-email">{user.email.split("@")[0]}</span>
              <button className="link-btn" onClick={logout}>Выйти</button>
            </>
          ) : (
            <Link to="/login" className="link-btn">Войти</Link>
          )}
        </div>
      </header>

      <main className="home-main">
        <h1 className="home-title">
          Примерьте дверь<br />в&nbsp;вашей комнате
        </h1>
        <p className="home-subtitle">AR без приложений — прямо в&nbsp;браузере</p>

        <div className="door-cards">
          <Link to="/doors/entrance" className="door-card">
            <div className="door-card-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="2" width="18" height="20" rx="2" />
                <path d="M9 22V2" />
                <circle cx="15" cy="12" r="1" />
              </svg>
            </div>
            <h2 className="door-card-title">Входные</h2>
            <p className="door-card-desc">Стальные, утеплённые, с&nbsp;отделкой</p>
          </Link>

          <Link to="/doors/interior" className="door-card">
            <div className="door-card-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="2" width="14" height="20" rx="1" />
                <circle cx="15" cy="12" r="1" />
              </svg>
            </div>
            <h2 className="door-card-title">Межкомнатные</h2>
            <p className="door-card-desc">Массив, шпон, эмаль, экошпон</p>
          </Link>
        </div>
      </main>

      <footer className="home-footer">
        <div className="footer-links">
          <Link to="/legal/oferta">Оферта</Link>
          <Link to="/legal/privacy">Конфиденциальность</Link>
          <Link to="/legal/seller-agreement">Для продавцов</Link>
        </div>
        <p className="footer-copy">&copy; 2026 DesignAR.by</p>
      </footer>
    </div>
  );
}
