import { useEffect } from 'react';
import { Product } from '../types';
import '@google/model-viewer';

function formatPrice(price: number): string {
  return price.toLocaleString('ru-RU') + ' ₽';
}

export function ARScreen({
  product,
  onRefresh,
  onBack,
}: {
  product: Product;
  onRefresh: () => void;
  onBack: () => void;
}) {
  useEffect(() => {
    try { (screen.orientation as any)?.lock?.('portrait'); } catch { /* noop */ }
    return () => { try { (screen.orientation as any)?.unlock?.(); } catch { /* noop */ } };
  }, []);

  return (
    <div className="ar">
      {/* Header */}
      <div className="ar-header">
        <button className="ar-back" onClick={onBack} aria-label="Назад">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
        <span className="ar-brand">Design<span className="ar-brand-ar">AR</span></span>
        <div style={{ width: 40 }} />
      </div>

      {/* 3D / AR Viewer — model-viewer handles WebXR surface detection + floor placement */}
      <div className="ar-viewer">
        {/* @ts-ignore */}
        <model-viewer
          src={product.model_url}
          ar
          ar-modes="webxr scene-viewer quick-look"
          ar-scale="fixed"
          ar-placement="floor"
          camera-controls
          auto-rotate
          shadow-intensity="1"
          environment-image="neutral"
          poster={product.thumbnail_url || undefined}
          style={{ width: '100%', height: '100%', backgroundColor: 'transparent' }}
        >
          {/* Custom AR button — triggers WebXR session with hit-test floor detection */}
          <button slot="ar-button" className="ar-place-btn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="16" />
              <line x1="8" y1="12" x2="16" y2="12" />
            </svg>
            Поставить в комнату
          </button>
        </model-viewer>
      </div>

      {/* Bottom bar: Refresh · Product info · Buy */}
      <div className="ar-bar">
        <button className="ar-refresh" onClick={onRefresh} title="Другой вариант" aria-label="Обновить">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
            <path d="M8 16H3v5" />
          </svg>
        </button>

        <div className="ar-info">
          <span className="ar-name">{product.name}</span>
          <span className="ar-price">{formatPrice(product.price)}</span>
        </div>

        <button className="ar-buy">Купить</button>
      </div>
    </div>
  );
}
