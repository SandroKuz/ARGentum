import { useEffect, useRef } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import type { Product } from "../types";
import "@google/model-viewer";

interface Props {
  product: Product;
  arActive: boolean;
  onArStart: () => void;
}

export function ARViewer({ product, arActive, onArStart }: Props) {
  const ref = useRef<ModelViewerElement>(null);

  useEffect(() => {
    // When arActive becomes true, trigger AR session
    if (arActive && ref.current) {
      // Small delay to ensure model is loaded
      const timer = setTimeout(() => {
        try {
          ref.current?.activateAR();
        } catch {
          // AR not available — activateAR is model-viewer's built-in method
        }
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [arActive]);

  return (
    <>
      <model-viewer
        ref={ref}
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
        {/* Custom AR button — only shown when model-viewer detects AR support */}
        <button slot="ar-button" className="mv-ar-btn" onClick={onArStart}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="16" />
            <line x1="8" y1="12" x2="16" y2="12" />
          </svg>
          Поставить в комнату
        </button>
      </model-viewer>
    </>
  );
}
