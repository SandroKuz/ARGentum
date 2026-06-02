import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import { getProduct, getSimilarProducts, getProductColors, type ProductColorRow } from "../lib/api";
import { metrica } from "../lib/metrica";
import { useLocale } from "../hooks/useLocale";
import { useArSession } from "../hooks/useArSession";
import { useAiDesigner } from "../hooks/useAiDesigner";
import { useModelTint, useModelDoubleSide } from "../hooks/useModelTint";
import { ColorPicker } from "../components/ColorPicker";
import { ArCustomize, DEFAULT_CUSTOMIZE, type CustomizeState } from "../components/ArCustomize";
import { MetaTags } from "../components/MetaTags";
import { ArConfetti } from "../components/ArConfetti";
import { PaywallModal } from "../components/PaywallModal";
import { MeasurementGuide } from "../components/MeasurementGuide";
import { ArOverlay } from "../components/ArOverlay";
import { BeforeAfter } from "../components/BeforeAfter";
import { ShareBonus } from "../components/ShareBonus";
import { SocialShareMenu } from "../components/SocialShareMenu";
import { AhaMoment } from "../components/AhaMoment";
import { ProductReviews } from "../components/ProductReviews";
import { InquiryModal } from "../components/InquiryModal";
import { ArOnboarding } from "../components/ArOnboarding";
import { MaterialFactsSheet } from "../components/MaterialFactsSheet";
import { ArPushNudge } from "../components/ArPushNudge";
import { ModelHeader } from "../components/ModelViewer/ModelHeader";
import { ModelSheet } from "../components/ModelViewer/ModelSheet";
import { ArPlacedBar } from "../components/ModelViewer/ArPlacedBar";
import { formatPrice } from "../lib/utils";
import type { ModelViewerElement } from "@google/model-viewer";
import type { Product, Discount } from "../types";
import "@google/model-viewer";

// Visible build stamp so we can confirm from the phone WHICH build is running
// on the product page (the /ar-test BUILD_TAG only covers that page). Shown in
// the AR-fallback diagnostic line. Must match ArTestPage BUILD_TAG per deploy.
const PAGE_BUILD = "ar-mv-32";

// nginx serves /models/*.glb with `Cache-Control: public, immutable` for 30d,
// so when a model file's CONTENT changes at the same URL, devices that cached
// the old bytes keep serving them. Bump this to force a fresh fetch after a
// model is re-exported/fixed. (Plain version query — Scene Viewer handles it.)
const MODEL_REV = "13";
function rev(url: string) {
  if (!url || url.startsWith("pending:")) return url;
  return url + (url.includes("?") ? "&" : "?") + "rev=" + MODEL_REV;
}

function sellerName(slug: string) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

/* ── Photo-first landing — "Пришел, увидел, купил" ── */
function PhotoHero({
  product, backUrl, onTryAR, onView3D,
}: { product: Product; backUrl: string; onTryAR: () => void; onView3D: () => void }) {
  return (
    <div className="ph-hero">
      <Link to={backUrl} className="ph-back" aria-label="Назад">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
      <div className="ph-photo-wrap">
        {product.thumbnail_url
          ? <img src={product.thumbnail_url} alt={product.name} className="ph-photo" />
          : <div className="ph-photo-placeholder">
              <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
              </svg>
            </div>}
        <span className="ph-ar-badge">WebAR</span>
      </div>
      <div className="ph-info">
        <h1 className="ph-name">{product.name}</h1>
        <p className="ph-tagline">Посмотри как впишется — до покупки</p>
        <button className="ph-cta-primary" onClick={onTryAR}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          Примерить в AR
        </button>
        <button className="ph-cta-secondary" onClick={onView3D}>
          Посмотреть в 3D
        </button>
        <p className="ph-hint">Без приложений · наведи камеру телефона</p>
      </div>
    </div>
  );
}

