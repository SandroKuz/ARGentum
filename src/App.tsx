import { lazy, Suspense, useState, useEffect, useCallback, useLayoutEffect } from "react";
import { Routes, Route, useLocation, useNavigationType } from "react-router-dom";
import { metrica, initMetrica } from "./lib/metrica";
import { getConsent } from "./components/CookieBanner";
import { SessionContext, useSessionProvider } from "./hooks/useSession";
import { useTheme } from "./hooks/useTheme";
import { useRoomsSync } from "./hooks/useRoomsSync";
import { LocaleContext, createLocaleState } from "./hooks/useLocale";
import { PwaPrompt } from "./components/PwaPrompt";
import { CookieBanner } from "./components/CookieBanner";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastContainer } from "./components/ToastContainer";
import { BottomNav } from "./components/BottomNav";
import { KeyboardHelp } from "./components/KeyboardHelp";
import { GlobalSearch } from "./components/GlobalSearch";

// Critical path — load immediately
import { HomePage }      from "./pages/HomePage";
import { ModelPage }     from "./pages/ModelPage";
import { AuthPage }      from "./pages/AuthPage";
import { CatalogPage }   from "./pages/CatalogPage";
import { CategorySelectPage } from "./pages/CategorySelectPage";
import { DoorsRedirect } from "./pages/DoorsRedirect";
import { WishlistPage }  from "./pages/WishlistPage";
import { NotFoundPage }  from "./pages/NotFoundPage";
import { SellerPage }    from "./pages/SellerPage";
import { TryARPage }     from "./pages/TryARPage";
import { ArTestPage }    from "./pages/ArTestPage";
import { MBarePage }     from "./pages/MBarePage";

// Lazy-load seller/dashboard/settings screens
const DashboardPage  = lazy(() => import("./pages/DashboardPage").then(m => ({ default: m.DashboardPage })));
const AddProductPage  = lazy(() => import("./pages/AddProductPage").then(m => ({ default: m.AddProductPage })));
const MyProductsPage  = lazy(() => import("./pages/MyProductsPage").then(m => ({ default: m.MyProductsPage })));
const QrPlaquePage    = lazy(() => import("./pages/QrPlaquePage").then(m => ({ default: m.QrPlaquePage })));
const AnalyticsPage   = lazy(() => import("./pages/AnalyticsPage").then(m => ({ default: m.AnalyticsPage })));
const BillingPage    = lazy(() => import("./pages/BillingPage").then(m => ({ default: m.BillingPage })));
const SettingsPage   = lazy(() => import("./pages/SettingsPage").then(m => ({ default: m.SettingsPage })));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage").then(m => ({ default: m.OnboardingPage })));
const OfertaPage          = lazy(() => import("./pages/legal/OfertaPage").then(m => ({ default: m.OfertaPage })));
const PrivacyPage         = lazy(() => import("./pages/legal/PrivacyPage").then(m => ({ default: m.PrivacyPage })));
const SellerAgreementPage = lazy(() => import("./pages/legal/SellerAgreementPage").then(m => ({ default: m.SellerAgreementPage })));
const RefundPage          = lazy(() => import("./pages/legal/RefundPage").then(m => ({ default: m.RefundPage })));
const CookiesPage         = lazy(() => import("./pages/legal/CookiesPage").then(m => ({ default: m.CookiesPage })));
const ContactsPage        = lazy(() => import("./pages/legal/ContactsPage").then(m => ({ default: m.ContactsPage })));
const BusinessPage        = lazy(() => import("./pages/BusinessPage").then(m => ({ default: m.BusinessPage })));
const SellerConnectPage   = lazy(() => import("./pages/SellerConnectPage").then(m => ({ default: m.SellerConnectPage })));
const IndustryLandingPage = lazy(() => import("./pages/IndustryLandingPage").then(m => ({ default: m.IndustryLandingPage })));
const AdminPage           = lazy(() => import("./pages/AdminPage").then(m => ({ default: m.AdminPage })));
const ReferralsPage       = lazy(() => import("./pages/ReferralsPage").then(m => ({ default: m.ReferralsPage })));
const InquiriesPage       = lazy(() => import("./pages/InquiriesPage").then(m => ({ default: m.InquiriesPage })));
const ImportPage          = lazy(() => import("./pages/ImportPage").then(m => ({ default: m.ImportPage })));
const RoomsPage           = lazy(() => import("./pages/RoomsPage").then(m => ({ default: m.RoomsPage })));
const RoomDetailPage      = lazy(() => import("./pages/RoomDetailPage").then(m => ({ default: m.RoomDetailPage })));
const SharedRoomPage      = lazy(() => import("./pages/SharedRoomPage").then(m => ({ default: m.SharedRoomPage })));
const ArHistoryPage       = lazy(() => import("./pages/ArHistoryPage").then(m => ({ default: m.ArHistoryPage })));
const LogoPreviewPage     = lazy(() => import("./pages/LogoPreviewPage").then(m => ({ default: m.LogoPreviewPage })));

