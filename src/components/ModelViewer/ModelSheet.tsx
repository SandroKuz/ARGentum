import { useEffect, useState } from "react";
import { QrToPhone } from "../QrToPhone";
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

/**
 * "Для дурака" product sheet — ONE thought, ONE action.
 * Master-prompt + founder decision: tap product → straight to try-on. No
 * colour palette, no AI card, no "Хочу этот", no quota counter, no inquiry
 * button cluttering the first view. Just: product name + the single
 * "Примерить в моей комнате" pill. Desktop gets the QR hand-off (functional,
 * not noise). Everything secondary (order/measure/AI) lives in ArPlacedBar
 * AFTER the user has placed the object — earned, not pushed.
 */
export function ModelSheet({
  product,
  arStarted, arSupported, arLoading, onArStart,
}: Props) {
  const [showArHint, setShowArHint] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem(AR_HINT_KEY)) {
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
      <div className="model-sheet-row">
        <p className="model-sheet-name">{product.name}</p>
      </div>

      {/* THE single action. Mobile → AR. */}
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
            <span className="ar-cta-label">
              <span className="ar-cta-main">{arLoading ? "Загрузка..." : arSupported === null ? "Секунду…" : "Примерить в моей комнате"}</span>
            </span>
          </button>
        </div>
      )}

      {/* Desktop → QR hand-off to phone (functional, kept). */}
      {arSupported === false && (
        <div className="ar-not-supported">
          <div className="ar-ns-text">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div>
              <p className="ar-ns-title">Примерка у себя — на смартфоне</p>
              <p className="ar-ns-sub">Отсканируйте QR телефоном</p>
            </div>
          </div>
          <QrToPhone url={window.location.href} size={112} />
        </div>
      )}
    </div>
  );
}
