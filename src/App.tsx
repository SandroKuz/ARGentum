import { Routes, Route, Navigate } from "react-router-dom";
import { SessionContext, useSessionProvider } from "./hooks/useSession";
import { HomePage } from "./pages/HomePage";
import { CatalogPage } from "./pages/CatalogPage";
import { ModelPage } from "./pages/ModelPage";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { AddProductPage } from "./pages/AddProductPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { BillingPage } from "./pages/BillingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { OfertaPage } from "./pages/legal/OfertaPage";
import { PrivacyPage } from "./pages/legal/PrivacyPage";
import { SellerAgreementPage } from "./pages/legal/SellerAgreementPage";

export default function App() {
  const session = useSessionProvider();

  return (
    <SessionContext.Provider value={session}>
      <Routes>
        {/* ── Core ── */}
        <Route path="/" element={<HomePage />} />
        <Route path="/doors/:category" element={<CatalogPage />} />
        <Route path="/doors/:category/:manufacturer" element={<CatalogPage />} />

        {/* ── Product / AR ── */}
        <Route path="/model/:id" element={<ModelPage />} />
        <Route path="/m/:id" element={<ModelPage />} />

        {/* ── Auth ── */}
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />

        {/* ── Seller / Dashboard ── */}
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/add-product" element={<AddProductPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/settings" element={<SettingsPage />} />

        {/* ── Onboarding ── */}
        <Route path="/onboarding" element={<OnboardingPage />} />

        {/* ── Legal ── */}
        <Route path="/legal/oferta" element={<OfertaPage />} />
        <Route path="/legal/privacy" element={<PrivacyPage />} />
        <Route path="/legal/seller-agreement" element={<SellerAgreementPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionContext.Provider>
  );
}
