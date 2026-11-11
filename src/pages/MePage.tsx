import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Heart, LayoutGrid, History, Settings as SettingsIcon, ChevronRight } from "lucide-react";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { getWishlist, getMeCabinet, type MeCabinet } from "../lib/api";
import { artForCategory } from "../lib/category-art";
import { userDisplayName } from "../types";

type WishItem = Awaited<ReturnType<typeof getWishlist>>["items"][number];

const WISH_PREVIEW = 6;

function ago(iso: string): string {
  // SQLite CURRENT_TIMESTAMP — UTC без суффикса.
  const t = Date.parse(iso.replace(" ", "T") + "Z");
  if (Number.isNaN(t)) return "";
  const d = Math.floor((Date.now() - t) / 86_400_000);
  if (d <= 0) return "сегодня";
  if (d === 1) return "вчера";
  return `${d} дн. назад`;
}

function itemsWord(n: number): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "предмет";
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return "предмета";
  return "предметов";
}

function SectionHead({ icon, title, count, to, toLabel }: {
  icon: ReactNode; title: string; count?: number; to?: string; toLabel?: string;
}) {
  return (
    <div className="me-head">
      <h2 className="me-h2">
        <span className="me-h2-icon" aria-hidden>{icon}</span>
        {title}{count ? <small>{count}</small> : null}
      </h2>
      {to && <Link to={to} className="me-more">{toLabel ?? "Все"}<ChevronRight size={16} aria-hidden /></Link>}
    </div>
  );
}

function Empty({ text, cta, to }: { text: string; cta: string; to: string }) {
  return (
    <div className="me-empty">
      <p>{text}</p>
      <Link to={to} className="me-btn">{cta}</Link>
    </div>
  );
}

export function MePage() {
  const { user, loading: authLoading } = useAuthGuard();
  const [wish, setWish] = useState<WishItem[] | null>(null);
  const [cab, setCab] = useState<MeCabinet | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    Promise.all([getWishlist(), getMeCabinet()])
      .then(([w, c]) => { if (alive) { setWish(w.items); setCab(c); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !authLoading && !!user && wish !== null && cab !== null;

  return (
    <div className="page me-page sr sr-cab">
      <MetaTags title="Мой кабинет — ARdesign" description="Сохранённые модели, комнаты и недавние примерки в одном месте" />
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="На главную">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Мой кабинет</h1>
        <Link to="/settings" className="back-btn" aria-label="Настройки"><SettingsIcon size={18} aria-hidden /></Link>
      </header>

      <main className="page-body me-body">
        {user && <p className="me-hello">Здравствуйте, <b>{userDisplayName(user)}</b>. Всё, что вы сохранили и примерили, собрано здесь.</p>}

        {failed && <p className="me-empty me-error">Не удалось загрузить кабинет. Обновите страницу.</p>}
        {!failed && !ready && <div className="loading-spinner" style={{ margin: "40px auto" }} />}

        {ready && wish && cab && (
          <>
            <section className="me-sec" aria-label="Сохранённые модели">
              <SectionHead icon={<Heart size={18} />} title="Сохранённые модели" count={wish.length} to={wish.length ? "/wishlist" : undefined} toLabel="Вся доска" />
              {wish.length === 0 ? (
                <Empty text="Нажмите сердечко на карточке товара, и модель появится здесь. Её можно будет примерить в AR в любой момент."
                  cta="Открыть каталог" to="/catalog" />
              ) : (
                <ul className="me-grid">
                  {wish.slice(0, WISH_PREVIEW).map(p => (
                    <li key={p.id} className="me-card">
                      <Link to={`/model/${p.id}`} className="me-card-photo">
                        <img src={p.thumbnail_url || artForCategory(p.category).card} alt={p.name} loading="lazy" />
                      </Link>
                      <p className="me-card-name">{p.name}</p>
                      <Link to={`/model/${p.id}`} className="me-card-cta">Примерить в AR</Link>
                    </li>
                  ))}
                </ul>
              )}
              {wish.length > WISH_PREVIEW && <p className="me-note">Показано {WISH_PREVIEW} из {wish.length}.</p>}
            </section>

            <section className="me-sec" aria-label="Мои комнаты">
              <SectionHead icon={<LayoutGrid size={18} />} title="Мои комнаты" count={cab.rooms_total} to={cab.rooms_total ? "/rooms" : undefined} />
              {cab.rooms.length === 0 ? (
                <Empty text="Примерьте предмет в AR и сохраните его в комнату, например «Гостиная». Комнаты синхронизируются между вашими устройствами."
                  cta="Начать с каталога" to="/catalog" />
              ) : (
                <ul className="me-rooms">
                  {cab.rooms.map(r => (
                    <li key={r.id}>
                      <Link to={`/rooms/${r.id}`} className="me-room">
                        <span className={`me-room-cover me-room-cover--${Math.min(Math.max(r.covers.length, 1), 4)}`} aria-hidden>
                          {r.covers.length === 0 ? <i /> : r.covers.map((c, i) => <img key={i} src={c} alt="" loading="lazy" />)}
                        </span>
                        <span className="me-room-name">{r.name}</span>
                        <span className="me-room-count">{r.count} {itemsWord(r.count)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="me-sec" aria-label="Недавно примеряли">
              <SectionHead icon={<History size={18} />} title="Недавно примеряли" count={cab.recent_ar.length} />
              {cab.recent_ar.length === 0 ? (
                <Empty text="Здесь будут товары, которые вы примеряли в AR за последние 30 дней. Войдите в аккаунт до примерки, иначе она не привяжется к вам."
                  cta="Примерить что-нибудь" to="/catalog" />
              ) : (
                <ul className="me-grid">
                  {cab.recent_ar.map(p => (
                    <li key={p.id} className="me-card">
                      <Link to={`/model/${p.id}`} className="me-card-photo">
                        <img src={p.thumbnail_url || artForCategory(p.category).card} alt={p.name} loading="lazy" />
                      </Link>
                      <p className="me-card-name">{p.name}</p>
                      <p className="me-card-meta">{ago(p.last_at)}{p.times > 1 ? ` · ${p.times} раз.` : ""}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
