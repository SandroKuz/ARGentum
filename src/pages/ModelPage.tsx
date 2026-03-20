import { useEffect, useState } from "react";
import { useParams, useSearchParams, Link, useNavigate } from "react-router-dom";
import { getProduct, trackArView } from "../lib/api";
import { useSession } from "../hooks/useSession";
import { ARViewer } from "../components/ARViewer";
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
  const navigate = useNavigate();
  const { quota, refreshQuota } = useSession();

  const [product, setProduct] = useState<Product | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPaywall, setShowPaywall] = useState(false);
  const [arActive, setArActive] = useState(false);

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

  const handleArStart = async () => {
    if (!product) return;
    const result = await trackArView(product.id);
    await refreshQuota();
    if (!result.allowed) {
      setShowPaywall(true);
      return;
    }
    setArActive(true);
  };

  if (loading || !product) {
    return (
      <div className="page model-page">
        <div className="loading-spinner" />
      </div>
    );
  }

  const formatPrice = (p: number) => p.toLocaleString("ru-RU") + " BYN";
  const backUrl = product.manufacturer_slug
    ? `/doors/${product.category}/${product.manufacturer_slug}`
    : `/doors/${product.category}`;

  return (
    <div className="page model-page">
      <header className="page-header">
        <Link to={backUrl} className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{product.name}</h1>
        <ScreenshotBtn />
      </header>

      <div className="model-viewer-wrap">
        <ARViewer product={product} arActive={arActive} onArStart={handleArStart} />
      </div>

      {discount && <DiscountBadge percent={discount.percent} />}

      <div className="model-details">
        <div className="model-row">
          <div>
            <p className="model-name">{product.name}</p>
            {product.manufacturer_name && (
              <p className="model-mfr">{product.manufacturer_name}</p>
            )}
          </div>
          <p className="model-price">{formatPrice(product.price)}</p>
        </div>

        {product.description && (
          <p className="model-desc">{product.description}</p>
        )}

        <div className="model-dims">
          <span>{product.width_mm} &times; {product.height_mm} мм</span>
        </div>

        {!arActive && (
          <button className="ar-start-btn" onClick={handleArStart}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M3 7V5a2 2 0 0 1 2-2h2" />
              <path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
              <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Примерить в комнате
          </button>
        )}
      </div>

      <QuotaBanner />

      {showPaywall && <PaywallModal onClose={() => setShowPaywall(false)} />}
    </div>
  );
}
