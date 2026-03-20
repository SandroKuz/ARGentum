import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, Link, useNavigate } from "react-router-dom";
import { getProduct, trackArView } from "../lib/api";
import { useSession } from "../hooks/useSession";
import { DiscountBadge } from "../components/DiscountBadge";
import { QuotaBanner } from "../components/QuotaBanner";
import { PaywallModal } from "../components/PaywallModal";
import { ScreenshotBtn } from "../components/ScreenshotBtn";
import type { Product, Discount } from "../types";
import "@google/model-viewer";

export function ModelPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const ref = searchParams.get("ref");
  const autoAr = searchParams.get("ar") === "1";
  const navigate = useNavigate();
  const { quota, refreshQuota } = useSession();
  const viewerRef = useRef<any>(null);

  const [product, setProduct] = useState<Product | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPaywall, setShowPaywall] = useState(false);
  const [arStarted, setArStarted] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProduct(id, ref || undefined)
      .then(data => {
        setProduct(data.product);
        setDiscount(data.discount);
        setLoading(false);
      })
      .catch(() => navigate("/", { replace: true }));
  }, [id, ref, navigate]);

  // Auto-start AR if ?ar=1 (coming from catalog card direct-AR button)
  useEffect(() => {
    if (autoAr && product && !loading) {
      handleArStart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAr, product, loading]);

  const handleArStart = async () => {
    if (!product || arStarted) return;
    const result = await trackArView(product.id);
    await refreshQuota();
    if (!result.allowed) {
      setShowPaywall(true);
      return;
    }
    setArStarted(true);
    // Let model-viewer activate its built-in AR session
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
  const backUrl = product.manufacturer_slug
    ? `/doors/${product.category}`
    : `/doors/${product.category}`;

  return (
    <div className="page model-page">
      {/* Minimal header */}
      <header className="model-header">
        <Link to={backUrl} className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <ScreenshotBtn />
      </header>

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
      </div>

      {/* Bottom sheet — anchored to bottom */}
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

      {showPaywall && <PaywallModal onClose={() => setShowPaywall(false)} />}
    </div>
  );
}
