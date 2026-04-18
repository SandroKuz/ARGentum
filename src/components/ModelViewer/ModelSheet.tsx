import { useEffect, useState } from "react";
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
  arPlacement: "floor" | "wall";
  onArStart: () => void;
  onArPlacementChange: (p: "floor" | "wall") => void;
  onMeasure: () => void;
  onInquiry: () => void;
  onMaterialFacts: () => void;
  onAiGuide?: () => void;
  showBeforeAfter: boolean;
  onToggleBeforeAfter: () => void;
}

const AR_HINT_KEY = "ar_hint_seen";

export function ModelSheet({
  product, discount,
  arStarted, arSupported, arLoading, arPlacement, onArStart, onArPlacementChange,
  onMeasure, onInquiry, onMaterialFacts, onAiGuide, showBeforeAfter, onToggleBeforeAfter,
}: Props) {
  // First-visit hint: show pulsing tooltip under AR button until user taps it
  const [showArHint, setShowArHint] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem(AR_HINT_KEY)) {
      // Small delay so the sheet animation finishes first
      const t = setTimeout(() => setShowArHint(true), 800);
      return () => clearTimeout(t);
    }
  }, []);

  const handleArStart = () => {
    localStorage.setItem(AR_HINT_KEY, "1");
    setShowArHint(false);
    onArStart();
  };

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

      {/* ── Quick info actions ── */}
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
        <button className="model-quick-btn" onClick={onMaterialFacts}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
          </svg>
          О двери
        </button>
      </div>

      {/* ── Guided AI mode — surfaced prominently ── */}
      {onAiGuide && !arStarted && (
        <button className="ai-guide-btn" onClick={onAiGuide}>
          <span className="ai-guide-sparkle">✦</span>
          <span className="ai-guide-text">
            <span className="ai-guide-title">Подобрать под мою комнату</span>
            <span className="ai-guide-sub">AI объяснит, почему этот вариант вам подойдёт</span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      )}

      {/* ── AR placement toggle ── */}
      {!arStarted && arSupported !== false && (
        <div className="ar-placement-toggle">
          <button
            className={`ar-placement-btn ${arPlacement === "wall" ? "ar-placement-btn--active" : ""}`}
            onClick={() => onArPlacementChange("wall")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="1" />
              <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="3 3" />
            </svg>
            На стену
          </button>
          <button
            className={`ar-placement-btn ${arPlacement === "floor" ? "ar-placement-btn--active" : ""}`}
            onClick={() => onArPlacementChange("floor")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 18 L12 6 L21 18" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
            На пол
          </button>
        </div>
      )}

      {/* ── Main AR CTA + first-visit hint ── */}
      {!arStarted && arSupported !== false && (
        <div className="ar-cta-wrap">
          <button
            className={`ar-cta-btn ${showArHint ? "ar-cta-btn--pulsing" : ""}`}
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

          {/* First-visit guided hint — disappears after first tap */}
          {showArHint && arSupported !== null && !arLoading && (
            <div className="ar-first-hint">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
              Нажмите → наведите на стену → дверь появится в вашей комнате
            </div>
          )}
        </div>
      )}

      {arSupported === false && (
        <div className="ar-not-supported">
          <div className="ar-ns-text">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div>
              <p className="ar-ns-title">AR работает только на смартфоне</p>
              <p className="ar-ns-sub">Отсканируйте QR-код телефоном — откроется сразу на эту страницу</p>
            </div>
          </div>
          <img
            className="ar-ns-qr"
            src={`https://api.qrserver.com/v1/create-qr-code/?size=112x112&data=${encodeURIComponent(window.location.href)}&bgcolor=ffffff&color=000000&margin=6`}
            alt="QR-код для открытия на смартфоне"
            width={112}
            height={112}
            loading="lazy"
          />
        </div>
      )}

      {/* ── Secondary: узнать цену ── */}
      <button className="inquiry-cta-btn" onClick={onInquiry}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        Узнать цену / заказать
      </button>

      <QuotaBanner />
    </div>
  );
}
