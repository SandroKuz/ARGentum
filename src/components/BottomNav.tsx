/**
 * Bottom tab navigation — shown on mobile (hidden on desktop via CSS).
 * Only renders for authenticated users (sellers) or on buyer-facing pages.
 */
import { Link, useLocation } from "react-router-dom";
import { Home, Heart, User, Plus, BarChart2, Search, Inbox, type LucideIcon } from "lucide-react";
import { useSession } from "../hooks/useSession";
import { useWishlist } from "../hooks/useWishlist";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface NavTab {
  to: string;
  label: string;
  active: boolean;
  icon: LucideIcon | (() => ReactNode);
  primary?: boolean;
  badge?: number;
}

// Custom door icon — no lucide equivalent
function DoorIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="2" width="18" height="20" rx="2" />
      <path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
    </svg>
  );
}

function NavIcon({ icon: Icon, size = 22 }: { icon: NavTab["icon"]; size?: number }) {
  if (typeof Icon === "function" && Icon.length === 0) {
    const El = Icon as () => ReactNode;
    return <El />;
  }
  const LI = Icon as LucideIcon;
  return <LI size={size} strokeWidth={2} />;
}

interface BottomNavProps {
  onSearchOpen?: () => void;
}

export function BottomNav({ onSearchOpen }: BottomNavProps = {}) {
  const { user } = useSession();
  const { count: wishCount } = useWishlist();
  const { pathname } = useLocation();

  // ВАЖНО: ВСЕ хуки вызываются БЕЗУСЛОВНО до любого return — иначе при переходе на
  // /model (где nav скрыт) число хуков меняется → React error #310 («fewer
  // hooks than expected»). Скрытие через флаг `hidden` + return В КОНЦЕ.
  const hidden =
    pathname.startsWith("/model/") || pathname.startsWith("/m/") || pathname.startsWith("/s/") ||
    ["/login", "/register", "/onboarding"].includes(pathname);

  // Бизнес-роль = продавец ИЛИ админ. Раньше админ проваливался в buyerTabs
  // и не мог попасть в /admin с телефона — теперь у обоих CRM-навигация.
  const isBusiness = user?.role === "seller" || user?.role === "admin";
  const cabinetPath = user?.role === "admin" ? "/admin" : "/dashboard";
  // Заявки/Аналитика — отдельные страницы; для админа добавляем ?from=admin,
  // чтобы их кнопка «назад» возвращала в /admin (а не в /dashboard).
  const fromQ = user?.role === "admin" ? "?from=admin" : "";

  const buyerTabs: NavTab[] = [
    { to: "/", label: "Главная", active: pathname === "/", icon: Home },
    { to: "/catalog", label: "Каталог", active: pathname.startsWith("/doors") || pathname === "/catalog", icon: DoorIcon },
    { to: "/wishlist", label: "Избранное", active: pathname === "/wishlist", badge: wishCount > 0 ? wishCount : undefined, icon: Heart },
    // «Комнаты» убраны (фидбек 18.06): избранное + скриншоты закрывают эту
    // потребность. Сама страница /rooms жива на случай deep-link, но из нав
    // её не открывают.
    // Покупатель: профиль → личные настройки/аккаунт.
    // Залогиненный покупатель попадает в кабинет /me (настройки — ссылка внутри него).
    { to: user ? "/me" : "/login", label: user ? "Профиль" : "Войти", active: pathname === "/me" || pathname === "/settings" || pathname === "/login", icon: User },
  ];

  // Продавец/админ: профиль (User-иконка) ведёт в ЛИЧНЫЙ КАБИНЕТ, а не в
  // настройки (фидбек: «при нажатии на профиль — в кабинет»). Настройки теперь
  // пункт внутри кабинета, а не отдельная шестерёнка.
  const businessTabs: NavTab[] = [
    { to: "/catalog", label: "Каталог", active: pathname.startsWith("/doors") || pathname === "/catalog", icon: DoorIcon },
    { to: `/analytics${fromQ}`, label: "Аналитика", active: pathname === "/analytics", icon: BarChart2 },
    { to: "/add-product", label: "Добавить", active: pathname === "/add-product", primary: true, icon: Plus },
    { to: `/inquiries${fromQ}`, label: "Заявки", active: pathname === "/inquiries", icon: Inbox },
    { to: cabinetPath, label: "Кабинет", active: pathname === cabinetPath, icon: User },
  ];

  const tabs = isBusiness ? businessTabs : buyerTabs;

  // iPhone 17 Pro vibe — liquid-pill индикатор, скользящий за активным табом.
  const navRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const [pill, setPill] = useState<{ x: number; w: number; visible: boolean }>({ x: 0, w: 0, visible: false });
  const activeIdx = tabs.findIndex(t => t.active);

  useLayoutEffect(() => {
    if (hidden) return;
    const nav = navRef.current;
    const el = activeIdx >= 0 ? itemRefs.current[activeIdx] : null;
    if (!nav || !el) { setPill(p => ({ ...p, visible: false })); return; }
    const nb = nav.getBoundingClientRect();
    const eb = el.getBoundingClientRect();
    setPill({ x: eb.left - nb.left + eb.width / 2, w: 56, visible: true });
  }, [activeIdx, tabs.length, pathname, hidden]);

  // Re-measure on viewport resize (orientation change, foldables).
  useEffect(() => {
    if (hidden) return;
    const onResize = () => {
      const nav = navRef.current;
      const el = activeIdx >= 0 ? itemRefs.current[activeIdx] : null;
      if (!nav || !el) return;
      const nb = nav.getBoundingClientRect();
      const eb = el.getBoundingClientRect();
      setPill({ x: eb.left - nb.left + eb.width / 2, w: 56, visible: true });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeIdx, hidden]);

  // Early return AFTER all hooks — safe (hook count stable across renders).
  if (hidden) return null;

  return (
    <nav className="bottom-nav" role="navigation" aria-label="Навигация" ref={navRef}>
      {/* Liquid-glass pill, скользящий за активным табом (iPhone 17 Pro vibe).
          Centered via translateX(-50%) от середины активного item'а. */}
      <span
        className={`bottom-nav-pill ${pill.visible ? "is-visible" : ""}`}
        style={{ transform: `translateX(${pill.x}px) translateX(-50%)`, width: pill.w }}
        aria-hidden="true"
      />
      {tabs.map((tab, i) => (
        <Link
          key={tab.to}
          to={tab.to}
          viewTransition
          ref={el => { itemRefs.current[i] = el; }}
          className={`bottom-nav-item ${tab.active ? "bottom-nav-item-active" : ""} ${tab.primary ? "bottom-nav-item-primary" : ""}`}
          aria-current={tab.active ? "page" : undefined}
          // Подписи скрыты CSS (только иконки) → имя ссылки для скринридера.
          aria-label={(tab.badge ?? 0) > 0 ? `${tab.label}: ${tab.badge}` : tab.label}
        >
          <span className="bottom-nav-icon" aria-hidden="true">
            <NavIcon icon={tab.icon} />
            {(tab.badge ?? 0) > 0 && (
              <span className="bottom-nav-badge">{tab.badge}</span>
            )}
          </span>
          <span className="bottom-nav-label">{tab.label}</span>
        </Link>
      ))}
      {/* Global search trigger — separate (overlay, not a route) */}
      <button
        className="bottom-nav-item bottom-nav-search"
        onClick={onSearchOpen}
        aria-label="Поиск"
      >
        <span className="bottom-nav-icon"><Search size={22} strokeWidth={2} /></span>
        <span className="bottom-nav-label">Поиск</span>
      </button>
    </nav>
  );
}
