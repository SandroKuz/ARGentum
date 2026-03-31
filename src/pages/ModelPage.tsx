import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, Link, useNavigate } from "react-router-dom";
import { getProduct, getProducts, trackArView } from "../lib/api";
import { useSession } from "../hooks/useSession";
import { DiscountBadge } from "../components/DiscountBadge";
import { QuotaBanner } from "../components/QuotaBanner";
import { PaywallModal } from "../components/PaywallModal";
import { ScreenshotBtn } from "../components/ScreenshotBtn";
import { WishlistBtn } from "../components/WishlistBtn";
import { MetaTags } from "../components/MetaTags";
import { incrementDemo, isDemoExhausted } from "../hooks/useDemoQuota";
import type { Product, Discount } from "../types";
import "@google/model-viewer";

// Pretty-print seller slug → store name
function sellerName(slug: string) {
  return slug
    .replace(/-/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Door color palettes (shown as swatches in placed bar)
const DOOR_COLORS = [
  { id: "natural", label: "Натуральный", hex: "#c9a97a" },
  { id: "wenge",   label: "Венге",       hex: "#3b2314" },
  { id: "white",   label: "Белый",       hex: "#f5f5f5" },
  { id: "grey",    label: "Графит",      hex: "#4a4a4a" },
  { id: "walnut",  label: "Орех",        hex: "#7b4f2e" },
  { id: "oak",     label: "Дуб",         hex: "#d4a96a" },
];

type ArStatus = "idle" | "scanning" | "placed";
type AiState = "idle" | "thinking" | "done";

const AI_RECOMMENDATIONS = [
  { style: "Скандинавский", colors: ["Белый ясень", "Дуб молочный"], emoji: "🪵" },
  { style: "Классический", colors: ["Венге", "Тёмный дуб"], emoji: "🏛" },
  { style: "Современный", colors: ["Серый антрацит", "Графит"], emoji: "◼" },
];

export function ModelPage() {
  // sellerSlug is set when route is /s/:sellerSlug/:id (referral link)
  const { id, sellerSlug } = useParams<{ id: string; sellerSlug?: string }>();
  const [searchParams] = useSearchParams();
  // use sellerSlug as ref (for discount attribution), fallback to ?ref= query param
  const ref = sellerSlug ?? searchParams.get("ref") ?? undefined;
  const autoAr = searchParams.get("ar") === "1";
  // Referral links bypass demo quota — seller is sharing with their customer
  const isReferral = Boolean(sellerSlug);
  const navigate = useNavigate();
  const { quota, refreshQuota } = useSession();
  const viewerRef = useRef<any>(null);

  const [product, setProduct] = useState<Product | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPaywall, setShowPaywall] = useState(false);
  const [arStarted, setArStarted] = useState(false);
  const [arStatus, setArStatus] = useState<ArStatus>("idle");
  const [similarProducts, setSimilarProducts] = useState<Product[]>([]);
  const [showSwap, setShowSwap] = useState(false);
  const [aiState, setAiState] = useState<AiState>("idle");
  const [aiRec, setAiRec] = useState<typeof AI_RECOMMENDATIONS[0] | null>(null);
  const [shared, setShared] = useState(false);
  const [activeColor, setActiveColor] = useState(DOOR_COLORS[0].id);
  const [showColors, setShowColors] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProduct(id, ref)
      .then(data => {
        setProduct(data.product);
        setDiscount(data.discount);
        setLoading(false);
      })
      .catch(() => navigate("/", { replace: true }));
  }, [id, ref, navigate]);

  // Load same-category products for in-AR replacement
  useEffect(() => {
    if (!product) return;
    getProducts(product.category)
      .then(all => setSimilarProducts(all.filter(p => p.id !== product.id)))
      .catch(() => {});
  }, [product?.id, product?.category]);

  // Listen to model-viewer ar-status events for IKEA Place style UX
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    const onArStatus = (e: any) => {
      const status: string = e.detail?.status ?? "";
      if (status === "session-started") setArStatus("scanning");
      else if (status === "object-placed") setArStatus("placed");
      else if (status === "not-presenting") setArStatus("idle");
    };

    viewer.addEventListener("ar-status", onArStatus);
    return () => viewer.removeEventListener("ar-status", onArStatus);
  }, [product]); // re-attach after product loads and viewer renders

  // Auto-start AR if ?ar=1 (coming from catalog card direct-AR button)
  useEffect(() => {
    if (autoAr && product && !loading) {
      handleArStart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAr, product, loading]);

  const handleArStart = async () => {
    if (!product || arStarted) return;
    // Check demo quota for unauthenticated users
    // Referral links bypass quota — seller is sharing with their own customer
    if (!quota) {
      if (!isReferral && isDemoExhausted()) { setShowPaywall(true); return; }
      if (!isReferral) incrementDemo();
    } else {
      const result = await trackArView(product.id);
      await refreshQuota();
      if (!result.allowed) { setShowPaywall(true); return; }
    }
    setArStarted(true);
    requestAnimationFrame(() => {
      try {
        viewerRef.current?.activateAR();
      } catch { /* AR not available on this device */ }
    });
  };

  if (loading || !product) {
    return (
      <div className="page model-page model-loading">
        <div className="loading-spinner" />
      </div>
    );
  }

  const formatPrice = (p: number) => p.toLocaleString("ru-RU") + " BYN";
  const backUrl = `/doors/${product.category}`;
  const inAr = arStatus === "scanning" || arStatus === "placed";

  const handleAiDesigner = async () => {
    setAiState("thinking");
    await new Promise(r => setTimeout(r, 2800));
    const rec = AI_RECOMMENDATIONS[Math.floor(Math.random() * AI_RECOMMENDATIONS.length)];
    setAiRec(rec);
    setAiState("done");
  };

  const handleShare = async () => {
    // Build canonical share URL — if seller referral, keep their slug for attribution
    const shareUrl = sellerSlug
      ? `${window.location.origin}/s/${sellerSlug}/${product.id}`
      : `${window.location.origin}/model/${product.id}`;
    if (navigator.share) {
      await navigator.share({ title: product.name, text: `Примерил дверь «${product.name}» в AR — посмотри!`, url: shareUrl });
    } else {
      await navigator.clipboard.writeText(shareUrl);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    }
  };

  return (
    <div className="page model-page">
      <MetaTags
        title={product.name}
        description={`${product.name} — примерьте в AR у себя дома. ${product.width_mm}×${product.height_mm}мм. ${formatPrice(product.price)}. DesignAR.by`}
        image={product.thumbnail_url ?? undefined}
        url={`https://ardesign.by/model/${product.id}`}
      />

      {/* Floating header — hidden inside AR session */}
      {!inAr && (
        <header className="model-header">
          <Link to={backUrl} className="back-btn" aria-label="Назад">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
          <div style={{ display: "flex", gap: 8 }}>
            <WishlistBtn productId={product.id} />
            <ScreenshotBtn productName={product.name} productPrice={formatPrice(product.price)} />
          </div>
        </header>
      )}

      {/* Full-height 3D viewer — IKEA Place style */}
      <div className="model-viewer-fill">
        {/* @ts-ignore */}
        <model-viewer
          ref={viewerRef}
          id="ar-viewer"
          src={product.model_url}
          ar=""
          ar-modes="webxr scene-viewer quick-look"
          ar-scale="fixed"
          ar-placement="floor"
          camera-controls=""
          auto-rotate=""
          shadow-intensity="1"
          environment-image="neutral"
          poster={product.thumbnail_url || undefined}
          style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
        >
          {/* AR button shown inside AR session */}
          <button slot="ar-button" className="mv-ar-btn" onClick={handleArStart}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
            </svg>
            Поставить в комнату
          </button>
        </model-viewer>

        {/* Floor-detection overlay — visible only when scanning */}
        {arStatus === "scanning" && (
          <div className="ar-scan-overlay">
            <div className="ar-scan-ring" />
            <p className="ar-scan-hint">Наведите камеру на пол</p>
          </div>
        )}
      </div>

      {/* Seller referral banner */}
      {isReferral && !inAr && (
        <div className="seller-ref-banner">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>Рекомендовано магазином <strong>{sellerName(sellerSlug!)}</strong></span>
          <span className="seller-ref-free">AR бесплатно</span>
        </div>
      )}

      {/* Bottom sheet — hidden during active AR session */}
      {!inAr && (
        <div className="model-sheet">
          {discount && <DiscountBadge percent={discount.percent} />}

          <div className="model-sheet-row">
            <div className="model-sheet-info">
              <p className="model-sheet-name">{product.name}</p>
              <p className="model-sheet-sub">
                {product.manufacturer_name && `${product.manufacturer_name} · `}
                {product.width_mm}&nbsp;×&nbsp;{product.height_mm}&nbsp;мм
              </p>
            </div>
            <p className="model-sheet-price">{formatPrice(product.price)}</p>
          </div>

          {!arStarted && (
            <button className="ar-cta-btn" onClick={handleArStart}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              Примерить в комнате
            </button>
          )}

          <QuotaBanner />
        </div>
      )}

      {/* Placed bar + action row */}
      {arStatus === "placed" && !showSwap && aiState !== "done" && (
        <div className="ar-placed-bar-wrap">
          {/* Color swatches row */}
          {showColors && (
            <div className="ar-color-row">
              <p className="ar-color-label">Цвет</p>
              <div className="ar-color-swatches">
                {DOOR_COLORS.map(c => (
                  <button
                    key={c.id}
                    className={`ar-color-swatch ${activeColor === c.id ? "active" : ""}`}
                    style={{ background: c.hex }}
                    onClick={() => setActiveColor(c.id)}
                    title={c.label}
                    aria-label={c.label}
                  />
                ))}
              </div>
              <p className="ar-color-name">
                {DOOR_COLORS.find(c => c.id === activeColor)?.label}
              </p>
            </div>
          )}

          <div className="ar-placed-bar">
            <div className="ar-placed-info">
              <span className="ar-placed-name">{product.name}</span>
              <span className="ar-placed-price">{formatPrice(product.price)}</span>
            </div>
            <div className="ar-placed-actions">
              {/* Color toggle */}
              <button
                className={`ar-action-btn ${showColors ? "ar-action-btn-active" : ""}`}
                onClick={() => setShowColors(v => !v)}
                aria-label="Цвет"
              >
                <div className="ar-color-dot" style={{ background: DOOR_COLORS.find(c => c.id === activeColor)?.hex }} />
              </button>
              {/* AI Designer */}
              <button
                className={`ar-action-btn ${aiState === "thinking" ? "ar-action-btn-loading" : ""}`}
                onClick={handleAiDesigner}
                disabled={aiState === "thinking"}
                aria-label="AI Дизайнер"
              >
                {aiState === "thinking"
                  ? <span className="ar-action-spinner" />
                  : <span>✨</span>}
              </button>
              {/* Share */}
              <button className="ar-action-btn" onClick={handleShare} aria-label="Поделиться">
                {shared
                  ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34c759" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                  : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>}
              </button>
              {/* Replace */}
              {similarProducts.length > 0 && (
                <button className="ar-swap-btn" onClick={() => setShowSwap(true)}>
                  Заменить
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Designer result */}
      {arStatus === "placed" && aiState === "done" && aiRec && (
        <div className="ar-ai-card">
          <button className="ar-ai-close" onClick={() => setAiState("idle")}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
          <p className="ar-ai-title">✨ AI-дизайнер</p>
          <p className="ar-ai-style">{aiRec.emoji} Стиль интерьера: <strong>{aiRec.style}</strong></p>
          <p className="ar-ai-label">Рекомендуемые цвета:</p>
          <div className="ar-ai-colors">
            {aiRec.colors.map(c => (
              <span key={c} className="ar-ai-color-chip">{c}</span>
            ))}
          </div>
          <button className="ar-ai-cta" onClick={() => setShowSwap(true)}>
            Посмотреть подходящие модели
          </button>
        </div>
      )}

      {/* Product swap sheet — slides up from bottom; IKEA Place "replace" pattern */}
      {arStatus === "placed" && showSwap && (
        <div className="ar-swap-sheet">
          <div className="ar-swap-header">
            <span className="ar-swap-title">Похожие двери</span>
            <button className="ar-swap-close" onClick={() => setShowSwap(false)} aria-label="Закрыть">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="ar-swap-list">
            {similarProducts.map(p => (
              <Link key={p.id} to={`/model/${p.id}?ar=1`} className="ar-swap-item">
                {p.thumbnail_url
                  ? <img className="ar-swap-thumb" src={p.thumbnail_url} alt={p.name} />
                  : <div className="ar-swap-thumb ar-swap-thumb-placeholder" />}
                <span className="ar-swap-item-name">{p.name}</span>
                <span className="ar-swap-item-price">{formatPrice(p.price)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {showPaywall && <PaywallModal onClose={() => setShowPaywall(false)} />}
    </div>
  );
}
