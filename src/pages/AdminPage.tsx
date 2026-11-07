/**
 * AdminPage — панель администратора ARdesign.
 * Маршрут: /admin (только для роли admin).
 *
 * Структура:
 *  - Топ-бар в стиле dash-page--luxe (charcoal + coral)
 *  - Таб «Обзор»: KPI-сетка, график активности, топ-продавцы, лента событий
 *  - Все прочие вкладки (Товары, Лог, Кэш, Безопасность, AR Scout, Health, Боли) сохранены
 */
import { useEffect, useState, Fragment } from "react";
import { UserCog, Plus, LayoutDashboard, Users, Package, Inbox, TrendingUp, BarChart3, Link2, Ticket, ScrollText, Telescope, ShieldCheck, HeartPulse, Zap, Bandage, Globe, Search, CircleCheck, CircleX, Star, ClipboardList, type LucideIcon } from "lucide-react";
import { AdminAnalyticsTab } from "../components/AdminAnalyticsTab";
import { Link, useNavigate } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { Logo } from "../components/Logo";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch, isApiError, adminApi, staffApi, getMe, type StaffMember, type AdminUser, type AdminInvite, type AdminAuditRow } from "../lib/api";
import {
  getAdminOverview,
  getAdminTimeline,
  getAdminTopSellers,
  getAdminRecent,
} from "../lib/api";
import type {
  AdminOverview,
  AdminTimelineRow,
  AdminTopSeller,
  AdminRecent,
} from "../lib/api";
import { CATEGORY_LABELS } from "../lib/categories";
import { PERMISSIONS, type Permission } from "../lib/permissions";
import { AdminProductEditor, type AdminEditableProduct } from "../components/AdminProductEditor";

/* ─── Типы для внутренних вкладок ─────────────────────────────────────── */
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
  blocked_ips:      { ip: string; block_count: number; last_seen: string }[];
  fail_clusters:    { ip: string; fail_count: number; last_seen: string }[];
  total_fails_24h:  number;
  total_blocks_24h: number;
}

interface ArInsight {
  id: number; insight_type: string; title: string; description: string;
  priority: "high" | "medium" | "low"; source_app: string | null; created_at: string;
}

interface HealthCheck  { name: string; ok: boolean; detail: string; }
interface HealthDeep   { status: "healthy" | "degraded"; checks: HealthCheck[]; ts: string; }

interface PainAnalysis {
  conversion_gap: { id: number; name: string; category: string; thumbnail_url: string | null; ar_views: number; review_count: number; avg_rating: number | null }[];
  low_rated:      { id: number; name: string; avg_rating: number; review_count: number }[];
  pain_summary:   string;
  one_star_count: number;
}

/* ─── Вспомогательные компоненты ──────────────────────────────────────── */

/** Карточка KPI в стиле dark-luxe (reuses .dash-kpi). Если onClick задан —
 *  карточка кликабельная (cursor:pointer + hover). Фидбек: «все кнопки
 *  должны быть активны — Пользователи / Продавцы / AR за 7 дн / Заявки». */
