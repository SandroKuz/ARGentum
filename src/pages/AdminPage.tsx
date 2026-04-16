/**
 * AdminPage — product moderation + platform stats for admin role.
 * Route: /admin (auth-guarded, admin role only)
 */
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { Logo } from "../components/Logo";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch } from "../lib/api";

interface AdminProduct {
  id: number;
  name: string;
  description: string;
  category: "entrance" | "interior";
  price: number;
  seller_id: number;
  seller_email?: string;
  is_active: number;
  model_url: string;
  created_at: string;
}

interface AdminStats {
  total_products: number;
  active_products: number;
  total_users: number;
  sellers: number;
  ar_views_today: number;
  reviews_total: number;
}

interface AuditEntry {
  id: number;
  user_id: number | null;
  action: string;
  target: string | null;
  ip: string | null;
  created_at: string;
}

interface CacheStats {
  catalog: { size: number; capacity: number; hits: number; misses: number };
  feed:    { size: number; capacity: number; hits: number; misses: number };
}

interface SecurityData {
  blocked_ips: { ip: string; block_count: number; last_seen: string }[];
  fail_clusters: { ip: string; fail_count: number; last_seen: string }[];
  total_fails_24h: number;
  total_blocks_24h: number;
}

interface ArInsight {
  id: number; insight_type: string; title: string; description: string;
  priority: "high" | "medium" | "low"; source_app: string | null; created_at: string;
}

function StatCard({ label, value, sub, color = "var(--accent,#0071e3)" }: {
  label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="admin-stat-card">
      <p className="admin-stat-val" style={{ color }}>{value}</p>
      <p className="admin-stat-label">{label}</p>
      {sub && <p className="admin-stat-sub">{sub}</p>}
    </div>
  );
}

function CategoryBadge({ cat }: { cat: string }) {
  const labels: Record<string, string> = {
    entrance: "Входная", interior: "Межкомнатная", furniture: "Мебель", lighting: "Освещение",
  };
  return (
    <span className={`admin-cat-badge admin-cat-${cat}`}>
      {labels[cat] ?? cat}
    </span>
  );
}

function HitRate({ hits, misses }: { hits: number; misses: number }) {
  const total = hits + misses;
  const rate = total ? Math.round((hits / total) * 100) : 0;
  return (
    <span style={{ color: rate > 70 ? "#34c759" : rate > 40 ? "#ff9500" : "#ff3b30", fontWeight: 600 }}>
      {rate}%
    </span>
  );
}

