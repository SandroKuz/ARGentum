import { Routes, Route, Navigate } from "react-router-dom";
import { SessionContext, useSessionProvider } from "./hooks/useSession";
import { HomePage } from "./pages/HomePage";
import { CatalogPage } from "./pages/CatalogPage";
import { ModelPage } from "./pages/ModelPage";
import { AuthPage } from "./pages/AuthPage";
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
        {/* Legacy route — manufacturer in URL still works, just ignores manufacturer segment */}
        <Route path="/doors/:category/:manufacturer" element={<CatalogPage />} />

        {/* ── Product / AR ── */}
        <Route path="/model/:id" element={<ModelPage />} />
        <Route path="/m/:id" element={<ModelPage />} />

        {/* ── Auth ── */}
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />

        {/* ── Legal ── */}
        <Route path="/legal/oferta" element={<OfertaPage />} />
        <Route path="/legal/privacy" element={<PrivacyPage />} />
        <Route path="/legal/seller-agreement" element={<SellerAgreementPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionContext.Provider>
  );
}
