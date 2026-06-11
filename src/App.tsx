import { lazy, Suspense, useState, useEffect, useCallback } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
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
const AdminPage           = lazy(() => import("./pages/AdminPage").then(m => ({ default: m.AdminPage })));
const ReferralsPage       = lazy(() => import("./pages/ReferralsPage").then(m => ({ default: m.ReferralsPage })));
const ImportPage          = lazy(() => import("./pages/ImportPage").then(m => ({ default: m.ImportPage })));
const RoomsPage           = lazy(() => import("./pages/RoomsPage").then(m => ({ default: m.RoomsPage })));
const RoomDetailPage      = lazy(() => import("./pages/RoomDetailPage").then(m => ({ default: m.RoomDetailPage })));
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
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* ── Critical path ── */}
          <Route path="/"                        element={<HomePage />} />
          <Route path="/doors/:category"         element={<CatalogPage />} />
          <Route path="/doors/:category/:manufacturer" element={<CatalogPage />} />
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
          <Route path="/analytics"               element={<AnalyticsPage />} />
          <Route path="/billing"                 element={<BillingPage />} />
          <Route path="/settings"                element={<SettingsPage />} />
          <Route path="/onboarding"              element={<OnboardingPage />} />

          <Route path="/rooms"                   element={<RoomsPage />} />
          <Route path="/rooms/:id"               element={<RoomDetailPage />} />
          <Route path="/ar-history"              element={<ArHistoryPage />} />
          <Route path="/referrals"               element={<ReferralsPage />} />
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