function KpiCard({
  label, value, sub, accent = false, onClick,
}: {
  label: string; value: string | number; sub?: string; accent?: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      className={`dash-kpi ${onClick ? "dash-kpi--clickable" : ""}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <p className="dash-kpi-label">{label}</p>
      <div className="dash-kpi-row">
        <p
          className="dash-kpi-value"
          style={accent ? { color: "var(--coral, #ff6f61)" } : undefined}
        >
          {value}
        </p>
      </div>
      {sub && <p className="dash-kpi-delta dash-kpi-delta-muted">{sub}</p>}
    </div>
  );
}

/** График ежедневной активности — вертикальные SVG-бары, одна серия (просмотры) */
function ActivityBarChart({ rows, days }: { rows: AdminTimelineRow[]; days: number }) {
  if (!rows.length) return null;

  // Для длинных периодов прореживаем до ~20 точек
  const step = days >= 60 ? Math.ceil(rows.length / 20) : days >= 30 ? Math.ceil(rows.length / 15) : 1;
  const sampled = rows.filter((_, i) => i % step === 0);
  const maxViews = Math.max(...sampled.map(r => r.ar_views), 1);

  const fmtDay = (dateStr: string) => {
    const d = new Date(dateStr);
    if (days <= 7) return d.toLocaleDateString("ru-RU", { weekday: "short" }).slice(0, 2);
    if (days <= 30) return `${d.getDate()}`;
    return d.toLocaleDateString("ru-RU", { month: "short" });
  };

  return (
    <div className="adm-bar-chart">
      {sampled.map((r, i) => (
        <div key={i} className="adm-bar-col" title={`${r.day}: ${r.ar_views} просмотров`}>
          <div className="adm-bar-track">
            <div
              className="adm-bar-fill"
              style={{ height: `${Math.max((r.ar_views / maxViews) * 100, r.ar_views > 0 ? 6 : 0)}%` }}
            />
          </div>
          {sampled.length <= 14 && (
            <p className="adm-bar-label">{fmtDay(r.day)}</p>
          )}
        </div>
      ))}
    </div>
  );
}

/** Значок категории товара */
function CategoryBadge({ cat }: { cat: string }) {
  return (
    <span className={`admin-cat-badge admin-cat-${cat}`}>
      {CATEGORY_LABELS[cat] ?? cat}
    </span>
  );
}

/** Hit-rate кэша с цветовой индикацией */
function HitRate({ hits, misses }: { hits: number; misses: number }) {
  const total = hits + misses;
  const rate  = total ? Math.round((hits / total) * 100) : 0;
  return (
    <span style={{ color: rate > 70 ? "#4ade80" : rate > 40 ? "#ff9500" : "#ff8a7e", fontWeight: 600 }}>
      {rate}%
    </span>
  );
}

/* ─── Главный компонент ────────────────────────────────────────────────── */

type Tab =
  | "overview"
  | "products"
  | "users"
  | "invites"
  | "analytics"
  | "audit"
  | "cache"
  | "security"
  | "scout"
  | "health"
  | "pain"
  | "team";

// ── Телефон из синтетического email телефонного аккаунта ──────────────────
// Телефонные регистрации хранятся как tel-<digits>@phone.local (см. auth.ts).
function phoneFromEmail(email: string): string | null {
  const m = /^tel-(\d+)@phone\.local$/.exec(email);
  if (!m) return null;
  const d = m[1];
  // +375 (29) 123-45-67 — белорусский формат, если 12 цифр.
  if (d.length === 12 && d.startsWith("375")) {
    return `+${d.slice(0, 3)} (${d.slice(3, 5)}) ${d.slice(5, 8)}-${d.slice(8, 10)}-${d.slice(10)}`;
  }
  return `+${d}`;
}

// ── Юзеры + аналитика по продавцам ────────────────────────────────────────
// Колонки: телефон / контакты / подписка / оплачено / последний вход +
// разворачивающийся журнал действий по конкретному юзеру (журнал-группировка).
function UsersTab() {
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "seller" | "user" | "admin">("all");
  const [journalFor, setJournalFor] = useState<number | null>(null);
  const [journal, setJournal] = useState<AdminAuditRow[]>([]);
  const [journalLoading, setJournalLoading] = useState(false);

  useEffect(() => { void adminApi.users().then(setRows).catch(() => {}); }, []);

  const fmtDate = (s: string | null | undefined) =>
    s ? new Date(s).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
  const fmtAgo = (s: string | null | undefined) => {
    if (!s) return "—";
    const diff = Date.now() - new Date(s).getTime();
    const d = Math.floor(diff / 86400000);
    if (d === 0) return "сегодня";
    if (d === 1) return "вчера";
    if (d < 30) return `${d} дн. назад`;
    return fmtDate(s);
  };

  const filtered = rows
    .filter(u => roleFilter === "all" ? true : u.role === roleFilter)
    .filter(u => {
      if (!search) return true;
      const q = search.toLowerCase();
      return u.email.toLowerCase().includes(q) || (phoneFromEmail(u.email) ?? "").includes(q) || (u.telegram_username ?? "").toLowerCase().includes(q);
    });

  const setRole = async (u: AdminUser, role: string) => {
    setBusy(u.id);
    try { await adminApi.patchUser(u.id, { role }); setRows(rs => rs.map(r => r.id === u.id ? { ...r, role } : r)); toast.success(`${u.email}: ${role}`); }
    catch (e) { toast.error(isApiError(e) ? (e.body?.error as string) || e.message : "Ошибка"); }
    finally { setBusy(null); }
  };
  const setPlan = async (u: AdminUser, plan: "free" | "pro") => {
    setBusy(u.id);
    try {
      const plan_ends_at = plan === "pro" ? new Date(Date.now() + 30 * 86400000).toISOString() : null;
      await adminApi.patchUser(u.id, { plan, plan_ends_at });
      setRows(rs => rs.map(r => r.id === u.id ? { ...r, plan, plan_ends_at } : r));
      toast.success(`${u.email}: ${plan === "pro" ? "Pro +30д" : "free"}`);
    } catch (e) { toast.error(isApiError(e) ? (e.body?.error as string) || e.message : "Ошибка"); }
    finally { setBusy(null); }
  };
  const openJournal = async (u: AdminUser) => {
    if (journalFor === u.id) { setJournalFor(null); return; }
    setJournalFor(u.id); setJournal([]); setJournalLoading(true);
    try { setJournal(await adminApi.audit({ user_id: u.id, limit: 50 })); }
    catch { toast.error("Ошибка загрузки журнала"); }
    finally { setJournalLoading(false); }
  };

  // Статус подписки по plan_ends_at (для продавцов: триал/Pro/истёк).
  const subStatus = (u: AdminUser): { text: string; cls: string } => {
    if (u.plan === "pro") {
      if (!u.plan_ends_at) return { text: "Pro", cls: "adm-badge--pro" };
      const left = Math.ceil((new Date(u.plan_ends_at).getTime() - Date.now()) / 86400000);
      if (left < 0)  return { text: "истёк", cls: "adm-badge--free" };
      if (left <= 5) return { text: `Pro · ${left}д`, cls: "adm-badge--seller" };
      return { text: `Pro · ${left}д`, cls: "adm-badge--pro" };
    }
    return { text: "free", cls: "adm-badge--free" };
  };

  const roleTabs: { k: typeof roleFilter; label: string }[] = [
    { k: "all", label: "Все" },
    { k: "seller", label: "Продавцы" },
    { k: "user", label: "Покупатели" },
    { k: "admin", label: "Админы" },
  ];

  return (
    <section className="adm-section">
      <div className="adm-section-head">
        <h2 className="adm-section-title">Продавцы и юзеры ({filtered.length})</h2>
        <input className="adm-search" placeholder="Поиск: email / телефон / @telegram" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <div className="adm-filter-tabs" style={{ marginBottom: 14 }}>
        {roleTabs.map(t => (
          <button key={t.k} className={`admin-filter-tab ${roleFilter === t.k ? "admin-filter-tab--active" : ""}`} onClick={() => setRoleFilter(t.k)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr>
            <th>Контакты</th><th>Роль</th><th>Подписка</th><th>Оплачено</th>
            <th>Товары</th><th>Заявки</th><th>Посл. вход</th><th>Регистрация</th><th>Действия</th>
          </tr></thead>
          <tbody>
            {filtered.map(u => {
              const phone = phoneFromEmail(u.email);
              const sub = subStatus(u);
              const paid = (u.paid_total_kopecks ?? 0) / 100;
              return (
                <Fragment key={u.id}>
                  <tr>
                    <td>
                      {phone
                        ? <strong>{phone}</strong>
                        : <strong>{u.email}</strong>}
                      <span className="adm-id">#{u.id}</span>
                      {u.telegram_username && <div className="adm-dim">@{u.telegram_username}</div>}
                      {phone && <div className="adm-dim">{u.email}</div>}
                    </td>
                    <td><span className={`adm-badge adm-badge--${u.role}`}>{u.role}</span></td>
                    <td>
                      <span className={`adm-badge ${sub.cls}`}>{sub.text}</span>
                      {u.plan === "pro" && u.plan_ends_at && <div className="adm-dim">до {fmtDate(u.plan_ends_at)}</div>}
                    </td>
                    <td>{paid > 0 ? <strong>{paid.toLocaleString("ru-RU")} BYN</strong> : <span className="adm-dim">—</span>}
                      {u.last_payment_at && <div className="adm-dim">{fmtAgo(u.last_payment_at)}</div>}
                    </td>
                    <td>{u.products_count}</td>
                    <td>{u.inquiries_count}</td>
                    <td className="adm-dim" title={fmtDate(u.last_login)}>{fmtAgo(u.last_login)}</td>
                    <td className="adm-dim">{fmtDate(u.created_at)}</td>
                    <td>
                      <select disabled={busy === u.id} value={u.role} onChange={e => setRole(u, e.target.value)} className="adm-mini-select">
                        <option value="user">user</option>
                        <option value="seller">seller</option>
                        <option value="admin">admin</option>
                      </select>
                      <button disabled={busy === u.id} className="adm-mini-btn" onClick={() => setPlan(u, u.plan === "pro" ? "free" : "pro")}>
                        {u.plan === "pro" ? "→ free" : "+ Pro 30д"}
                      </button>
                      <button className="adm-mini-btn" onClick={() => openJournal(u)} title="Журнал действий">
                        {journalFor === u.id ? "Скрыть журнал" : "Журнал"}
                      </button>
                    </td>
                  </tr>
                  {journalFor === u.id && (
                    <tr className="adm-journal-row">
                      <td colSpan={9}>
                        {journalLoading ? (
                          <div className="loading-spinner" style={{ margin: "12px auto" }} />
                        ) : journal.length === 0 ? (
                          <p className="adm-dim" style={{ padding: "8px 4px" }}>Нет записей в журнале</p>
                        ) : (
                          <div className="adm-journal-list">
                            {journal.map(j => (
                              <div key={j.id} className="adm-journal-item">
                                <span className="adm-journal-time">{fmtDate(j.created_at)}</span>
                                <span className="adm-journal-action">{j.action}</span>
                                <span className="adm-journal-target" title={j.target ?? ""}>{j.target ? j.target.slice(0, 60) : "—"}</span>
                                <span className="adm-journal-ip">{j.ip ?? "—"}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ── Инвайты ─────────────────────────────────────────────────────────────
function InvitesTab() {
  const [rows, setRows] = useState<AdminInvite[]>([]);
  const [trial, setTrial] = useState(30);
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const load = () => void adminApi.invites().then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);
  const fmtDate = (s: string | null) => s ? new Date(s).toLocaleDateString("ru-RU") : "—";
  const create = async () => {
    setCreating(true);
    try {
      const r = await adminApi.createInvite({ trial_days: trial, note: note || undefined });
      await navigator.clipboard.writeText(r.url).catch(() => {});
      toast.success(`Создан ${r.code} — ссылка скопирована`);
      setNote(""); load();
    } catch (e) { toast.error(isApiError(e) ? (e.body?.error as string) || e.message : "Ошибка"); }
    finally { setCreating(false); }
  };
  const revoke = async (id: number) => {
    if (!confirm("Удалить инвайт? Уже использованные регистрации останутся.")) return;
    try { await adminApi.deleteInvite(id); load(); toast.success("Удалён"); }
    catch (e) { toast.error(isApiError(e) ? (e.body?.error as string) || e.message : "Ошибка"); }
  };
  return (
    <section className="adm-section">
      <div className="adm-section-head">
        <h2 className="adm-section-title">Инвайт-коды продавцов</h2>
      </div>
      <div className="adm-invite-form">
        <input type="number" min={1} max={365} value={trial} onChange={e => setTrial(Number(e.target.value) || 30)} className="adm-mini-input" />
        <span className="adm-dim">дней триал</span>
        <input placeholder="Заметка (для кого, опционально)" value={note} onChange={e => setNote(e.target.value)} className="adm-input" />
        <button disabled={creating} className="adm-create-btn" onClick={create}>{creating ? "..." : "+ Создать инвайт"}</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Код</th><th>Триал</th><th>Использован</th><th>Истекает</th><th>Заметка</th><th>Кем создан</th><th></th></tr></thead>
          <tbody>
            {rows.map(i => (
              <tr key={i.id} className={i.used_count >= i.max_uses ? "adm-row--used" : ""}>
                <td><code>{i.code}</code></td>
                <td>{i.trial_days}д</td>
                <td>{i.used_count}/{i.max_uses}</td>
                <td className="adm-dim">{fmtDate(i.expires_at)}</td>
                <td>{i.note || "—"}</td>
                <td className="adm-dim">{i.created_by_email || "—"}</td>
                <td>
                  <button className="adm-mini-btn" title="Скопировать ссылку" aria-label="Скопировать ссылку" onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/register?invite=${i.code}`);
                    toast.success("Ссылка скопирована");
                  }}><ClipboardList size={14} strokeWidth={1.8} aria-hidden="true" /></button>
                  <button className="adm-mini-btn adm-mini-btn--danger" onClick={() => revoke(i.id)}>×</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ─── Команда: помощники владельца и их права (только владелец) ─────────── */
