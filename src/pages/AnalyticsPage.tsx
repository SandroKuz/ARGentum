import { Link } from "react-router-dom";

const PERIODS = ["7д", "30д", "90д", "Год"] as const;

// Sparkline component using inline SVG
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 120;
  const h = 40;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    return `${x},${y}`;
  });
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible" }}>
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Bar chart for AR views
function BarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value));
  return (
    <div className="bar-chart">
      {data.map((d, i) => (
        <div key={i} className="bar-col">
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ height: `${(d.value / max) * 100}%` }}
            />
          </div>
          <p className="bar-label">{d.label}</p>
        </div>
      ))}
    </div>
  );
}

export function AnalyticsPage() {
  const weeklyViews = [42, 58, 73, 51, 89, 104, 97];
  const conversionData = [
    { label: "Пн", value: 3.1 }, { label: "Вт", value: 2.8 },
    { label: "Ср", value: 4.2 }, { label: "Чт", value: 3.7 },
    { label: "Пт", value: 5.1 }, { label: "Сб", value: 6.4 },
    { label: "Вс", value: 4.9 },
  ];
  const topProducts = [
    { name: "Porta Prima 101 Венге", views: 234, conversion: "4.2%", trend: "+12%" },
    { name: "Casaporte T4 Белая", views: 187, conversion: "3.8%", trend: "+8%" },
    { name: "Torex Delta Антик", views: 156, conversion: "5.1%", trend: "+21%" },
    { name: "Profildoors X1 Дуб", views: 132, conversion: "2.9%", trend: "-3%" },
  ];

  return (
    <div className="page analytics-page">
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Аналитика</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body analytics-body">
        {/* Period selector */}
        <div className="period-tabs">
          {PERIODS.map((p, i) => (
            <button key={p} className={`period-tab ${i === 1 ? "active" : ""}`}>{p}</button>
          ))}
        </div>

        {/* Hero stats */}
        <div className="an-hero-stats">
          <div className="an-hero-stat">
            <p className="an-hero-value">1 240</p>
            <p className="an-hero-label">AR просмотров</p>
            <div className="an-trend positive">↑ 18%</div>
          </div>
          <div className="an-hero-divider" />
          <div className="an-hero-stat">
            <p className="an-hero-value">3.2%</p>
            <p className="an-hero-label">Конверсия</p>
            <div className="an-trend positive">↑ 0.4 пп</div>
          </div>
        </div>

        {/* AR Views chart */}
        <div className="an-card">
          <div className="an-card-header">
            <div>
              <p className="an-card-title">AR просмотры</p>
              <p className="an-card-sub">За последние 7 дней</p>
            </div>
            <Sparkline values={weeklyViews} color="#0071e3" />
          </div>
          <BarChart data={weeklyViews.map((v, i) => ({
            label: ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"][i],
            value: v,
          }))} />
        </div>

        {/* Conversion chart */}
        <div className="an-card">
          <div className="an-card-header">
            <div>
              <p className="an-card-title">Конверсия</p>
              <p className="an-card-sub">AR просмотр → интерес</p>
            </div>
            <Sparkline values={conversionData.map(d => d.value)} color="#34c759" />
          </div>
          <BarChart data={conversionData} />
        </div>

        {/* Top products */}
        <div className="an-card">
          <p className="an-card-title" style={{ marginBottom: 12 }}>Топ продуктов</p>
          {topProducts.map((p, i) => (
            <div key={i} className="an-product-row">
              <div className="an-product-rank">{i + 1}</div>
              <div className="an-product-info">
                <p className="an-product-name">{p.name}</p>
                <p className="an-product-sub">{p.views} просмотров · {p.conversion} конверсия</p>
              </div>
              <span className={`an-product-trend ${p.trend.startsWith("+") ? "positive" : "negative"}`}>
                {p.trend}
              </span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