export function AdminPage() {
  const { user, loading } = useSession();
  const navigate = useNavigate();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [stats, setStats]   = useState<AdminStats | null>(null);
  const [audit, setAudit]   = useState<AuditEntry[]>([]);
  const [cache, setCache]   = useState<CacheStats | null>(null);
  const [security, setSecurity] = useState<SecurityData | null>(null);
  const [arInsights, setArInsights] = useState<ArInsight[] | null>(null);
  const [scoutRunning, setScoutRunning] = useState(false);
  const [tab, setTab] = useState<"products" | "stats" | "audit" | "cache" | "security" | "scout">("products");
  const [filter, setFilter] = useState<"all" | "active" | "hidden">("all");
  const [search, setSearch] = useState("");
  const [auditAction, setAuditAction] = useState("");
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!loading && (!user || user.role !== "admin")) {
      navigate("/", { replace: true });
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    Promise.all([
      apiFetch<{ products: AdminProduct[] }>("/api/admin/products"),
      apiFetch<AdminStats>("/api/admin/stats"),
    ]).then(([prods, st]) => {
      setProducts(prods.products || []);
      setStats(st);
      setFetching(false);
    }).catch(() => setFetching(false));
  }, [user]);

  // Lazy-load audit log when tab is opened
  useEffect(() => {
    if (tab !== "audit" || audit.length) return;
    const qs = auditAction ? `?action=${encodeURIComponent(auditAction)}&limit=200` : "?limit=200";
    apiFetch<AuditEntry[]>(`/api/admin/audit${qs}`)
      .then(rows => setAudit(rows))
      .catch(() => toast.error("Ошибка загрузки лога", "❌"));
  }, [tab, auditAction]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lazy-load cache stats when tab is opened
  useEffect(() => {
    if (tab !== "cache") return;
    apiFetch<CacheStats>("/api/admin/cache-stats")
      .then(data => setCache(data))
      .catch(() => toast.error("Ошибка загрузки кэша", "❌"));
  }, [tab]);

  // Lazy-load security data when tab is opened
  useEffect(() => {
    if (tab !== "security") return;
    apiFetch<SecurityData>("/api/admin/security")
      .then(data => setSecurity(data))
      .catch(() => toast.error("Ошибка загрузки данных безопасности", "❌"));
  }, [tab]);

  // Lazy-load AR Scout insights
  useEffect(() => {
    if (tab !== "scout") return;
    apiFetch<ArInsight[]>("/api/admin/ar-scout")
      .then(data => setArInsights(data))
      .catch(() => toast.error("Ошибка загрузки AR Scout", "❌"));
  }, [tab]);

  const runArScout = async () => {
    setScoutRunning(true);
    try {
      await apiFetch("/api/admin/ar-scout/run", { method: "POST" });
      const data = await apiFetch<ArInsight[]>("/api/admin/ar-scout");
      setArInsights(data);
      toast.success("AR Scout обновлён", "🔍");
    } catch {
      toast.error("Ошибка AR Scout", "❌");
    } finally {
      setScoutRunning(false);
    }
  };

  const toggleActive = async (id: number, current: number) => {
    try {
      await apiFetch(`/api/admin/products/${id}/toggle`, {
        method: "POST",
        body: JSON.stringify({ is_active: current ? 0 : 1 }),
      });
      setProducts(ps => ps.map(p => p.id === id ? { ...p, is_active: current ? 0 : 1 } : p));
      toast.success(current ? "Товар скрыт" : "Товар опубликован", current ? "🙈" : "✅");
    } catch {
      toast.error("Ошибка", "❌");
    }
  };

  const filtered = products
    .filter(p => filter === "all" ? true : filter === "active" ? p.is_active : !p.is_active)
    .filter(p => search ? p.name.toLowerCase().includes(search.toLowerCase()) : true);

  const refreshAudit = () => {
    setAudit([]);
    // trigger re-fetch by resetting state; useEffect picks it up
    setTimeout(() => {
      const qs = auditAction ? `?action=${encodeURIComponent(auditAction)}&limit=200` : "?limit=200";
      apiFetch<AuditEntry[]>(`/api/admin/audit${qs}`)
        .then(rows => setAudit(rows))
        .catch(() => {});
    }, 0);
  };

  if (loading || fetching) {
    return (
      <div className="page admin-page admin-loading">
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="page admin-page">
      <MetaTags title="Администрирование — ARdesign" description="Панель модерации товаров и статистики платформы" />
      {/* Header */}
      <header className="admin-header">
        <Link to="/" className="admin-logo"><Logo size={24} withText={true} dark={true} layout="horizontal" /></Link>
        <span className="admin-badge">Admin</span>
        <Link to="/dashboard" className="admin-header-link">Дашборд →</Link>
      </header>

      {/* Tabs */}
      <div className="admin-tabs">
        <button className={`admin-tab ${tab === "products" ? "admin-tab--active" : ""}`} onClick={() => setTab("products")}>
          Товары ({products.length})
        </button>
        <button className={`admin-tab ${tab === "stats" ? "admin-tab--active" : ""}`} onClick={() => setTab("stats")}>
          Статистика
        </button>
        <button className={`admin-tab ${tab === "audit" ? "admin-tab--active" : ""}`} onClick={() => setTab("audit")}>
          Лог действий
        </button>
        <button className={`admin-tab ${tab === "cache" ? "admin-tab--active" : ""}`} onClick={() => setTab("cache")}>
          Кэш
        </button>
        <button className={`admin-tab ${tab === "security" ? "admin-tab--active" : ""}`} onClick={() => setTab("security")}>
          🛡 Безопасность
        </button>
        <button className={`admin-tab ${tab === "scout" ? "admin-tab--active" : ""}`} onClick={() => setTab("scout")}>
          🔍 AR Scout
        </button>
      </div>

      {/* ── Stats tab ─────────────────────────────────────────────────────── */}
      {tab === "stats" && stats && (
        <div className="admin-stats-grid">
          <StatCard label="Всего товаров"        value={stats.total_products}  color="var(--accent,#0071e3)" />
          <StatCard label="Активных"              value={stats.active_products} color="#34c759" />
          <StatCard label="Пользователей"         value={stats.total_users}     color="var(--text,#1d1d1f)" />
          <StatCard label="Продавцов"             value={stats.sellers}         color="#af52de" />
          <StatCard label="AR просмотров сегодня" value={stats.ar_views_today}  color="#ff9500" sub="сессий" />
          <StatCard label="Отзывов"               value={stats.reviews_total}   color="#ff3b30" />
        </div>
      )}

      {/* ── Products tab ───────────────────────────────────────────────────── */}
      {tab === "products" && (
        <div className="admin-products">
          <div className="admin-controls">
            <input
              className="admin-search"
              placeholder="Поиск товара…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="admin-filter-tabs">
              {(["all", "active", "hidden"] as const).map(f => (
                <button
                  key={f}
                  className={`admin-filter-tab ${filter === f ? "admin-filter-tab--active" : ""}`}
                  onClick={() => setFilter(f)}
                >
                  {f === "all" ? "Все" : f === "active" ? "Активные" : "Скрытые"}
                </button>
              ))}
            </div>
          </div>

          <p className="admin-count">{filtered.length} товаров</p>

          <div className="admin-table">
            {filtered.map(p => (
              <div key={p.id} className={`admin-row ${!p.is_active ? "admin-row--hidden" : ""}`}>
                <div className="admin-row-main">
                  <div className="admin-row-info">
                    <Link to={`/model/${p.id}`} className="admin-row-name">{p.name}</Link>
                    <div className="admin-row-meta">
                      <CategoryBadge cat={p.category} />
                      <span className="admin-row-price">
                        {p.price > 0 ? `${p.price.toLocaleString("ru-RU")} BYN` : "Бесплатно"}
                      </span>
                      {p.seller_email && (
                        <span className="admin-row-seller">{p.seller_email}</span>
                      )}
                    </div>
                  </div>
                  <div className="admin-row-actions">
                    <span className={`admin-status ${p.is_active ? "admin-status--on" : "admin-status--off"}`}>
                      {p.is_active ? "● Активен" : "○ Скрыт"}
                    </span>
                    <button
                      className={`admin-toggle-btn ${p.is_active ? "admin-toggle-btn--hide" : "admin-toggle-btn--show"}`}
                      onClick={() => toggleActive(p.id, p.is_active)}
                    >
                      {p.is_active ? "Скрыть" : "Показать"}
                    </button>
                  </div>
                </div>
                <p className="admin-row-desc">{p.description}</p>
              </div>
            ))}

            {filtered.length === 0 && (
              <div className="admin-empty">
                <span style={{ fontSize: 32 }}>🔍</span>
                <p>Ничего не найдено</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Audit log tab ─────────────────────────────────────────────────── */}
      {tab === "audit" && (
        <div className="admin-audit">
          <div className="admin-audit-controls">
            <select
              className="admin-audit-filter"
              value={auditAction}
              onChange={e => { setAuditAction(e.target.value); setAudit([]); }}
            >
              <option value="">Все действия</option>
              <option value="login">login</option>
              <option value="login_fail">login_fail</option>
              <option value="register">register</option>
              <option value="logout">logout</option>
              <option value="plan_upgrade">plan_upgrade</option>
              <option value="role_change">role_change</option>
              <option value="account_delete">account_delete</option>
              <option value="ar_view">ar_view</option>
              <option value="ip_blocked">ip_blocked</option>
            </select>
            <button className="admin-audit-refresh" onClick={refreshAudit}>Обновить</button>
          </div>

          {audit.length === 0 ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : (
            <div className="admin-audit-table">
              <div className="admin-audit-head">
                <span>Время</span>
                <span>Действие</span>
                <span>User ID</span>
                <span>Цель</span>
                <span>IP</span>
              </div>
              {audit.map(e => (
                <div key={e.id} className={`admin-audit-row admin-audit-row--${e.action.replace("_", "-")}`}>
                  <span className="admin-audit-time">
                    {new Date(e.created_at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </span>
                  <span className="admin-audit-action">{e.action}</span>
                  <span className="admin-audit-uid">{e.user_id ?? "—"}</span>
                  <span className="admin-audit-target" title={e.target ?? ""}>{e.target ? e.target.slice(0, 40) : "—"}</span>
                  <span className="admin-audit-ip">{e.ip ?? "—"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Security tab ─────────────────────────────────────────────────── */}
      {tab === "security" && (
        <div className="admin-security">
          {!security ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : (
            <>
              <div className="admin-security-summary">
                <div className="admin-security-stat">
                  <p className="admin-security-val" style={{ color: security.total_blocks_24h > 0 ? "#ff3b30" : "#34c759" }}>
                    {security.total_blocks_24h}
                  </p>
                  <p className="admin-security-label">Блокировок за 24ч</p>
                </div>
                <div className="admin-security-stat">
                  <p className="admin-security-val" style={{ color: security.total_fails_24h > 10 ? "#ff9500" : "#34c759" }}>
                    {security.total_fails_24h}
                  </p>
                  <p className="admin-security-label">Неудач. входов за 24ч</p>
                </div>
              </div>

              {security.fail_clusters.length > 0 && (
                <div className="admin-security-section">
                  <h3 className="admin-security-title">⚠️ Подозрительные IP (≥3 неудачи за 1ч)</h3>
                  <div className="admin-audit-table">
                    <div className="admin-audit-head">
                      <span>IP</span><span>Неудачи</span><span>Последняя активность</span>
                    </div>
                    {security.fail_clusters.map(c => (
                      <div key={c.ip} className="admin-audit-row admin-audit-row--login-fail">
                        <span className="admin-audit-ip" style={{ fontWeight: 600 }}>{c.ip}</span>
                        <span className="admin-audit-action" style={{ color: "#ff3b30" }}>{c.fail_count}×</span>
                        <span className="admin-audit-time">
                          {new Date(c.last_seen).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {security.blocked_ips.length > 0 && (
                <div className="admin-security-section">
                  <h3 className="admin-security-title">🚫 Заблокированные IP (за 24ч)</h3>
                  <div className="admin-audit-table">
                    <div className="admin-audit-head">
                      <span>IP</span><span>Блокировок</span><span>Последний раз</span>
                    </div>
                    {security.blocked_ips.map(b => (
                      <div key={b.ip} className="admin-audit-row admin-audit-row--ip-blocked">
                        <span className="admin-audit-ip" style={{ fontWeight: 600 }}>{b.ip}</span>
                        <span className="admin-audit-action">{b.block_count}×</span>
                        <span className="admin-audit-time">
                          {new Date(b.last_seen).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {security.blocked_ips.length === 0 && security.fail_clusters.length === 0 && (
                <div className="admin-empty">
                  <span style={{ fontSize: 32 }}>✅</span>
                  <p>Угроз не обнаружено</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── AR Scout tab ──────────────────────────────────────────────────── */}
      {tab === "scout" && (
        <div className="admin-scout">
          <div className="admin-scout-header">
            <div>
              <p className="admin-scout-title">Мировой AR рынок — аналитика</p>
              <p className="admin-scout-sub">Gemini анализирует лучшие AR приложения и предлагает улучшения</p>
            </div>
            <button className="admin-scout-run-btn" onClick={runArScout} disabled={scoutRunning}>
              {scoutRunning ? "Анализ..." : "🔄 Обновить"}
            </button>
          </div>
          {arInsights === null ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : arInsights.length === 0 ? (
            <div className="admin-empty">
              <span style={{ fontSize: 32 }}>🔍</span>
              <p>Нажмите «Обновить» для запуска анализа</p>
            </div>
          ) : (
            <div className="admin-scout-list">
              {arInsights.map(ins => (
                <div key={ins.id} className={`admin-scout-card admin-scout-card--${ins.priority}`}>
                  <div className="admin-scout-card-header">
                    <span className={`admin-scout-badge admin-scout-badge--${ins.priority}`}>
                      {ins.priority === "high" ? "🔴 Высокий" : ins.priority === "medium" ? "🟡 Средний" : "🟢 Низкий"}
                    </span>
                    <span className="admin-scout-type">
                      {ins.insight_type === "improvement" ? "💡 Улучшение" : ins.insight_type === "trend" ? "📈 Тренд" : "⚠️ Предупреждение"}
                    </span>
                  </div>
                  <p className="admin-scout-card-title">{ins.title}</p>
                  <p className="admin-scout-card-desc">{ins.description}</p>
                  {ins.source_app && (
                    <p className="admin-scout-source">Источник: {ins.source_app}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Cache tab ─────────────────────────────────────────────────────── */}
      {tab === "cache" && (
        <div className="admin-cache">
          {!cache ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : (
            <div className="admin-cache-grid">
              {(["catalog", "feed"] as const).map(key => {
                const s = cache[key];
                return (
                  <div key={key} className="admin-cache-card">
                    <h3 className="admin-cache-title">{key === "catalog" ? "Catalog LRU" : "Feed LRU"}</h3>
                    <div className="admin-cache-rows">
                      <div className="admin-cache-row">
                        <span>Заполнение</span>
                        <strong>{s.size} / {s.capacity}</strong>
                      </div>
                      <div className="admin-cache-row">
                        <span>Hit rate</span>
                        <HitRate hits={s.hits} misses={s.misses} />
                      </div>
                      <div className="admin-cache-row">
                        <span>Hits</span>
                        <strong>{s.hits.toLocaleString("ru-RU")}</strong>
                      </div>
                      <div className="admin-cache-row">
                        <span>Misses</span>
                        <strong>{s.misses.toLocaleString("ru-RU")}</strong>
                      </div>
                    </div>
                    <div className="admin-cache-bar">
                      <div
                        className="admin-cache-bar-fill"
                        style={{ width: s.capacity ? `${Math.round((s.size / s.capacity) * 100)}%` : "0%" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