export function ModelPage() {
  const { id, sellerSlug } = useParams<{ id: string; sellerSlug?: string }>();
  const [searchParams] = useSearchParams();
  const ref = sellerSlug ?? searchParams.get("ref") ?? undefined;
  const autoAr = searchParams.get("ar") === "1";
  const isReferral = Boolean(sellerSlug);
  const navigate = useNavigate();
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const arProxyRef = useRef<HTMLButtonElement | null>(null);
  // Photo-first landing flow: show the still photo + CTAs before mounting the
  // heavy 3D viewer. Tapping "Посмотреть в 3D" needs to swap into the full
  // page AND scroll/fullscreen the viewer once it's mounted — pendingView3D
  // signals that intent across the render boundary.
  const [photoMode, setPhotoMode] = useState(() => searchParams.get("ar") !== "1");
  const pendingView3D = useRef(false);
  // "Примерить в AR" on the photo hero switches to the full page (mounting the
  // model-viewer) and wants AR to launch — but only AFTER the viewer mounts and
  // the model loads. Launching synchronously hit ref=null / canActivateAR=false
  // because the viewer wasn't ready (user screenshots). pendingAR defers it.
  const pendingAR = useRef(false);

  const [product, setProduct] = useState<Product | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [loading, setLoading] = useState(true);
  const [similarProducts, setSimilarProducts] = useState<Product[]>([]);
  // Three bottom-sheet modals are mutually exclusive in UX — collapse into one enum.
  type Sheet = "measure" | "inquiry" | "material-facts" | null;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [arPlacement, setArPlacement] = useState<"floor" | "wall">("floor");
  // Buyer-selected tint (null = original GLB colour). Persists for the AR
  // session — propagated into the model-viewer scene graph by useModelTint.
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [productColors, setProductColors] = useState<ProductColorRow[]>([]);
  const [customize, setCustomize] = useState<CustomizeState>(DEFAULT_CUSTOMIZE);
  // Re-enabled: the isolation test proved these hooks were NOT the cause (AR
  // still failed with them off). The real blocker was loading="lazy" +
  // load-poll not re-running on viewer mount. Colour picker needs the tint.
  useModelTint(viewerRef, selectedHex);
  useModelDoubleSide(viewerRef);

  const {
    arStatus, arWasPlaced, arSupported, arStarted, arLoading,
    showPaywall, setShowPaywall,
    showConfetti, setShowConfetti,
    showScanHint,
    arFailed, dismissArFailed, arFailReason,
    handleArStart,
  } = useArSession(product, viewerRef, isReferral, arProxyRef);

  const { aiState, setAiState, aiRec, handleAiDesigner } = useAiDesigner();
  const { t } = useLocale();
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [modelErrInfo, setModelErrInfo] = useState("");

  // Track 3D load so the viewer never sits as a blank box.
  // Use POLLING on `el.loaded` rather than the "load" event: model-viewer can
  // fire the event before our listener attaches (race), and useArSession
  // re-creates listeners when `product` changes, widening the gap. On /ar-test
  // there's no surrounding effect churn so events arrive in time; on the
  // product page they were getting dropped → modelReady stayed false →
  // canActivateAR=false → AR fallback. Polling is bullet-proof against this.
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    setModelReady(false); setModelError(false); setModelErrInfo("");
    let cancelled = false;
    let retried = false;
    let pollDeadline = Date.now() + 30_000; // 30s budget — generous on slow networks
    const tick = () => {
      if (cancelled) return;
      if ((el as unknown as { loaded?: boolean }).loaded) { setModelReady(true); return; }
      if (Date.now() > pollDeadline) {
        if (!retried && product?.model_url && !product.model_url.startsWith("pending:")) {
          retried = true;
          const sep = product.model_url.includes("?") ? "&" : "?";
          el.setAttribute("src", `${product.model_url}${sep}r=${Date.now()}`);
          pollDeadline = Date.now() + 30_000;
        } else {
          setModelError(true);
          setModelErrInfo("loadtimeout");
          return;
        }
      }
      window.setTimeout(tick, 200);
    };
    tick();
    // Still listen to "error" — fast-fail rather than waiting for the timeout.
    const onErr = (e: Event) => {
      const d = (e as CustomEvent<{ type?: string; sourceError?: { message?: string } }>).detail;
      if (d?.type === "webglcontextlost") return;
      if (!retried && product?.model_url && !product.model_url.startsWith("pending:")) {
        retried = true;
        const sep = product.model_url.includes("?") ? "&" : "?";
        el.setAttribute("src", `${product.model_url}${sep}r=${Date.now()}`);
        return;
      }
      setModelError(true);
      setModelErrInfo(d?.type || d?.sourceError?.message || "loadfailure");
    };
    el.addEventListener("error", onErr);
    return () => { cancelled = true; el.removeEventListener("error", onErr); };
    // Depend on photoMode too: the <model-viewer> isn't in the DOM while the
    // photo hero is shown (viewerRef.current === null), so this effect bails
    // early on first run. When the user taps "Примерить в AR"/"3D", photoMode
    // flips false and the viewer mounts — re-run so polling actually starts.
    // Without this, modelReady stayed false forever → "3D грузит" + AR fallback.
  }, [product?.model_url, photoMode]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProduct(id, ref)
      .then(data => { setProduct(data.product); setDiscount(data.discount); setLoading(false); })
      .catch(() => navigate("/", { replace: true }));
  }, [id, ref, navigate]);

  useEffect(() => {
    if (!product) return;
    metrica.productView(product.id, product.category);
    let alive = true;
    getSimilarProducts(product.id).then(r => { if (alive) setSimilarProducts(r); }).catch(() => {});
    // Load seller-defined colour palette; fall back to RAL-only inside ColorPicker.
    getProductColors(product.id).then(r => { if (alive) setProductColors(r); }).catch(() => {});
    return () => { alive = false; };
  }, [product?.id]);

  // Universal 3D inspection — fullscreen the model-viewer (rotate/zoom with
  // camera-controls). Works on every device; the reliable counterpart to AR
  // when Scene Viewer is unavailable/broken (e.g. MIUI). Fullscreen API needs
  // a user gesture, which the button click provides.
  const handleView3D = () => {
    const el = viewerRef.current;
    if (!el) return;
    if (product) metrica.model3dView(product.id);
    const req = el.requestFullscreen?.bind(el)
      ?? (el as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen?.bind(el);
    if (req) {
      Promise.resolve(req()).catch(() => { el.scrollIntoView({ behavior: "smooth", block: "start" }); });
    } else {
      // iOS Safari blocks element fullscreen — bring the viewer into view and
      // let the user rotate it inline (camera-controls already enabled).
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Auto-start AR if ?ar=1 — only once the model is actually loaded and AR is
  // available (mobile). On desktop the sheet's QR panel guides to the phone.
  const autoArFired = useRef(false);
  useEffect(() => {
    if (autoAr && product && !loading && arSupported !== false && modelReady && !autoArFired.current) {
      autoArFired.current = true;
      handleArStart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAr, product, loading, arSupported, modelReady]);

  // After the photo hero swaps to the full page (mounting the viewer), run the
  // deferred intent once the model is actually loaded — AR or 3D. This is the
  // fix for the "can=false / ref=null" screenshots: we no longer launch AR
  // before model-viewer is ready.
  useEffect(() => {
    if (photoMode || !modelReady) return;
    if (pendingAR.current) {
      pendingAR.current = false;
      handleArStart();
    } else if (pendingView3D.current) {
      pendingView3D.current = false;
      handleView3D();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoMode, modelReady]);

  if (loading || !product) {
    return (
      <div className="page model-page model-skeleton">
        <div className="model-skeleton-viewer" />
        <div className="model-skeleton-sheet">
          <div className="skeleton model-skeleton-title" />
          <div className="skeleton model-skeleton-price" />
          <div className="skeleton model-skeleton-dims" />
          <div className="skeleton model-skeleton-btn" />
          <div className="skeleton model-skeleton-btn2" />
        </div>
      </div>
    );
  }

  const backUrl = `/doors/${product.category}`;
  const inAr = arStatus === "scanning" || arStatus === "placed";

  // Photo-first landing — show before triggering AR/3D
  if (photoMode && !autoAr) {
    return (
      <div className="page model-page">
        <MetaTags
          title={product.name}
          description={`${product.name} — примерьте в AR у себя дома, без приложений. ARdesign — WebAR примерка в браузере.`}
          image={`https://ardesign.by/og/product/${product.id}.svg`}
          url={`https://ardesign.by/model/${product.id}`}
        />
        <PhotoHero
          product={product}
          backUrl={backUrl}
          onTryAR={() => { pendingAR.current = true; setPhotoMode(false); }}
          onView3D={() => { pendingView3D.current = true; setPhotoMode(false); }}
        />
      </div>
    );
  }

  return (
    <div className="page model-page">
      <MetaTags
        title={product.name}
        description={`${product.name} — примерьте в AR у себя дома, без приложений. ARdesign — WebAR примерка в браузере.`}
        // Dynamic OG card with name + dims + price; falls back gracefully on
        // platforms that strip SVG (VK/TG) until we ship Sharp+R2 PNG cache.
        image={`https://ardesign.by/og/product/${product.id}.svg`}
        url={`https://ardesign.by/model/${product.id}`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: product.description,
          image: product.thumbnail_url ?? "https://ardesign.by/og-image.jpg",
          sku: `ARD-${product.id}`,
          category: product.category === "entrance" ? "Входные двери" : "Межкомнатные двери",
          brand: product.manufacturer_name ? { "@type": "Brand", name: product.manufacturer_name } : undefined,
          offers: {
            "@type": "Offer",
            url: `https://ardesign.by/model/${product.id}`,
            priceCurrency: "BYN",
            price: product.price,
            availability: "https://schema.org/InStock",
            seller: { "@type": "Organization", name: "ARdesign" },
          },
          additionalProperty: [
            { "@type": "PropertyValue", name: "Ширина", value: `${product.width_mm} мм` },
            { "@type": "PropertyValue", name: "Высота", value: `${product.height_mm} мм` },
            { "@type": "PropertyValue", name: "Глубина", value: `${product.depth_mm} мм` },
          ],
        }}
      />

      {!inAr && <ModelHeader product={product} backUrl={backUrl} />}

      {/* Full-height 3D viewer */}
      <div className="model-viewer-fill">
        {product.model_url?.startsWith("pending:") && (
          <div className="model-pending-overlay">
            <div className="model-pending-spinner" />
            <p className="model-pending-title">3D модель генерируется</p>
            <p className="model-pending-sub">Обычно занимает 1–2 минуты. Обновите страницу чуть позже.</p>
          </div>
        )}
        {/* AR confirmed working (build ar-mv-28). Production attributes
            restored on top of the proven base. KEY: loading="eager" +
            reveal="auto" are load-forcing and MUST stay — without them the
            viewer never loads while nested in the flex container. ar-scale=
            "fixed" keeps the door at real size; ar-placement="floor" so it
            stands on the floor (wall placement fails on no-depth devices). */}
        <model-viewer
          ref={viewerRef}
          id="ar-viewer"
          src={product.model_url?.startsWith("pending:") ? undefined : rev(product.model_url)}
          ios-src={product.model_url?.startsWith("pending:") || !product.model_url ? undefined : rev(product.model_url.replace(/\.glb(\?.*)?$/i, ".usdz"))}
          ar=""
          ar-modes="webxr scene-viewer quick-look"
          ar-scale="fixed"
          ar-placement="floor"
          camera-controls=""
          touch-action="pan-y"
          loading="eager"
          reveal="auto"
          auto-rotate=""
          auto-rotate-delay="0"
          rotation-per-second="22deg"
          interaction-prompt="none"
          environment-image="neutral"
          exposure="1.05"
          shadow-intensity="1.2"
          shadow-softness="1"
          tone-mapping="neutral"
          style={{ width: "100%", height: "100%", backgroundColor: "#0b0e18" }}
        >
          {/* Native AR slot button — model-viewer binds its OWN click handler
              here, which is the path /ar-test uses successfully. Our orange CTA
              programmatically clicks this via arProxyRef. Transparent + non-
              interactive so it doesn't block model rotation, but slotted (NOT
              display:none) so model-viewer actually wires it. */}
          <button
            slot="ar-button"
            ref={arProxyRef}
            style={{ position: "absolute", right: 12, bottom: 12, width: 1, height: 1, opacity: 0, border: "none", background: "transparent", pointerEvents: "none" }}
            aria-hidden="true"
            tabIndex={-1}
          />
        </model-viewer>

        {!modelReady && !modelError && !product.model_url?.startsWith("pending:") && (
          <div className="model-loading-overlay" aria-hidden>
            <div className="model-loading-spinner" />
            <p className="model-loading-text">Загружаем 3D…</p>
          </div>
        )}
        {modelError && (
          <div className="model-loading-overlay">
            {product.thumbnail_url
              ? <img src={product.thumbnail_url} alt={product.name} className="model-err-thumb" />
              : <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" /></svg>}
            <p className="model-loading-text">3D пока недоступно — можно заказать по кнопке ниже</p>
            <button
              className="model-retry-btn"
              onClick={() => {
                const el = viewerRef.current;
                if (!el || !product.model_url) return;
                setModelError(false); setModelErrInfo("");
                el.setAttribute("src", `${product.model_url}${product.model_url.includes("?") ? "&" : "?"}r=${Date.now()}`);
              }}
            >Повторить</button>
            {modelErrInfo && <p className="model-err-code">{modelErrInfo}</p>}
          </div>
        )}

        {/* Honest fallback: Scene Viewer не отрисовал AR (краш Google app на
            Xiaomi/MIUI, нет ARCore, etc). Не извиняемся — переводим внимание
            на 3D-модель прямо на странице, она уже есть. */}
        {arFailed && (() => {
          const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
          const isXiaomi = /xiaomi|redmi|poco|miui|hyperos/i.test(ua);
          return (
          <div className="ar-failed-overlay" role="dialog" aria-modal="true">
            <div className="ar-failed-card">
              <div className="ar-failed-icon">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.27 6.96 8.73 5.05 8.73-5.05"/><path d="M12 22.08V12"/>
                </svg>
              </div>
              <h3 className="ar-failed-title">
                {isXiaomi ? "На Xiaomi AR-сервис Google нестабилен" : "AR на этом устройстве недоступен"}
              </h3>
              <p className="ar-failed-sub">
                {isXiaomi
                  ? "Это известная проблема MIUI/HyperOS — приложение Google падает в AR-режиме на части моделей Xiaomi. Не у нас, у Google. Зато модель полностью доступна в 3D — крути её, рассматривай детали."
                  : "Зато 3D-модель прямо тут — крути пальцем, рассматривай детали. А «примерить в комнате» можно открыть на телефоне с рабочим ARCore."}
              </p>
              <div className="ar-failed-actions">
                <button className="ar-failed-btn ar-failed-btn--primary" onClick={() => { dismissArFailed(); handleView3D(); }}>
                  Крутить в 3D
                </button>
                {!isXiaomi && (
                  <a className="ar-failed-btn ar-failed-btn--ghost" href="https://play.google.com/store/apps/details?id=com.google.ar.core" target="_blank" rel="noopener noreferrer">
                    Обновить ARCore
                  </a>
                )}
              </div>
              <p style={{ marginTop: 14, fontSize: 11, lineHeight: 1.4, color: "rgba(245,247,252,.4)", fontFamily: "monospace", wordBreak: "break-word" }}>
                build={PAGE_BUILD}{arFailReason ? ` · ${arFailReason}` : ""}
              </p>
            </div>
          </div>
          );
        })()}

        {arStatus === "scanning" && (
          <ArOnboarding visible={true} onDismiss={() => {}} />
        )}

        {arStatus === "scanning" && (
          <div className="ar-scan-overlay">
            <div className="ar-scan-ring" />
            {/* Phone tilt icon */}
            <svg className="ar-scan-phone" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="10" y="2" width="16" height="28" rx="4" stroke="white" strokeWidth="2.2" fill="none" />
              <circle cx="18" cy="26" r="2" fill="white" fillOpacity=".7" />
            </svg>
            <div className={`ar-scan-badge ${showScanHint ? "ar-scan-badge--hint" : ""}`}>
              <span className="ar-scan-hint">
                {showScanHint
                  ? "Поверхность не найдена"
                  : arPlacement === "wall" ? t("product.ar_scan_wall") : t("product.ar_scan_floor")}
              </span>
              <span className="ar-scan-sub">
                {showScanHint
                  ? "Отойдите от объектов, медленно наведите камеру на пол при хорошем освещении"
                  : t("product.ar_scan_sub")}
              </span>
            </div>
          </div>
        )}

        {/* Reset placement button — fixes pain point #10: no undo/reset */}
        {arStatus === "placed" && (
          <button
            className="ar-reset-btn"
            onClick={() => viewerRef.current?.activateAR()}
            aria-label={t("product.ar_reset")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            {t("product.ar_reset")}
          </button>
        )}

        {/* Share button — viral loop: user shares AR screenshot with friends */}
        {arStatus === "placed" && (
          <button
            className="ar-share-fab"
            aria-label="Поделиться"
            onClick={async () => {
              const shareData: ShareData = {
                title: `${product?.name} — примерь у себя дома`,
                text: `Смотри как выглядит "${product?.name}" у меня в комнате! Примерь сам — без приложения.`,
                url: window.location.href,
              };
              if (navigator.canShare?.(shareData)) {
                try { await navigator.share(shareData); } catch { /* cancelled */ }
              } else {
                await navigator.clipboard.writeText(window.location.href).catch(() => {});
                import("../hooks/useToast").then(({ toast }) => toast.info("Ссылка скопирована!", "🔗"));
              }
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            <span>Поделиться</span>
          </button>
        )}

        <ArOverlay viewerRef={viewerRef} visible={arStatus === "placed"} />
      </div>

      {isReferral && !inAr && (
        <div className="seller-ref-banner">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>{t("product.recommended")} <strong>{sellerName(sellerSlug!)}</strong></span>
          <span className="seller-ref-free">{t("product.ar_free")}</span>
        </div>
      )}

      {!inAr && (
        <div className="model-color-section">
          <p className="model-color-label">Цвет в AR</p>
          <ColorPicker
            productColors={productColors}
            value={selectedHex}
            onChange={setSelectedHex}
          />
        </div>
      )}

      {!inAr && (
        <ModelSheet
          product={product}
          discount={discount}
          arStarted={arStarted}
          arSupported={arSupported}
          arLoading={arLoading}
          arPlacement={arPlacement}
          onArStart={handleArStart}
          onArPlacementChange={setArPlacement}
          onMeasure={() => setSheet("measure")}
          onInquiry={() => setSheet("inquiry")}
          onMaterialFacts={() => setSheet("material-facts")}
          onAiGuide={() => handleAiDesigner(product.name, product.category)}
          showBeforeAfter={showBeforeAfter}
          onToggleBeforeAfter={() => setShowBeforeAfter(v => !v)}
        />
      )}

      <ArPlacedBar
        product={product}
        sellerSlug={sellerSlug}
        similarProducts={similarProducts}
        arStatus={arStatus}
        aiState={aiState}
        setAiState={setAiState}
        aiRec={aiRec}
        onAiDesigner={() => handleAiDesigner(product.name, product.category)}
        viewerRef={viewerRef}
      />

      {arWasPlaced && !inAr && (
        <div style={{ padding: "12px 20px 0", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <ShareBonus productName={product.name} productId={product.id} />
          {/* Channel-specific deep links — pre-filled copy per platform, fires
              metrica.share(channel) so we know which channels actually drive
              virality (vs generic navigator.share which is opaque). */}
          <SocialShareMenu productName={product.name} productId={product.id} />
        </div>
      )}

      {!inAr && showBeforeAfter && (
        <div className="model-ba-wrap">
          <BeforeAfter
            modelUrl={product.model_url}
            thumbnail={product.thumbnail_url}
            productName={product.name}
          />
        </div>
      )}

      <ArPushNudge arPlaced={arWasPlaced} productName={product.name} />
      <AhaMoment visible={arWasPlaced} />

      {showConfetti && <ArConfetti onDone={() => setShowConfetti(false)} />}
      {showPaywall && <PaywallModal onClose={() => setShowPaywall(false)} />}
      {sheet === "measure" && (
        <MeasurementGuide
          spec={{ width_mm: product.width_mm, height_mm: product.height_mm, depth_mm: product.depth_mm, name: product.name }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "inquiry" && (
        <InquiryModal
          productId={product.id}
          productName={product.name}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "material-facts" && (
        <MaterialFactsSheet
          product={product}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
