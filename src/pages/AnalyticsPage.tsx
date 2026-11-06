import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { getSellerAnalytics, type FunnelTotals } from "../lib/api";
import type { AnalyticsData } from "../lib/api";

const PERIODS = [
  { key: "7d" as const,  label: "7 дней" },
  { key: "30d" as const, label: "30 дней" },
  { key: "90d" as const, label: "90 дней" },
];

// Inline SVG bar chart
function BarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="bar-chart">
      {data.map((d, i) => (
        <div key={i} className="bar-col">
          <div className="bar-track">
            <div className="bar-fill" style={{ height: `${(d.value / max) * 100}%` }} />
          </div>
          <p className="bar-label">{d.label}</p>
        </div>
      ))}
    </div>
  );
}

// Sparkline SVG
function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 120; const h = 40;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    return `${x},${y}`;
  });
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible" }}>
      <polyline points={pts.join(" ")} fill="none" stroke={color}
        strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// Format date to short day label
function dayLabel(dateStr: string, totalDays: number): string {
  const d = new Date(dateStr);
  if (totalDays <= 7) return d.toLocaleDateString("ru-RU", { weekday: "short" }).slice(0, 2);
  if (totalDays <= 30) return `${d.getDate()}/${d.getMonth() + 1}`;
  return d.toLocaleDateString("ru-RU", { month: "short" });
}

