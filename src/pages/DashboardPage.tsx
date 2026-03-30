import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";

export function DashboardPage() {
  const { user, logout, quota } = useSession();

  const stats = [
    { value: "1 240", label: "AR просмотров", sub: "+18% за неделю", color: "#0071e3" },
    { value: "12", label: "Продуктов", sub: "8 с 3D моделью", color: "#34c759" },
    { value: "3.2%", label: "Конверсия", sub: "↑ 0.4 пп", color: "#af52de" },
    { value: "24 600", label: "BYN продаж", sub: "за 30 дней", color: "#ff9500" },
  ];

  const recent = [
    { name: "Дверь Porta Prima 101", action: "AR просмотр", time: "5 мин назад", icon: "👁" },
    { name: "Межкомнатная Casaporte T4", action: "Добавлена в избранное", time: "2 ч назад", icon: "♡" },
    { name: "Входная Torex Delta", action: "Новая 3D модель", time: "вчера", icon: "✦" },
    { name: "Дверь Profildoors X1", action: "AR просмотр", time: "вчера", icon: "👁" },
  ];

  return (
    <div className="page dash-page">
      <header className="dash-header">
        <div>
          <p className="dash-greeting">Добрый день,</p>
          <p className="dash-name">{user?.email.split("@")[0] ?? "Продавец"}</p>
        </div>
        <div className="dash-header-actions">
          <Link to="/settings" className="icon-btn" aria-label="Настройки">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
              <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
            </svg>
          </Link>
          <button className="icon-btn" onClick={logout} aria-label="Выйти">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </button>
        </div>
      </header>

      <main className="dash-body">
        {/* Stats grid */}
        <section className="dash-section">
          <h2 className="dash-section-title">Обзор</h2>
          <div className="dash-stats">
            {stats.map((s, i) => (
              <div key={i} className="dash-stat-card">
                <div className="dash-stat-dot" style={{ background: s.color }} />
                <p className="dash-stat-value">{s.value}</p>
                <p className="dash-stat-label">{s.label}</p>
                <p className="dash-stat-sub">{s.sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Quick actions */}
        <section className="dash-section">
          <h2 className="dash-section-title">Быстрые действия</h2>
          <div className="dash-actions">
            <Link to="/add-product" className="dash-action-card dash-action-primary">
              <div className="dash-action-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </div>
              <p className="dash-action-label">Добавить продукт</p>
              <p className="dash-action-sub">Фото → 3D за 2 мин</p>
            </Link>
            <Link to="/analytics" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(52,199,89,.12)", color: "#34c759" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              </div>
              <p className="dash-action-label">Аналитика</p>
              <p className="dash-action-sub">Просмотры, конверсия</p>
            </Link>
            <Link to="/doors/entrance" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(175,82,222,.12)", color: "#af52de" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="2" width="18" height="20" rx="2" /><path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
                </svg>
              </div>
              <p className="dash-action-label">Каталог</p>
              <p className="dash-action-sub">Все двери в AR</p>
            </Link>
            <Link to="/billing" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(255,149,0,.12)", color: "#ff9500" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
                </svg>
              </div>
              <p className="dash-action-label">Тариф</p>
              <p className="dash-action-sub">{quota?.plan === "pro" ? "Pro активен" : "Free план"}</p>
            </Link>
          </div>
        </section>

        {/* Recent activity */}
        <section className="dash-section">
          <h2 className="dash-section-title">Активность</h2>
          <div className="dash-activity">
            {recent.map((item, i) => (
              <div key={i} className="dash-activity-row">
                <div className="dash-activity-icon">{item.icon}</div>
                <div className="dash-activity-info">
                  <p className="dash-activity-name">{item.name}</p>
                  <p className="dash-activity-action">{item.action}</p>
                </div>
                <p className="dash-activity-time">{item.time}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