function PageLoader() {
  return (
    <div style={{ height: "100dvh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="loading-spinner" />
    </div>
  );
}

function MetricaHit() {
  const location = useLocation();
  useEffect(() => { metrica.hit(location.pathname + location.search); }, [location]);
  return null;
}

/**
 * ScrollManager — восстановление позиции прокрутки при back/forward.
 *
 * Архитектурная особенность: body { overflow: hidden }, каждая страница
 * скроллится СВОИМ внутренним контейнером (.home-v3 / .catalog-v3 / .legal-body
 * — все с overflow-y: auto). Поэтому стандартный window.scrollTo и
 * <ScrollRestoration> (только для data-router) не подходят.
 *
 * Механика:
 *  - Один scroll-listener в CAPTURE-фазе на window ловит прокрутку ЛЮБОГО
 *    внутреннего контейнера (scroll не всплывает, но capture его перехватывает).
 *    Позиция пишется в Map по location.key.
 *  - При POP (назад/вперёд) — восстанавливаем сохранённое; контент грузится
 *    лениво (Suspense), поэтому ждём через rAF пока scrollHeight дорастёт.
 *  - При PUSH/REPLACE (новый переход) — прокрутка в начало.
 */
const scrollPositions = new Map<string, number>();
const SCROLL_CACHE_MAX = 40;

function findScroller(): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestH = 0;
  // Кандидаты — корневые контейнеры страниц с реальной прокруткой.
  for (const el of document.querySelectorAll<HTMLElement>("div, main, section")) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 40) {
      if (el.scrollHeight > bestH) { bestH = el.scrollHeight; best = el; }
    }
  }
  return best;
}

function ScrollManager() {
  const location = useLocation();
  const navType = useNavigationType(); // "POP" | "PUSH" | "REPLACE"

  useLayoutEffect(() => {
    const key = location.key;

    // Сохраняем прокрутку текущей страницы при любом внутреннем скролле.
    const onScroll = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof t.scrollTop === "number" && t.scrollHeight > t.clientHeight) {
        scrollPositions.set(key, t.scrollTop);
        if (scrollPositions.size > SCROLL_CACHE_MAX) {
          scrollPositions.delete(scrollPositions.keys().next().value as string);
        }
      }
    };
    window.addEventListener("scroll", onScroll, true); // capture — ловит внутренние скроллы

    // Применяем целевую позицию для НОВОЙ страницы (с ретраями — контент ленивый).
    const target = navType === "POP" ? (scrollPositions.get(key) ?? 0) : 0;
    let raf = 0; let tries = 0;
    const apply = () => {
      const sc = findScroller();
      if (!sc) { if (tries++ < 40) raf = requestAnimationFrame(apply); return; }
      // Ждём, пока страница дорастёт до нужной высоты (lazy images / Suspense).
      if (target > 0 && sc.scrollHeight - sc.clientHeight < target && tries++ < 40) {
        raf = requestAnimationFrame(apply); return;
      }
      sc.scrollTop = target;
    };
    raf = requestAnimationFrame(apply);

    return () => {
      window.removeEventListener("scroll", onScroll, true);
      cancelAnimationFrame(raf);
    };
  }, [location.key, navType]);

  return null;
}

