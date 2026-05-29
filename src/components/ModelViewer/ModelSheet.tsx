import { useEffect, useState } from "react";
import { DiscountBadge } from "../DiscountBadge";
import { QuotaBanner } from "../QuotaBanner";
import { QrToPhone } from "../QrToPhone";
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
  onView3D: () => void;
  showBeforeAfter: boolean;
  onToggleBeforeAfter: () => void;
}

const AR_HINT_KEY = "ar_hint_seen";

export function ModelSheet({
  product, discount,
  arStarted, arSupported, arLoading, arPlacement, onArStart, onArPlacementChange,
  onMeasure, onInquiry, onMaterialFacts, onAiGuide, onView3D, showBeforeAfter, onToggleBeforeAfter,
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
          {product.manufacturer_name && <p className="model-sheet-sub">{product.manufacturer_name}</p>}
        </div>
        <p className="model-sheet-price">{formatPrice(product.price)}</p>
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

      {/* ── Universal "view in 3D" — works on 100% of devices, no ARCore/
          Scene Viewer dependency. The reliable counterpart to AR: rotate,
          zoom, inspect at real size, in real colour, fullscreen. ── */}
      {!arStarted && (
        <button className="view3d-btn" onClick={onView3D}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <path d="m3.27 6.96 8.73 5.05 8.73-5.05" /><path d="M12 22.08V12" />
          </svg>
          Рассмотреть в 3D
        </button>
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
              <p className="ar-ns-title">Камера AR — только на смартфоне</p>
              <p className="ar-ns-sub">3D-просмотр работает и здесь. Для AR — отсканируйте QR телефоном</p>
            </div>
          </div>
          <QrToPhone url={window.location.href} size={112} />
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
