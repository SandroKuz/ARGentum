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
import { toast } from "../hooks/useToast";
import { haptic } from "../lib/haptic";
import { ArConfetti } from "../components/ArConfetti";
import { ProductReviews } from "../components/ProductReviews";
import { MeasurementGuide } from "../components/MeasurementGuide";
import { ArOverlay } from "../components/ArOverlay";
import { BeforeAfter } from "../components/BeforeAfter";
import { ShareBonus } from "../components/ShareBonus";
import type { ModelViewerElement } from "@google/model-viewer";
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
  const viewerRef = useRef<ModelViewerElement | null>(null);

  const [product, setProduct] = useState<Product | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPaywall, setShowPaywall] = useState(false);
  const [arStarted, setArStarted] = useState(false);
  const [arStatus, setArStatus] = useState<ArStatus>("idle");
  const [arWasPlaced, setArWasPlaced] = useState(false); // persists after AR session ends
  const [arSupported, setArSupported] = useState<boolean | null>(null); // null = checking
  const [similarProducts, setSimilarProducts] = useState<Product[]>([]);
  const [showSwap, setShowSwap] = useState(false);
  const [aiState, setAiState] = useState<AiState>("idle");
  const [aiRec, setAiRec] = useState<typeof AI_RECOMMENDATIONS[0] | null>(null);
  const [shared, setShared] = useState(false);
  const [activeColor, setActiveColor] = useState(DOOR_COLORS[0].id);
  const [showColors, setShowColors] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [showMeasure, setShowMeasure] = useState(false);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [arLoading, setArLoading] = useState(false); // prevent double-tap race
  const hasShownConfetti = useRef(false);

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

  // Detect AR support (WebXR or iOS Quick Look)
  useEffect(() => {
    const checkAr = async () => {
      // iOS Safari supports AR via Quick Look — no XR API check needed
      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      if (isIos) { setArSupported(true); return; }
      // Android Chrome: check WebXR immersive-ar
      if ("xr" in navigator) {
        try {
          const ok = await (navigator as unknown as { xr: { isSessionSupported: (s: string) => Promise<boolean> } }).xr.isSessionSupported("immersive-ar");
          setArSupported(ok);
          return;
        } catch { /* fall through */ }
      }
      // Scene Viewer on Android as fallback — intent-based, always "supported"
      const isAndroid = /android/i.test(navigator.userAgent);
      setArSupported(isAndroid);
    };
    checkAr();
  }, []);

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

    const onArStatus = (e: Event) => {
      const status: string = (e as CustomEvent<{ status: string }>).detail?.status ?? "";
      if (status === "session-started") {
        setArStatus("scanning");
        haptic.light();
      } else if (status === "object-placed") {
        setArStatus("placed");
        setArWasPlaced(true);
        haptic.success();
        // Confetti on first placement only
        if (!hasShownConfetti.current) {
          hasShownConfetti.current = true;
          setShowConfetti(true);
          toast.success("Дверь установлена! 🎉", "✓");
        }
      } else if (status === "not-presenting") {
        setArStatus("idle");
      }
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
    if (!product || arStarted || arLoading) return;
    setArLoading(true);
    try {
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
        try { viewerRef.current?.activateAR(); }
        catch { /* AR not available on this device */ }
      });
    } finally {
      setArLoading(false);
    }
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

  const getShareUrl = () => sellerSlug
    ? `${window.location.origin}/s/${sellerSlug}/${product.id}`
    : `${window.location.origin}/model/${product.id}`;

  const handleShare = async () => {
    const shareUrl = getShareUrl();
    // On mobile with Web Share API — use native sheet
    if (navigator.share) {
      await navigator.share({ title: product.name, text: `Примерил дверь «${product.name}» в AR — посмотри!`, url: shareUrl });
      toast.success("Поделились ссылкой!", "↗");
    } else {
      // On desktop — show our mini share menu
      setShowShareMenu(v => !v);
    }
  };

  const shareVia = async (channel: "whatsapp" | "telegram" | "copy") => {
    const shareUrl = getShareUrl();
    const text = encodeURIComponent(`Примерил дверь «${product.name}» в AR — посмотри!\n${shareUrl}`);
    if (channel === "whatsapp") {
      window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
      toast.success("Открываем WhatsApp...", "💬");
    } else if (channel === "telegram") {
      window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(`Примерил дверь «${product.name}» в AR — посмотри!`)}`, "_blank", "noopener,noreferrer");
      toast.success("Открываем Telegram...", "✈");
    } else {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
      toast.success("Ссылка скопирована", "✓");
    }
    setShowShareMenu(false);
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  return (
    <div className="page model-page">
      <MetaTags
        title={product.name}
        description={`${product.name} — примерьте в AR у себя дома. ${product.width_mm}×${product.height_mm}мм. ${formatPrice(product.price)}. ARdesign.by`}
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

        {/* AR overlay: watermark + manipulation controls */}
        <ArOverlay
          viewerRef={viewerRef}
          visible={arStatus === "placed"}
        />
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

          {/* Quick action row */}
          <div className="model-quick-actions">
            <button className="model-quick-btn model-quick-btn--measure" onClick={() => setShowMeasure(true)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12h20M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />
              </svg>
              {product.width_mm}&thinsp;×&thinsp;{product.height_mm}&thinsp;мм
            </button>
            <button
              className={`model-quick-btn ${showBeforeAfter ? "model-quick-btn--active" : ""}`}
              onClick={() => setShowBeforeAfter(v => !v)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="18" rx="2" />
                <line x1="12" y1="3" x2="12" y2="21" />
              </svg>
              До / После
            </button>
          </div>

          {!arStarted && arSupported !== false && (
            <button
              className="ar-cta-btn"
              onClick={handleArStart}
              disabled={arLoading || arSupported === null}
            >
              {arLoading ? (
                <span className="ar-cta-spinner" />
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                  <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
              {arLoading ? "Загрузка..." : arSupported === null ? "Проверяем AR..." : "Примерить в комнате"}
            </button>
          )}
          {arSupported === false && (
            <div className="ar-not-supported">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <div>
                <p className="ar-ns-title">AR недоступен на этом устройстве</p>
                <p className="ar-ns-sub">Для AR примерки используйте iPhone или Android-смартфон</p>
              </div>
            </div>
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

      {/* Share menu (desktop fallback) */}
      {showShareMenu && (
        <div className="share-menu-overlay" onClick={() => setShowShareMenu(false)}>
          <div className="share-menu" onClick={e => e.stopPropagation()}>
            <p className="share-menu-title">Поделиться</p>
            <button className="share-menu-item share-wa" onClick={() => shareVia("whatsapp")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
              </svg>
              WhatsApp
            </button>
            <button className="share-menu-item share-tg" onClick={() => shareVia("telegram")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
              </svg>
              Telegram
            </button>
            <button className="share-menu-item share-copy" onClick={() => shareVia("copy")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              Скопировать ссылку
            </button>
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

      {/* Share bonus — shown after AR placement */}
      {arWasPlaced && !inAr && product && (
        <div style={{ padding: "12px 20px 0" }}>
          <ShareBonus productName={product.name} productId={product.id} />
        </div>
      )}

      {/* До / После — split-screen comparison */}
      {!inAr && showBeforeAfter && product && (
        <div className="model-ba-wrap">
          <BeforeAfter
            modelUrl={product.model_url}
            thumbnail={product.thumbnail_url}
            productName={product.name}
          />
        </div>
      )}

      {/* Reviews — shown below the AR viewer when not in AR */}
      {!inAr && product && (
        <div className="model-reviews-wrap">
          <ProductReviews productId={product.id} arUsed={arWasPlaced} />
        </div>
      )}

      {showConfetti && <ArConfetti onDone={() => setShowConfetti(false)} />}
      {showPaywall && <PaywallModal onClose={() => setShowPaywall(false)} />}
      {showMeasure && product && (
        <MeasurementGuide
          spec={{ width_mm: product.width_mm, height_mm: product.height_mm, depth_mm: product.depth_mm, name: product.name }}
          onClose={() => setShowMeasure(false)}
        />
      )}
    </div>
  );
}