export default function App() {
  const session = useSessionProvider();
  const locale = createLocaleState();
  useTheme();
  // Bridge localStorage rooms ↔ /api/rooms whenever the user signs in. Mounted
  // once at App-level so multiple <useRooms> consumers don't fight.
  useRoomsSync({ user: session.user, loading: session.loading });

  const [searchOpen, setSearchOpen] = useState(false);
  // Stable identities → BottomNav + GlobalSearch don't re-attach effects on every parent render
  const openSearch  = useCallback(() => setSearchOpen(true),  []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  // Boot-time: re-apply previously granted analytics consent (Закон РБ 99-З).
  // First-time visitors stay tracker-free until CookieBanner gets their decision.
  useEffect(() => {
    if (getConsent()?.analytics) initMetrica();
  }, []);

  // Cmd/Ctrl+K → open global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(v => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <LocaleContext.Provider value={locale}>
    <SessionContext.Provider value={session}>
      <ErrorBoundary>
      <MetricaHit />
      <ScrollManager />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* ── Critical path ── */}
          <Route path="/"                        element={<HomePage />} />
          <Route path="/catalog"                 element={<CategorySelectPage />} />
          {/* Старые /doors/* → 301-редирект на чистые /:category (DoorsRedirect). */}
          <Route path="/doors/:category"             element={<DoorsRedirect />} />
          <Route path="/doors/:category/:manufacturer" element={<DoorsRedirect />} />
          {/* Programmatic SEO: 6 BY cities × 4 categories — see src/lib/cities.ts */}
          <Route path="/c/:city/doors/:category"  element={<CatalogPage />} />
          <Route path="/model/:id"               element={<ModelPage />} />
          <Route path="/m/:id"                   element={<ModelPage />} />
          {/* Seller referral — /s/:sellerSlug/:productId → direct AR, free for buyer */}
          <Route path="/s/:sellerSlug/:id"       element={<ModelPage />} />
          {/* Seller public profile — /seller/:slug → all products by this seller */}
          <Route path="/seller/:slug"            element={<SellerPage />} />
          <Route path="/login"                   element={<AuthPage />} />
          <Route path="/register"                element={<AuthPage />} />
          <Route path="/wishlist"                element={<WishlistPage />} />
          <Route path="/try"                     element={<TryARPage />} />
          <Route path="/ar-test"                 element={<ArTestPage />} />
          <Route path="/m-bare/:id"              element={<MBarePage />} />

          {/* ── Lazy seller / dashboard ── */}
          <Route path="/dashboard"               element={<DashboardPage />} />
          <Route path="/add-product"             element={<AddProductPage />} />
          <Route path="/my-products"             element={<MyProductsPage />} />
          <Route path="/qr/:id"                  element={<QrPlaquePage />} />
          <Route path="/analytics"              element={<AnalyticsPage />} />
          <Route path="/billing"                 element={<BillingPage />} />
          <Route path="/settings"                element={<SettingsPage />} />
          <Route path="/onboarding"              element={<OnboardingPage />} />

          <Route path="/rooms"                   element={<RoomsPage />} />
          <Route path="/rooms/:id"               element={<RoomDetailPage />} />
          <Route path="/r/:slug"                 element={<SharedRoomPage />} />
          <Route path="/ar-history"              element={<ArHistoryPage />} />
          <Route path="/referrals"               element={<ReferralsPage />} />
          <Route path="/inquiries"               element={<InquiriesPage />} />
          <Route path="/import"                  element={<ImportPage />} />
          <Route path="/admin"                   element={<AdminPage />} />
          {/* Internal — logo variant chooser; remove after default is locked in */}
          <Route path="/dev/logo"                element={<LogoPreviewPage />} />
          <Route path="/dev/logo-preview"        element={<LogoPreviewPage />} />

          {/* ── Legal (lazy) ── */}
          <Route path="/legal/oferta"            element={<OfertaPage />} />
          <Route path="/legal/privacy"           element={<PrivacyPage />} />
          <Route path="/legal/seller-agreement"  element={<SellerAgreementPage />} />
          <Route path="/legal/refund"            element={<RefundPage />} />
          <Route path="/legal/refund-policy"     element={<RefundPage />} />
          <Route path="/legal/return-policy"     element={<RefundPage />} />
          <Route path="/legal/cookies"           element={<CookiesPage />} />
          <Route path="/legal/contacts"          element={<ContactsPage />} />
          <Route path="/business"                element={<BusinessPage />} />
          <Route path="/dlya-magazinov"          element={<BusinessPage />} />
          {/* 4 микро-лендинга для индустрий — каждый ведёт обратно на /business */}
          <Route path="/dlya-mebeli"             element={<IndustryLandingPage industry="mebel" />} />
          <Route path="/dlya-dverej"             element={<IndustryLandingPage industry="dveri" />} />
          <Route path="/dlya-kuhni"              element={<IndustryLandingPage industry="kuhni" />} />
          <Route path="/dlya-osveshcheniya"      element={<IndustryLandingPage industry="osveshchenie" />} />
          <Route path="/podkljuchenie"           element={<SellerConnectPage />} />
          <Route path="/connect"                 element={<SellerConnectPage />} />
          <Route path="/embed"                   element={<SellerConnectPage />} />

          {/* Чистые URL категорий — /:slug и /:slug/:manufacturer (CatalogPage
              сам проверяет, что :category есть в VALID_CATEGORIES, иначе → /).
              Объявлены ПОСЛЕДНИМИ, чтобы статические /business, /login и т.п.
              забирались раньше. */}
          <Route path="/:category"                 element={<CatalogPage />} />
          <Route path="/:category/:manufacturer"   element={<CatalogPage />} />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <BottomNav onSearchOpen={openSearch} />
      <GlobalSearch open={searchOpen} onClose={closeSearch} />
      <KeyboardHelp />
      <CookieBanner />
      <PwaPrompt />
      <ToastContainer />
      </ErrorBoundary>
    </SessionContext.Provider>
    </LocaleContext.Provider>
  );
}
