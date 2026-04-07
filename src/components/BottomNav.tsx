/**
 * Bottom tab navigation — shown on mobile (hidden on desktop via CSS).
 * Only renders for authenticated users (sellers) or on buyer-facing pages.
 */
import { Link, useLocation } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useWishlist } from "../hooks/useWishlist";
import type { ReactNode } from "react";

interface NavTab {
  to: string;
  label: string;
  active: boolean;
  icon: ReactNode;
  primary?: boolean;
  badge?: number;
}

export function BottomNav() {
  const { user } = useSession();
  const { count: wishCount } = useWishlist();
  const { pathname } = useLocation();

  // Hide inside AR viewer (full-screen)
  if (pathname.startsWith("/model/") || pathname.startsWith("/m/") || pathname.startsWith("/s/")) return null;
  // Hide on auth / onboarding flows
  if (["/login", "/register", "/onboarding"].includes(pathname)) return null;

  const isSeller = user?.role === "seller";

  const buyerTabs: NavTab[] = [
    {
      to: "/",
      label: "Главная",
      active: pathname === "/",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
    },
    {
      to: "/doors/entrance",
      label: "Каталог",
      active: pathname.startsWith("/doors"),
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="2" width="18" height="20" rx="2" />
          <path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
        </svg>
      ),
    },
    {
      to: "/wishlist",
      label: "Избранное",
      active: pathname === "/wishlist",
      badge: wishCount > 0 ? wishCount : undefined,
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      ),
    },
    {
      to: user ? "/settings" : "/login",
      label: user ? "Профиль" : "Войти",
      active: pathname === "/settings" || pathname === "/login",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
  ];

  const sellerTabs: NavTab[] = [
    {
      to: "/dashboard",
      label: "Дашборд",
      active: pathname === "/dashboard",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      ),
    },
    {
      to: "/doors/entrance",
      label: "Каталог",
      active: pathname.startsWith("/doors"),
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="2" width="18" height="20" rx="2" />
          <path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
        </svg>
      ),
    },
    {
      to: "/add-product",
      label: "Добавить",
      active: pathname === "/add-product",
      primary: true,
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      ),
    },
    {
      to: "/analytics",
      label: "Аналитика",
      active: pathname === "/analytics",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      ),
    },
    {
      to: "/settings",
      label: "Профиль",
      active: pathname === "/settings",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
  ];

  const tabs = isSeller ? sellerTabs : buyerTabs;

  return (
    <nav className="bottom-nav" role="navigation" aria-label="Навигация">
      {tabs.map(tab => (
        <Link
          key={tab.to}
          to={tab.to}
          className={`bottom-nav-item ${tab.active ? "bottom-nav-item-active" : ""} ${tab.primary ? "bottom-nav-item-primary" : ""}`}
          aria-current={tab.active ? "page" : undefined}
        >
          <span className="bottom-nav-icon" style={{ position: "relative" }}>
            {tab.icon}
            {(tab.badge ?? 0) > 0 && (
              <span className="bottom-nav-badge">{tab.badge}</span>
            )}
          </span>
          <span className="bottom-nav-label">{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