function PermissionChecks({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter(x => x !== k) : [...value, k]);
  return (
    <div className="adm-perm-grid">
      {PERMISSIONS.map(p => (
        <label key={p.key} className="adm-perm-item" title={p.hint}>
          <input type="checkbox" checked={value.includes(p.key)} onChange={() => toggle(p.key)} />
          <span>{p.label}</span>
        </label>
      ))}
    </div>
  );
}

function TeamTab() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const errMsg = (e: unknown) => isApiError(e) ? (e.body?.error as string) || e.message : "Ошибка";
  const load = () => void staffApi.list().then(r => setStaff(r.staff)).catch(e => toast.error(errMsg(e)));
  useEffect(() => { load(); }, []);

  const appoint = async () => {
    if (!email.trim()) return;
    setBusy(true);
    try {
      await staffApi.appoint(email.trim(), perms);
      toast.success("Помощник назначен");
      setEmail(""); setPerms([]); load();
    } catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  };
  const save = async (id: number) => {
    try { await staffApi.update(id, editPerms); toast.success("Права обновлены"); setEditId(null); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const revoke = async (m: StaffMember) => {
    if (!confirm(`Отозвать доступ у ${m.email}? Он потеряет все права в админке.`)) return;
    try { await staffApi.revoke(m.id); toast.success("Доступ отозван"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const labelOf = (k: string) => PERMISSIONS.find(p => p.key === k)?.label ?? k;

  return (
    <section className="adm-section">
      <div className="adm-section-head">
        <h2 className="adm-section-title">Команда</h2>
      </div>
      <p className="adm-dim">Помощник — зарегистрированный пользователь, которому вы даёте доступ к отдельным разделам админки. Управлять командой можете только вы.</p>

      <div className="adm-invite-form" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <input type="email" placeholder="Email зарегистрированного пользователя" value={email}
               onChange={e => setEmail(e.target.value)} className="adm-input" aria-label="Email помощника" />
        <PermissionChecks value={perms} onChange={setPerms} />
        <button disabled={busy || !email.trim()} className="adm-create-btn" onClick={appoint}>
          {busy ? "..." : "Назначить помощником"}
        </button>
      </div>

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Помощник</th><th>Права</th><th></th></tr></thead>
          <tbody>
            {staff.length === 0 && <tr><td colSpan={3} className="adm-dim">Помощников пока нет</td></tr>}
            {staff.map(m => (
              <tr key={m.id}>
                <td>{m.email}</td>
                <td>
                  {editId === m.id ? (
                    <PermissionChecks value={editPerms} onChange={setEditPerms} />
                  ) : (
                    m.permissions.length ? m.permissions.map(labelOf).join(", ") : <span className="adm-dim">нет прав</span>
                  )}
                </td>
                <td>
                  {editId === m.id ? (
                    <>
                      <button className="adm-mini-btn" onClick={() => save(m.id)}>Сохранить</button>
                      <button className="adm-mini-btn" onClick={() => setEditId(null)}>Отмена</button>
                    </>
                  ) : (
                    <>
                      <button className="adm-mini-btn" onClick={() => { setEditId(m.id); setEditPerms(m.permissions); }}>Изменить</button>
                      <button className="adm-mini-btn adm-mini-btn--danger" onClick={() => revoke(m)}>Отозвать</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AdminPage() {
  const { user, loading } = useSession();
  const navigate          = useNavigate();

  /* ── Состояние вкладок ── */
  const [tab, setTab] = useState<Tab>("overview");

  /* ── Overview ── */
  const [overview,   setOverview]   = useState<AdminOverview | null>(null);
  const [timeline,   setTimeline]   = useState<AdminTimelineRow[]>([]);
  const [topSellers, setTopSellers] = useState<AdminTopSeller[]>([]);
  const [recent,     setRecent]     = useState<AdminRecent | null>(null);
  const [timelineDays, setTimelineDays] = useState<7 | 14 | 30>(14);

  /* ── Товары ── */
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [filter,   setFilter]   = useState<"all" | "active" | "hidden">("all");
  const [search,   setSearch]   = useState("");
  const [editing,     setEditing]     = useState<AdminEditableProduct | null>(null);
  const [editorOpen,  setEditorOpen]  = useState(false);

  /* ── Прочие вкладки ── */
  const [audit,       setAudit]       = useState<AuditEntry[]>([]);
  const [auditAction, setAuditAction] = useState("");
  const [cache,       setCache]       = useState<CacheStats | null>(null);
  const [security,    setSecurity]    = useState<SecurityData | null>(null);
  const [arInsights,  setArInsights]  = useState<ArInsight[] | null>(null);
  const [scoutRunning, setScoutRunning] = useState(false);
  const [health,      setHealth]      = useState<HealthDeep | null>(null);
  const [pain,        setPain]        = useState<PainAnalysis | null>(null);

  /* ── Общий лоадинг ── */
  const [fetching, setFetching] = useState(true);

  /* ── Права: владелец видит всё, помощник — только выданные разделы ── */
  const [access, setAccess] = useState<{ owner: boolean; perms: string[] } | null>(null);
  useEffect(() => {
    if (!user || user.role !== "admin") return;
    if (user.permissions) { setAccess({ owner: !!user.is_owner, perms: user.permissions }); return; }
    // user из ответа логина без прав — подтягиваем из /api/auth/me
    void getMe().then(me => setAccess({ owner: !!me?.is_owner, perms: me?.permissions ?? [] }));
  }, [user]);
  const can = (p: Permission) => !!access && (access.owner || access.perms.includes(p));
  // Открытая вкладка недоступна (например, помощник без «Обзора») — первая доступная.
  useEffect(() => {
    if (!access) return;
    const need: Record<Tab, Permission | "owner"> = {
      overview: "analytics", users: "sellers", products: "products", invites: "invites",
      analytics: "analytics", audit: "security", cache: "security", security: "security",
      scout: "analytics", health: "security", pain: "analytics", team: "owner",
    };
    const ok = (t: Tab) => need[t] === "owner" ? access.owner : can(need[t] as Permission);
    if (!ok(tab)) { const first = (Object.keys(need) as Tab[]).find(ok); if (first) setTab(first); }
  }, [access]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Гард: только admin ── */
  useEffect(() => {
    if (!loading && (!user || user.role !== "admin")) {
      navigate("/", { replace: true });
    }
  }, [user, loading, navigate]);

  /* ── Первичная загрузка: товары + обзор (только то, на что есть право) ── */
  useEffect(() => {
    if (!user || user.role !== "admin" || !access) return;
    Promise.all([
      can("products") ? apiFetch<{ products: AdminProduct[] }>("/api/admin/products").then(r => setProducts(r.products || [])) : null,
      can("analytics") ? getAdminOverview().then(setOverview) : null,
    ]).catch(() => {}).finally(() => setFetching(false));
  }, [user, access]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Timeline: перезагрузка при смене периода ── */
  useEffect(() => {
    if (!user || user.role !== "admin" || !can("analytics")) return;
    getAdminTimeline(timelineDays)
      .then(rows => setTimeline(rows))
      .catch(() => {});
  }, [user, access, timelineDays]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Top-sellers + recent: один раз при монтировании ── */
  useEffect(() => {
    if (!user || user.role !== "admin" || !can("analytics")) return;
    getAdminTopSellers(10)
      .then(rows => setTopSellers(rows))
      .catch(() => {});
    getAdminRecent(20)
      .then(data => setRecent(data))
      .catch(() => {});
  }, [user, access]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Ленивые вкладки ── */
  useEffect(() => {
    if (tab !== "audit" || audit.length) return;
    const qs = auditAction ? `?action=${encodeURIComponent(auditAction)}&limit=200` : "?limit=200";
    apiFetch<AuditEntry[]>(`/api/admin/audit${qs}`)
      .then(rows => setAudit(rows))
      .catch(() => toast.error("Ошибка загрузки лога"));
  }, [tab, auditAction]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tab !== "cache") return;
    apiFetch<CacheStats>("/api/admin/cache-stats")
      .then(data => setCache(data))
      .catch(() => toast.error("Ошибка загрузки кэша"));
  }, [tab]);

  useEffect(() => {
    if (tab !== "security") return;
    apiFetch<SecurityData>("/api/admin/security")
      .then(data => setSecurity(data))
      .catch(() => toast.error("Ошибка безопасности"));
  }, [tab]);

  useEffect(() => {
    if (tab !== "scout") return;
    apiFetch<ArInsight[]>("/api/admin/ar-scout")
      .then(data => setArInsights(data))
      .catch(() => toast.error("Ошибка AR Scout"));
  }, [tab]);

  useEffect(() => {
    if (tab !== "health") return;
    apiFetch<HealthDeep>("/api/admin/health-deep")
      .then(data => setHealth(data))
      .catch(() => toast.error("Ошибка health check"));
  }, [tab]);

  useEffect(() => {
    if (tab !== "pain") return;
    apiFetch<PainAnalysis>("/api/admin/pain-analysis")
      .then(data => setPain(data))
      .catch(() => toast.error("Ошибка анализа болей"));
  }, [tab]);

  /* ── Действия ── */
  const reloadProducts = () => {
    apiFetch<{ products: AdminProduct[] }>("/api/admin/products")
      .then(r => setProducts(r.products || []))
      .catch(() => {});
  };

  const toggleActive = async (id: number, current: number) => {
    try {
      await apiFetch(`/api/admin/products/${id}/toggle`, {
        method: "POST",
        body: JSON.stringify({ is_active: current ? 0 : 1 }),
      });
      setProducts(ps => ps.map(p => p.id === id ? { ...p, is_active: current ? 0 : 1 } : p));
      toast.success(current ? "Товар скрыт" : "Товар опубликован");
    } catch {
      toast.error("Ошибка");
    }
  };

  const refreshAudit = () => {
    setAudit([]);
    const qs = auditAction ? `?action=${encodeURIComponent(auditAction)}&limit=200` : "?limit=200";
    apiFetch<AuditEntry[]>(`/api/admin/audit${qs}`)
      .then(rows => setAudit(rows))
      .catch(() => {});
  };

  const runArScout = async () => {
    setScoutRunning(true);
    try {
      await apiFetch("/api/admin/ar-scout/run", { method: "POST" });
      const data = await apiFetch<ArInsight[]>("/api/admin/ar-scout");
      setArInsights(data);
      toast.success("AR Scout обновлён");
    } catch {
      toast.error("Ошибка AR Scout");
    } finally {
      setScoutRunning(false);
    }
  };

  const filtered = products
    .filter(p => filter === "all" ? true : filter === "active" ? p.is_active : !p.is_active)
    .filter(p => search ? p.name.toLowerCase().includes(search.toLowerCase()) : true);

  /* ── Рендер: спиннер при начальной загрузке ── */
  if (loading || fetching) {
    return (
      <div className="page admin-page admin-loading dash-page--luxe">
        <div className="loading-spinner" />
      </div>
    );
  }

  // Табы с группировкой: сначала бизнес-разделы, потом тех/ops. `to` —
  // навигация на отдельную страницу (Заявки/Аналитика/Импорт — богатые
  // страницы, их back-кнопка возвращает в /admin). Без `to` — внутренний таб.
  type NavTab = { key: string; label: string; icon: LucideIcon; to: string; perm?: Permission };
  type InnerTab = { key: Tab; label: string; icon: LucideIcon; to?: undefined; perm?: Permission; ownerOnly?: boolean };
  const ALL_TABS: (NavTab | InnerTab)[] = [
    { key: "overview",  label: "Обзор",        icon: LayoutDashboard, perm: "analytics" },
    // Команда — сразу после обзора: длинная полоса вкладок прокручивается, в конце её не найти.
    { key: "team",      label: "Команда",      icon: UserCog, ownerOnly: true },
    { key: "users",     label: "Продавцы и юзеры", icon: Users, perm: "sellers" },
    { key: "products",  label: `Товары (${products.length})`, icon: Package, perm: "products" },
    { key: "inquiries-nav", label: "Заявки",   icon: Inbox, to: "/inquiries?from=admin", perm: "inquiries" },
    { key: "analytics", label: "Аналитика", icon: BarChart3, perm: "analytics" },
    // Раньше назывался «Аналитика»; это личный кабинет админа как продавца.
    { key: "analytics-nav", label: "Как продавец", icon: TrendingUp, to: "/analytics?from=admin" },
    { key: "import-nav",    label: "Импорт",   icon: Link2, to: "/import?from=admin", perm: "content" },
    { key: "invites",   label: "Инвайты",      icon: Ticket, perm: "invites" },
    { key: "audit",     label: "Журнал",       icon: ScrollText, perm: "security" },
    { key: "scout",     label: "AR Scout",     icon: Telescope, perm: "analytics" },
    { key: "security",  label: "Безопасность", icon: ShieldCheck, perm: "security" },
    { key: "health",    label: "Health",       icon: HeartPulse, perm: "security" },
    { key: "cache",     label: "Кэш",          icon: Zap, perm: "security" },
    { key: "pain",      label: "Боли",         icon: Bandage, perm: "analytics" },
  ];
  const TABS = ALL_TABS.filter(t => ("ownerOnly" in t && t.ownerOnly) ? !!access?.owner : (!t.perm || can(t.perm)));

  return (
    <div className="page admin-page dash-page--luxe">
      <MetaTags
        title="Панель администратора — ARdesign"
        description="Сводная статистика и модерация платформы ARdesign"
      />

      {/* ── Шапка (glass topbar в стиле dark-luxe) ── */}
      <header className="dash-topbar">
        <Link to="/" className="dash-topbar-brand" aria-label="ARdesign — на главную">
          <Logo size={26} withText dark layout="horizontal" />
          <span className="dash-topbar-divider" aria-hidden="true" />
          <span className="dash-topbar-title">Администратор</span>
        </Link>
        <div className="dash-topbar-actions adm-topbar-actions">
          {/* Topbar минимальный: главное действие (+Товар) + выход на сайт +
              аватар. ВСЯ навигация по разделам — в табах ниже (единый CRM-
              паттерн, работает на всех экранах). */}
          <Link to="/add-product" className="dash-topbar-link dash-topbar-link--cta" title="Добавить товар">
            <Plus size={16} strokeWidth={2} aria-hidden="true" /><span className="adm-topbar-text">Товар</span>
          </Link>
          <Link to="/" className="dash-topbar-link" title="На сайт">
            <Globe size={16} strokeWidth={1.8} aria-hidden="true" /><span className="adm-topbar-text">На сайт</span>
          </Link>
          <span className="dash-topbar-avatar adm-admin-avatar" aria-hidden="true">A</span>
        </div>
      </header>

      {/* ── Вкладки (горизонтальный скролл-бар, sticky на мобиле) ── */}
      <div className="adm-tabs">
        {TABS.map(t => (
          t.to ? (
            <Link
              key={t.key}
              to={t.to}
              className="adm-tab adm-tab--nav"
            >
              <span className="adm-tab-icon" aria-hidden><t.icon size={16} strokeWidth={1.8} /></span>
              <span className="adm-tab-label">{t.label}</span>
            </Link>
          ) : (
            <button
              key={t.key}
              className={`adm-tab ${tab === t.key ? "adm-tab--active" : ""}`}
              onClick={() => setTab(t.key as Tab)}
            >
              <span className="adm-tab-icon" aria-hidden><t.icon size={16} strokeWidth={1.8} /></span>
              <span className="adm-tab-label">{t.label}</span>
            </button>
          )
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════
          ОБЗОР — главный экран администратора
          ════════════════════════════════════════════════════════ */}
      {tab === "overview" && (
        <div className="adm-overview">

          {/* ── Hero KPI сетка: 6 карточек ── */}
          <section className="dash-kpi-grid adm-kpi-grid">
            <KpiCard
              label="Пользователи"
              value={overview?.total_users ?? "—"}
              sub={`из них продавцов: ${overview?.sellers ?? 0}`}
              onClick={() => setTab("users")}
            />
            <KpiCard
              label="Продавцы"
              value={overview?.sellers ?? "—"}
              sub="зарегистрировано · клик → список"
              onClick={() => setTab("users")}
            />
            <KpiCard
              label="Товары (активных)"
              value={overview ? `${overview.active_products} / ${overview.total_products}` : "—"}
              sub="активные / всего · клик → товары"
              onClick={() => setTab("products")}
            />
            <KpiCard
              label="Просмотры в AR за 7 дн."
              value={overview?.ar_views_7d ?? "—"}
              sub={`всего: ${(overview?.ar_views_total ?? 0).toLocaleString("ru-RU")} · клик → AR Scout`}
              accent
              onClick={() => setTab("scout")}
            />
            <KpiCard
              label="Заявки за 7 дн."
              value={overview?.inquiries_7d ?? "—"}
              sub={`всего заявок: ${overview?.inquiries_total ?? 0} · клик → /inquiries`}
              accent
              onClick={() => navigate("/inquiries")}
            />
            <KpiCard
              label="Выручка за 7 дн., BYN"
              value={overview ? overview.revenue_byn_7d.toLocaleString("ru-RU", { minimumFractionDigits: 2 }) : "—"}
              sub={`оплаченных заказов: ${overview?.paid_orders_total ?? 0} · клик → журнал`}
              accent
              onClick={() => { setTab("audit"); setAuditAction("payment_success"); }}
            />
          </section>

          {/* ── График ежедневной активности ── */}
          <section className="dash-card adm-chart-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Активность платформы</h3>
              <div className="adm-period-tabs">
                {([7, 14, 30] as const).map(d => (
                  <button
                    key={d}
                    className={`adm-period-tab ${timelineDays === d ? "adm-period-tab--active" : ""}`}
                    onClick={() => setTimelineDays(d)}
                  >
                    {d} дн.
                  </button>
                ))}
              </div>
            </div>
            <div className="adm-chart-body">
              {timeline.length === 0
                ? <div className="loading-spinner" style={{ margin: "24px auto" }} />
                : <ActivityBarChart rows={timeline} days={timelineDays} />
              }
              <div className="adm-chart-legend">
                <span className="adm-legend-dot" style={{ background: "#ff8a7e" }} />
                <span className="adm-legend-label">AR просмотры (за каждый день)</span>
              </div>
            </div>
          </section>

          {/* ── Топ продавцов по просмотрам — premium row-list ── */}
          <section className="dash-card adm-sellers-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Топ продавцов за 7 дней</h3>
              <span className="dash-card-link dash-card-link-muted">по AR просмотрам</span>
            </div>
            {topSellers.length === 0
              ? (
                <div className="adm-empty-row">
                  <p>Пока нет данных</p>
                </div>
              )
              : (
                <div className="adm-sellers-v2">
                  {topSellers.map((s, i) => {
                    // Цветовое кодирование конверсии: ≥10% зелёный, 5-10% оранжевый, <5% серый
                    const convClass =
                      s.conversion_pct >= 10 ? "adm-conv-v2-good"
                      : s.conversion_pct >= 5  ? "adm-conv-v2-mid"
                      : "adm-conv-v2-low";
                    return (
                      <div key={s.id} className="adm-sellers-v2-row">
                        {/* Ранг — крупный coral серифный номер */}
                        <span className="adm-sellers-v2-rank">{i + 1}</span>

                        {/* Имя и email */}
                        <div className="adm-sellers-v2-info">
                          <p className="adm-sellers-v2-name">{s.display_name}</p>
                          <p className="adm-sellers-v2-email">{s.email}</p>
                          {/* 3 mini-KPI в одну линию */}
                          <div className="adm-sellers-v2-kpis">
                            <span className="adm-sellers-v2-kpi">
                              <span className="adm-sellers-v2-kpi-val">{s.products}</span>
                              <span className="adm-sellers-v2-kpi-lbl">Товары</span>
                            </span>
                            <span className="adm-sellers-v2-kpi-sep" aria-hidden>·</span>
                            <span className="adm-sellers-v2-kpi">
                              <span className="adm-sellers-v2-kpi-val adm-sellers-v2-kpi-accent">{s.views_7d}</span>
                              <span className="adm-sellers-v2-kpi-lbl">Просм.</span>
                            </span>
                            <span className="adm-sellers-v2-kpi-sep" aria-hidden>·</span>
                            <span className="adm-sellers-v2-kpi">
                              <span className="adm-sellers-v2-kpi-val">{s.inquiries_7d}</span>
                              <span className="adm-sellers-v2-kpi-lbl">Заявки</span>
                            </span>
                          </div>
                        </div>

                        {/* Конверсия — крупный coral badge справа */}
                        <span className={`adm-sellers-v2-conv ${convClass}`}>
                          {s.conversion_pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )
            }
          </section>

          {/* ── Лента последних событий (заявки + оплаты; регистрации —
              в разделе «Продавцы и юзеры», здесь не дублируем) ── */}
          {recent && (
            <section className="dash-card adm-recent-card">
              <div className="dash-card-head">
                <h3 className="dash-card-title-sm">Последние события</h3>
                <button
                  className="dash-card-link dash-card-link-muted"
                  onClick={() => setTab("users")}
                  style={{ background: "none", border: "none", cursor: "pointer" }}
                >
                  регистрации → Продавцы и юзеры
                </button>
              </div>

              {/* Последние заявки */}
              {recent.inquiries.length > 0 && (
                <div className="adm-recent-section">
                  <p className="adm-recent-section-title">Заявки от покупателей</p>
                  {recent.inquiries.slice(0, 8).map(inq => (
                    <div key={inq.id} className="adm-recent-row">
                      <span className="adm-recent-icon adm-icon-inquiry">З</span>
                      <div className="adm-recent-text">
                        <p className="adm-recent-name">
                          {inq.buyer_name ?? "Аноним"} → {inq.product_name ?? "Товар #" + inq.id}
                        </p>
                        <p className="adm-recent-meta">{inq.seller_email ?? "—"} · {fmtTime(inq.created_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Последние оплаты */}
              {recent.payments.length > 0 && (
                <div className="adm-recent-section">
                  <p className="adm-recent-section-title">Оплаченные заказы</p>
                  {recent.payments.slice(0, 5).map(pay => (
                    <div key={pay.id} className="adm-recent-row">
                      <span className="adm-recent-icon adm-icon-payment">$</span>
                      <div className="adm-recent-text">
                        <p className="adm-recent-name">
                          {pay.user_email} — {(pay.amount / 100).toFixed(2)} {pay.currency}
                        </p>
                        <p className="adm-recent-meta">{pay.kind} · {fmtTime(pay.paid_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!recent.inquiries.length && !recent.payments.length && (
                <div className="adm-empty-row"><p>Пока нет заявок и оплат</p></div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          ТОВАРЫ
          ════════════════════════════════════════════════════════ */}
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
            <button
              className="admin-add-btn"
              onClick={() => { setEditing(null); setEditorOpen(true); }}
            >
              + Создать товар
            </button>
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
                      {p.is_active ? "Активен" : "Скрыт"}
                    </span>
                    <button
                      className={`admin-toggle-btn ${p.is_active ? "admin-toggle-btn--hide" : "admin-toggle-btn--show"}`}
                      onClick={() => toggleActive(p.id, p.is_active)}
                    >
                      {p.is_active ? "Скрыть" : "Показать"}
                    </button>
                    <button
                      className="admin-toggle-btn"
                      onClick={() => {
                        setEditing({
                          id: p.id, name: p.name, description: p.description,
                          price: p.price, category: p.category,
                          model_url: p.model_url,
                          thumbnail_url: (p as unknown as { thumbnail_url?: string }).thumbnail_url ?? "",
                        });
                        setEditorOpen(true);
                      }}
                    >
                      Изменить
                    </button>
                  </div>
                </div>
                <p className="admin-row-desc">{p.description}</p>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="admin-empty">
                <Search size={32} strokeWidth={1.6} aria-hidden="true" />
                <p>Ничего не найдено</p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "users" && <UsersTab />}
      {tab === "team" && access?.owner && <TeamTab />}
      {tab === "invites" && <InvitesTab />}
      {tab === "analytics" && <AdminAnalyticsTab />}

      {/* ════════════════════════════════════════════════════════
          ЛОГ ДЕЙСТВИЙ
          ════════════════════════════════════════════════════════ */}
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

      {/* ════════════════════════════════════════════════════════
          БЕЗОПАСНОСТЬ
          ════════════════════════════════════════════════════════ */}
      {tab === "security" && (
        <div className="admin-security">
          {!security ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : (
            <>
              <div className="admin-security-summary">
                <div className="admin-security-stat">
                  <p className="admin-security-val" style={{ color: security.total_blocks_24h > 0 ? "#ff8a7e" : "#4ade80" }}>
                    {security.total_blocks_24h}
                  </p>
                  <p className="admin-security-label">Блокировок за 24ч</p>
                </div>
                <div className="admin-security-stat">
                  <p className="admin-security-val" style={{ color: security.total_fails_24h > 10 ? "#ff9500" : "#4ade80" }}>
                    {security.total_fails_24h}
                  </p>
                  <p className="admin-security-label">Неудач. входов за 24ч</p>
                </div>
              </div>

              {security.fail_clusters.length > 0 && (
                <div className="admin-security-section">
                  <h3 className="admin-security-title">Подозрительные IP (≥3 неудачи за 1ч)</h3>
                  <div className="admin-audit-table">
                    <div className="admin-audit-head">
                      <span>IP</span><span>Неудачи</span><span>Последний раз</span>
                    </div>
                    {security.fail_clusters.map(c => (
                      <div key={c.ip} className="admin-audit-row admin-audit-row--login-fail">
                        <span className="admin-audit-ip" style={{ fontWeight: 600 }}>{c.ip}</span>
                        <span className="admin-audit-action" style={{ color: "#ff8a7e" }}>{c.fail_count}×</span>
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
                  <h3 className="admin-security-title">Заблокированные IP (за 24ч)</h3>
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
                  <CircleCheck size={32} strokeWidth={1.6} aria-hidden="true" />
                  <p>Угроз не обнаружено</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          AR SCOUT
          ════════════════════════════════════════════════════════ */}
      {tab === "scout" && (
        <div className="admin-scout">
          <div className="admin-scout-header">
            <div>
              <p className="admin-scout-title">Мировой рынок пространственного дизайна — аналитика</p>
              <p className="admin-scout-sub">Gemini анализирует лучшие приложения и предлагает улучшения</p>
            </div>
            <button className="admin-scout-run-btn" onClick={runArScout} disabled={scoutRunning}>
              {scoutRunning ? "Анализ..." : "Обновить"}
            </button>
          </div>
          {arInsights === null ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : arInsights.length === 0 ? (
            <div className="admin-empty">
              <Search size={32} strokeWidth={1.6} aria-hidden="true" />
              <p>Нажмите «Обновить» для запуска анализа</p>
            </div>
          ) : (
            <div className="admin-scout-list">
              {arInsights.map(ins => (
                <div key={ins.id} className={`admin-scout-card admin-scout-card--${ins.priority}`}>
                  <div className="admin-scout-card-header">
                    <span className={`admin-scout-badge admin-scout-badge--${ins.priority}`}>
                      {ins.priority === "high" ? "Высокий" : ins.priority === "medium" ? "Средний" : "Низкий"}
                    </span>
                    <span className="admin-scout-type">
                      {ins.insight_type === "improvement" ? "Улучшение" : ins.insight_type === "trend" ? "Тренд" : "Предупреждение"}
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

      {/* ════════════════════════════════════════════════════════
          КЭШ
          ════════════════════════════════════════════════════════ */}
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
                      <div className="admin-cache-row"><span>Заполнение</span><strong>{s.size} / {s.capacity}</strong></div>
                      <div className="admin-cache-row"><span>Hit rate</span><HitRate hits={s.hits} misses={s.misses} /></div>
                      <div className="admin-cache-row"><span>Hits</span><strong>{s.hits.toLocaleString("ru-RU")}</strong></div>
                      <div className="admin-cache-row"><span>Misses</span><strong>{s.misses.toLocaleString("ru-RU")}</strong></div>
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

      {/* ════════════════════════════════════════════════════════
          HEALTH
          ════════════════════════════════════════════════════════ */}
      {tab === "health" && (
        <div className="admin-health">
          {!health ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : (
            <>
              <div className={`admin-health-status ${health.status === "healthy" ? "admin-health-status--ok" : "admin-health-status--warn"}`}>
                {health.status === "healthy" ? "Система здорова" : "Требует внимания"}
              </div>
              <div className="admin-health-checks">
                {health.checks.map(c => (
                  <div key={c.name} className={`admin-health-row ${c.ok ? "admin-health-row--ok" : "admin-health-row--fail"}`}>
                    <span className="admin-health-icon">{c.ok ? <CircleCheck size={18} color="#34c759" aria-label="В порядке" /> : <CircleX size={18} color="#ff3b30" aria-label="Сбой" />}</span>
                    <span className="admin-health-name">{c.name}</span>
                    <span className="admin-health-detail">{c.detail}</span>
                  </div>
                ))}
              </div>
              <p className="admin-health-ts">Проверено: {new Date(health.ts).toLocaleString("ru-RU")}</p>
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          БОЛИ (Pain analysis)
          ════════════════════════════════════════════════════════ */}
      {tab === "pain" && (
        <div className="admin-pain">
          {!pain ? (
            <div className="admin-empty"><div className="loading-spinner" /></div>
          ) : (
            <>
              {pain.pain_summary && pain.pain_summary !== "Нет отзывов с оценкой 1 звезда" && (
                <div className="admin-pain-summary">
                  <p className="admin-pain-summary-label">Анализ болей (Gemini)</p>
                  <p className="admin-pain-summary-text">{pain.pain_summary}</p>
                </div>
              )}

              <div className="admin-pain-section">
                <h3 className="admin-pain-title">Конверсионный разрыв</h3>
                <p className="admin-pain-sub">Высокий интерес к примерке — но нет отзывов</p>
                {pain.conversion_gap.length === 0 ? (
                  <p style={{ color: "rgba(232,236,245,.45)", fontSize: 13 }}>Нет данных</p>
                ) : pain.conversion_gap.map(p => (
                  <div key={p.id} className="admin-pain-row">
                    <div className="admin-pain-row-info">
                      <p className="admin-pain-row-name">{p.name}</p>
                      <p className="admin-pain-row-meta">{p.category} · {p.ar_views} примерок · {p.review_count} отзывов</p>
                    </div>
                    <span className={`admin-pain-tag ${p.review_count === 0 ? "admin-pain-tag--red" : "admin-pain-tag--orange"}`}>
                      {p.review_count === 0 ? "0 отзывов" : `${(p.avg_rating ?? 0).toFixed(1)} из 5`}
                    </span>
                  </div>
                ))}
              </div>

              {pain.low_rated.length > 0 && (
                <div className="admin-pain-section">
                  <h3 className="admin-pain-title">Низкий рейтинг</h3>
                  {pain.low_rated.map(p => (
                    <div key={p.id} className="admin-pain-row">
                      <p className="admin-pain-row-name">{p.name}</p>
                      <span className="admin-pain-tag admin-pain-tag--red">
                        <Star size={12} fill="currentColor" strokeWidth={0} aria-hidden="true" style={{ verticalAlign: "-1px" }} /> {p.avg_rating.toFixed(1)} ({p.review_count})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <AdminProductEditor
        editing={editing}
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={reloadProducts}
      />
    </div>
  );
}

/** Форматирует дату в «короткое время для ленты» */
function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", {
    day: "2-digit", month: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}
