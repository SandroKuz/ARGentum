import { DiscountBadge } from "../DiscountBadge";
import { QuotaBanner } from "../QuotaBanner";
import { formatPrice } from "../../lib/utils";
import type { Product, Discount } from "../../types";

interface Props {
  product: Product;
  discount: Discount | null;
  arStarted: boolean;
  arSupported: boolean | null;
  arLoading: boolean;
  onArStart: () => void;
  onMeasure: () => void;
  showBeforeAfter: boolean;
  onToggleBeforeAfter: () => void;
}

export function ModelSheet({
  product, discount,
  arStarted, arSupported, arLoading, onArStart,
  onMeasure, showBeforeAfter, onToggleBeforeAfter,
}: Props) {
  return (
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

      <div className="model-quick-actions">
        <button className="model-quick-btn model-quick-btn--measure" onClick={onMeasure}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12h20M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />
          </svg>
          {product.width_mm}&thinsp;×&thinsp;{product.height_mm}&thinsp;мм
        </button>
        <button
          className={`model-quick-btn ${showBeforeAfter ? "model-quick-btn--active" : ""}`}
          onClick={onToggleBeforeAfter}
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
          onClick={onArStart}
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
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <p className="ar-ns-title">AR недоступен на этом устройстве</p>
            <p className="ar-ns-sub">Для AR примерки используйте iPhone или Android-смартфон</p>
          </div>
        </div>
      )}

      <QuotaBanner />
    </div>
  );
}