export function AnalyticsPage() {
  useAuthGuard(["seller","admin"]);
  const [params] = useSearchParams();
  const backTo = params.get("from") === "admin" ? "/admin" : "/dashboard";
  const [period, setPeriod] = useState<"7d" | "30d" | "90d">("7d");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getSellerAnalytics(period)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [period]);

  // Build bar chart data from daily rows, sampling for readability
  const barData = (() => {
    if (!data?.daily.length) return [];
    const rows = data.daily;
    // For 90d, sample ~12 points; for 30d ~10; for 7d all
    const step = data.days >= 90 ? Math.ceil(rows.length / 12) :
                 data.days >= 30 ? Math.ceil(rows.length / 10) : 1;
    const sampled = rows.filter((_, i) => i % step === 0);
    return sampled.map(r => ({ label: dayLabel(r.day, data.days), value: r.views }));
  })();

  const trendStr = data
    ? `${data.trend >= 0 ? "↑" : "↓"} ${Math.abs(data.trend)}%`
    : "—";
  const trendPositive = (data?.trend ?? 0) >= 0;

  return (
    <div className="page analytics-page sr sr-cab">
      <MetaTags title="Аналитика — ARdesign" description="Статистика AR просмотров ваших товаров" />
      <header className="page-header">
        <Link to={backTo} className="back-btn" aria-label="Назад">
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
          {PERIODS.map(p => (
            <button key={p.key}
              className={`period-tab ${p.key === period ? "active" : ""}`}
              onClick={() => setPeriod(p.key)}
            >{p.label}</button>
          ))}
        </div>

        {loading && <div className="loading-spinner" style={{ margin: "40px auto" }} />}

        {/* Premium empty-state — admin или новый продавец без AR-просмотров.
            Раньше была чёрная пустая страница (юзер: «пустая страница»). */}
        {!loading && (!data || (data.total === 0 && !data.funnel?.all.view)) && (
          <div className="an-empty-hero">
            <div className="an-empty-icon" aria-hidden>
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3v18h18" /><path d="M18 9l-5 5-3-3-4 4" />
              </svg>
            </div>
            <h2 className="an-empty-h">Данных пока нет</h2>
            <p className="an-empty-p">
              Здесь появятся графики AR-просмотров, конверсия в заявки и топ-товары.
              Поделитесь рефералкой или QR-кодом — покупатели начнут заходить, и аналитика оживёт.
            </p>
            <Link to="/referrals" className="an-empty-cta">Создать реферальную ссылку →</Link>
          </div>
        )}

        {!loading && data && (data.total > 0 || !!data.funnel?.all.view) && (
          <>
            {/* Hero KPI grid — 3 stats on desktop */}
            <div className="an-kpi-grid">
              <div className="an-kpi-card">
                <p className="an-kpi-value">{data.total.toLocaleString("ru-RU")}</p>
                <p className="an-kpi-label">AR просмотров</p>
                <div className={`an-trend ${trendPositive ? "positive" : "negative"}`}>{trendStr}</div>
              </div>
              <div className="an-kpi-card">
                <p className="an-kpi-value">{data.by_product.length}</p>
                <p className="an-kpi-label">Активных товаров</p>
                <div className="an-trend positive">с AR</div>
              </div>
              <div className="an-kpi-card an-kpi-card--wide">
                <p className="an-kpi-label an-kpi-label--top">Тренд за период</p>
                <Sparkline values={data.daily.map(d => d.views)} color="#ff8a7e" />
                <p className="an-kpi-trend-label">{data.days} дней</p>
              </div>
            </div>

            {data.funnel && <FunnelCard all={data.funnel.all} qr={data.funnel.qr} days={data.days} />}

            {data.funnel_by_product && data.funnel_by_product.length > 0 && (
              <ProductFunnelTable rows={data.funnel_by_product} days={data.days} />
            )}

            {/* AR Views bar chart */}
            <div className="an-card">
              <div className="an-card-header">
                <div>
                  <p className="an-card-title">AR просмотры</p>
                  <p className="an-card-sub">За {data.days} дней</p>
                </div>
              </div>
              {barData.length > 0
                ? <BarChart data={barData} />
                : <p className="an-empty">Нет данных за период</p>
              }
            </div>

            {/* Top products */}
            <div className="an-card">
              <p className="an-card-title" style={{ marginBottom: 16 }}>Топ товаров</p>
              {data.by_product.length === 0 && (
                <p className="an-empty">Нет AR просмотров за период</p>
              )}
              {data.by_product.map((p, i) => (
                <div key={p.id} className="an-product-row">
                  <div className="an-product-rank">{i + 1}</div>
                  {p.thumbnail_url && (
                    <img src={p.thumbnail_url} alt={p.name} className="an-product-thumb" />
                  )}
                  <div className="an-product-info">
                    <p className="an-product-name">{p.name}</p>
                    <p className="an-product-sub">{p.views} AR просмотров</p>
                  </div>
                  <Link to={`/model/${p.id}`} className="an-product-link">→</Link>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

// ── Воронка AR ────────────────────────────────────────────────────────────
const FUNNEL_ROWS: { key: keyof FunnelTotals; label: string }[] = [
  { key: "view",     label: "Открыли товар" },
  { key: "ar_start", label: "Запустили AR" },
  { key: "placed",   label: "Поставили в комнате" },
  { key: "inquiry",  label: "Оставили заявку" },
];

// Совет по самому узкому переходу. Формулировки — гипотезы для проверки,
// без обещаний цифр (МАРТ).
const FUNNEL_TIPS: Record<string, string> = {
  ar_start: "Смотрят, но редко запускают примерку. Поставьте QR-табличку рядом с образцом в шоуруме и проверьте, что на фото товар виден целиком.",
  placed:   "Запускают AR, но не ставят предмет. Проверьте размеры в карточке и вес модели — тяжёлая модель долго грузится на мобильном интернете.",
  inquiry:  "Примеряют, но не пишут. Добавьте в карточку цену или срок поставки — покупателю проще решиться на заявку.",
};
const MIN_VIEWS_FOR_TIP = 20;

function pct(a: number, b: number): string {
  return b > 0 ? `${Math.round((a / b) * 100)}%` : "—";
}

// ── Воронка по товарам ────────────────────────────────────────────────────
type ProductFunnelRow = NonNullable<AnalyticsData["funnel_by_product"]>[number];

function Step({ v, prev }: { v: number; prev?: number }) {
  return (
    <td className="an-pf-num">
      <b>{v.toLocaleString("ru-RU")}</b>
      {prev !== undefined && <small>{pct(v, prev)}</small>}
    </td>
  );
}

function ProductFunnelTable({ rows, days }: { rows: ProductFunnelRow[]; days: number }) {
  return (
    <section className="an-card an-pf" aria-labelledby="an-pf-title">
      <p className="an-card-title" id="an-pf-title">Воронка по товарам</p>
      <p className="an-card-sub">За {days} дней · под числом — доля от предыдущего шага</p>
      <div className="an-pf-scroll" tabIndex={0} role="region" aria-label="Таблица воронки по товарам">
        <table className="an-pf-table">
          <thead>
            <tr>
              <th scope="col">Товар</th>
              <th scope="col">Просмотры</th>
              <th scope="col">AR</th>
              <th scope="col">В комнате</th>
              <th scope="col">Заявки</th>
              <th scope="col">Из просмотра в заявку</th>
              <th scope="col">Доля QR</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <th scope="row" className="an-pf-name">
                  <Link to={`/model/${r.id}`}>{r.name}</Link>
                </th>
                <td className="an-pf-num"><b>{r.all.view.toLocaleString("ru-RU")}</b></td>
                <Step v={r.all.ar_start} prev={r.all.view} />
                <Step v={r.all.placed} prev={r.all.ar_start} />
                <Step v={r.all.inquiry} prev={r.all.placed} />
                <td className="an-pf-num"><b>{pct(r.all.inquiry, r.all.view)}</b></td>
                <td className="an-pf-num">
                  <b>{pct(r.qr.view, r.all.view)}</b>
                  {r.qr.view > 0 && <small>{r.qr.view} из {r.all.view}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FunnelCard({ all, qr, days }: { all: FunnelTotals; qr: FunnelTotals; days: number }) {
  const top = Math.max(all.view, 1);
  // Самое узкое место — минимальная конверсия шага к предыдущему.
  let worst: keyof FunnelTotals | null = null;
  let worstRate = Infinity;
  for (let i = 1; i < FUNNEL_ROWS.length; i++) {
    const prev = all[FUNNEL_ROWS[i - 1].key], cur = all[FUNNEL_ROWS[i].key];
    if (prev > 0 && cur / prev < worstRate) { worstRate = cur / prev; worst = FUNNEL_ROWS[i].key; }
  }
  const enough = all.view >= MIN_VIEWS_FOR_TIP;
  return (
    <section className="an-card an-funnel" aria-labelledby="an-funnel-title">
      <div className="an-card-header">
        <div>
          <p className="an-card-title" id="an-funnel-title">Воронка AR</p>
          <p className="an-card-sub">За {days} дней · уникальные посетители в день</p>
        </div>
        {qr.view > 0 && <span className="an-funnel-legend"><i aria-hidden /> из них по QR</span>}
      </div>
      <ol className="an-funnel-list">
        {FUNNEL_ROWS.map((r, i) => {
          const v = all[r.key], q = qr[r.key];
          const prev = i > 0 ? all[FUNNEL_ROWS[i - 1].key] : 0;
          return (
            <li key={r.key} className="an-funnel-row">
              <div className="an-funnel-head">
                <span className="an-funnel-label">{r.label}</span>
                <span className="an-funnel-num">
                  {v.toLocaleString("ru-RU")}
                  {i > 0 && <small> · {pct(v, prev)}</small>}
                </span>
              </div>
              <div className="an-funnel-track" role="img"
                aria-label={`${r.label}: ${v}${q ? `, из них по QR ${q}` : ""}`}>
                <span className="an-funnel-bar" style={{ width: `${(v / top) * 100}%` }}>
                  {q > 0 && <span className="an-funnel-bar-qr" style={{ width: `${(q / Math.max(v, 1)) * 100}%` }} />}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      {qr.view >= 5 && all.view - qr.view >= 5 && (
        <p className="an-funnel-qr">
          По QR-табличке AR запускают <b>{pct(qr.ar_start, qr.view)}</b>, остальные посетители — <b>{pct(all.ar_start - qr.ar_start, all.view - qr.view)}</b>.
        </p>
      )}
      <p className="an-funnel-tip">
        {!enough
          ? `Советы появятся, когда наберётся от ${MIN_VIEWS_FOR_TIP} просмотров. Сейчас: ${all.view}.`
          : worst ? <><b>Узкое место — «{FUNNEL_ROWS.find(r => r.key === worst)!.label.toLowerCase()}».</b> {FUNNEL_TIPS[worst]}</> : null}
      </p>
    </section>
  );
}
