/**
 * Bottom tab navigation — shown on mobile (hidden on desktop via CSS).
 * Only renders for authenticated users (sellers) or on buyer-facing pages.
 */
import { Link, useLocation } from "react-router-dom";
import { Home, Heart, User, LayoutGrid, Plus, BarChart2, Search, House, type LucideIcon } from "lucide-react";
import { useSession } from "../hooks/useSession";
import { useWishlist } from "../hooks/useWishlist";
import type { ReactNode } from "react";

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

  // Hide inside AR viewer (full-screen)
  if (pathname.startsWith("/model/") || pathname.startsWith("/m/") || pathname.startsWith("/s/")) return null;
  // Hide on auth / onboarding flows
  if (["/login", "/register", "/onboarding"].includes(pathname)) return null;

  const isSeller = user?.role === "seller";

  const buyerTabs: NavTab[] = [
    { to: "/", label: "Главная", active: pathname === "/", icon: Home },
    { to: "/doors/entrance", label: "Каталог", active: pathname.startsWith("/doors"), icon: DoorIcon },
    { to: "/wishlist", label: "Избранное", active: pathname === "/wishlist", badge: wishCount > 0 ? wishCount : undefined, icon: Heart },
    // "Комнаты" replaces "История AR" — master-prompt rules: zero "AR"
    // jargon in buyer-facing nav, and saved rooms IS the curated history.
    // The /ar-history route remains accessible via URL for sellers.
    { to: "/rooms", label: "Комнаты", active: pathname === "/rooms" || pathname.startsWith("/rooms/"), icon: House },
    { to: user ? "/settings" : "/login", label: user ? "Профиль" : "Войти", active: pathname === "/settings" || pathname === "/login", icon: User },
  ];


  const sellerTabs: NavTab[] = [
    { to: "/dashboard", label: "Дашборд", active: pathname === "/dashboard", icon: LayoutGrid },
    { to: "/doors/entrance", label: "Каталог", active: pathname.startsWith("/doors"), icon: DoorIcon },
    { to: "/add-product", label: "Добавить", active: pathname === "/add-product", primary: true, icon: Plus },
    { to: "/analytics", label: "Аналитика", active: pathname === "/analytics", icon: BarChart2 },
    { to: "/settings", label: "Профиль", active: pathname === "/settings", icon: User },
  ];

  const tabs = isSeller ? sellerTabs : buyerTabs;

  return (
    <nav className="bottom-nav" role="navigation" aria-label="Навигация">
      {tabs.map(tab => (
        <Link
          key={tab.to}
          to={tab.to}
          viewTransition
          className={`bottom-nav-item ${tab.active ? "bottom-nav-item-active" : ""} ${tab.primary ? "bottom-nav-item-primary" : ""}`}
          aria-current={tab.active ? "page" : undefined}
        >
          <span className="bottom-nav-icon" style={{ position: "relative" }}>
            <NavIcon icon={tab.icon} />
            {(tab.badge ?? 0) > 0 && (
              <span className="bottom-nav-badge">{tab.badge}</span>
            )}
          </span>
          <span className="bottom-nav-label">{tab.label}</span>
        </Link>
      ))}
      {/* Global search trigger */}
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
