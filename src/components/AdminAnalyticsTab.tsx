/**
 * Вкладка «Аналитика» в /admin: платформенная воронка, источники, динамика,
 * топы товаров и продавцов. Только агрегаты, без данных покупателей.
 * Данные: GET /api/admin/analytics (см. routes/admin.ts).
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAdminAnalytics, type AdminAnalytics, type FunnelTotals } from "../lib/api";

type Period = "7d" | "30d" | "90d";
const PERIODS: { key: Period; label: string }[] = [
  { key: "7d", label: "7 дн." }, { key: "30d", label: "30 дн." }, { key: "90d", label: "90 дн." },
];
const STEPS: { key: keyof FunnelTotals; label: string }[] = [
  { key: "view", label: "Открыли товар" },
  { key: "ar_start", label: "Запустили AR" },
  { key: "placed", label: "Поставили в комнате" },
  { key: "inquiry", label: "Оставили заявку" },
];
const SOURCES: { key: "web" | "qr" | "embed"; label: string }[] = [
  { key: "web", label: "Сайт" }, { key: "qr", label: "QR-табличка" }, { key: "embed", label: "Виджет на чужом сайте" },
];

const nf = (n: number) => n.toLocaleString("ru-RU");
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");
const shortDay = (iso: string) => { const [, m, d] = iso.split("-"); return `${d}.${m}`; };

function Bars({ values, days, color, label }: { values: number[]; days: string[]; color: string; label: string }) {
  const max = Math.max(...values, 1);
  const total = values.reduce((a, b) => a + b, 0);
  const n = values.length;
  return (
    <figure className="adx-trend">
      <figcaption><span>{label}</span><b>{nf(total)}</b><small>максимум за день: {nf(Math.max(...values, 0))}</small></figcaption>
      <svg viewBox={`0 0 ${n * 10} 64`} preserveAspectRatio="none" role="img"
        aria-label={`${label} по дням: всего ${total}`} className="adx-trend-svg">
        <line x1="0" y1="63.5" x2={n * 10} y2="63.5" stroke="currentColor" strokeOpacity=".18" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {values.map((v, i) => {
          const h = v > 0 ? Math.max(2, (v / max) * 60) : 0;
          return <rect key={days[i]} x={i * 10 + 1} y={63 - h} width="8" height={h} rx="1.5" fill={color}><title>{`${shortDay(days[i])}: ${v}`}</title></rect>;
        })}
      </svg>
      <div className="adx-trend-axis"><span>{shortDay(days[0])}</span><span>{shortDay(days[n - 1])}</span></div>
    </figure>
  );
}

function Funnel({ f }: { f: FunnelTotals }) {
  const top = Math.max(f.view, 1);
  return (
    <ol className="adx-funnel">
      {STEPS.map((s, i) => (
        <li key={s.key}>
          <div className="adx-funnel-head">
            <span>{s.label}</span>
            <span className="adx-num">{nf(f[s.key])}{i > 0 && <small> · {pct(f[s.key], f[STEPS[i - 1].key])}</small>}</span>
          </div>
          <div className="adx-track"><span style={{ width: `${(f[s.key] / top) * 100}%` }} /></div>
        </li>
      ))}
    </ol>
  );
}

function Top({ title, rows, unit, hrefBase }: {
  title: string; unit: string; hrefBase?: string;
  rows: { id: number; name: string; sub: string; n: number }[];
}) {
  return (
    <section className="dash-card adx-card">
      <h3 className="adx-h3">{title}</h3>
      {rows.length === 0 ? <p className="adx-empty">За период данных нет</p> : (
        <ol className="adx-top">
          {rows.map((r, i) => (
            <li key={r.id}>
              <span className="adx-rank">{i + 1}</span>
              <span className="adx-top-name">
                {hrefBase ? <Link to={`${hrefBase}${r.id}`}>{r.name}</Link> : r.name}
                <small>{r.sub}</small>
              </span>
              <span className="adx-num">{nf(r.n)}<small> {unit}</small></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function AdminAnalyticsTab() {
  const [period, setPeriod] = useState<Period>("30d");
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setError(false);
    getAdminAnalytics(period)
      .then(d => { if (alive) setData(d); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [period]);

  return (
    <div className="adm-overview adx">
      <div className="adx-bar">
        <h2 className="adx-h2">Аналитика платформы</h2>
        <div className="adm-period-tabs" role="group" aria-label="Период">
          {PERIODS.map(p => (
            <button key={p.key} aria-pressed={p.key === period}
              className={`adm-period-tab ${p.key === period ? "adm-period-tab--active" : ""}`}
              onClick={() => setPeriod(p.key)}>{p.label}</button>
          ))}
        </div>
      </div>

      {error && <p className="adx-empty">Не удалось загрузить аналитику.</p>}
      {!data && !error && <div className="loading-spinner" style={{ margin: "40px auto" }} />}

      {data && (
        <>
          <div className="adx-kpis">
            <div className="adx-kpi"><b>{nf(data.active_sellers)}</b><span>продавцов с активными товарами</span></div>
            <div className="adx-kpi"><b>{nf(data.active_products)}</b><span>активных товаров</span></div>
            <div className="adx-kpi"><b>{nf(data.inquiries.total)}</b><span>заявок за период</span></div>
            <div className="adx-kpi">
              <b>{nf(data.inquiries.converted)}</b>
              <span>из них закрыто сделкой{data.inquiries.total > 0 ? ` (${pct(data.inquiries.converted, data.inquiries.total)})` : ""}</span>
            </div>
          </div>

          <section className="dash-card adx-card">
            <h3 className="adx-h3">Воронка</h3>
            <p className="adx-sub">За {data.days} дн. · уникальные посетители в день. Переход от предыдущего шага — после точки.</p>
            <Funnel f={data.totals} />
          </section>

          <section className="dash-card adx-card">
            <h3 className="adx-h3">По источникам</h3>
            <div className="adx-table-wrap" tabIndex={0} role="region" aria-label="Воронка по источникам">
              <table className="adx-table">
                <thead><tr><th scope="col">Источник</th><th scope="col">Просмотры</th><th scope="col">AR</th><th scope="col">В комнате</th><th scope="col">Заявки</th><th scope="col">Просмотр в AR</th></tr></thead>
                <tbody>
                  {SOURCES.map(s => {
                    const f = data.by_source[s.key];
                    return (
                      <tr key={s.key}>
                        <th scope="row">{s.label}</th>
                        <td>{nf(f.view)}</td><td>{nf(f.ar_start)}</td><td>{nf(f.placed)}</td><td>{nf(f.inquiry)}</td>
                        <td>{pct(f.ar_start, f.view)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="dash-card adx-card">
            <h3 className="adx-h3">Динамика по дням</h3>
            <div className="adx-trends">
              <Bars label="Просмотры" values={data.daily.map(d => d.view)} days={data.daily.map(d => d.day)} color="#8b93a7" />
              <Bars label="Запуски AR" values={data.daily.map(d => d.ar_start)} days={data.daily.map(d => d.day)} color="#ff8a7e" />
              <Bars label="Заявки" values={data.daily.map(d => d.inquiry)} days={data.daily.map(d => d.day)} color="#ffc2ba" />
            </div>
          </section>

          <div className="adx-tops">
            <Top title="Товары: запуски AR" unit="AR" hrefBase="/model/"
              rows={data.top.products_ar.map(r => ({ id: r.id, name: r.name, sub: r.seller_name, n: r.n }))} />
            <Top title="Товары: заявки" unit="зая." hrefBase="/model/"
              rows={data.top.products_inquiries.map(r => ({ id: r.id, name: r.name, sub: r.seller_name, n: r.n }))} />
            <Top title="Продавцы: запуски AR" unit="AR"
              rows={data.top.sellers_ar.map(r => ({ id: r.id, name: r.name, sub: `товаров: ${r.products}`, n: r.n }))} />
            <Top title="Продавцы: заявки" unit="зая."
              rows={data.top.sellers_inquiries.map(r => ({ id: r.id, name: r.name, sub: `товаров: ${r.products}`, n: r.n }))} />
          </div>
        </>
      )}
    </div>
  );
}
