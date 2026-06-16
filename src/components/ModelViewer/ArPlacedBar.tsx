import { useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { toast } from "../../hooks/useToast";
import { metrica } from "../../lib/metrica";
import { formatPrice } from "../../lib/utils";
import { ScreenshotBtn } from "../ScreenshotBtn";
import type { AiRecommendation } from "../../hooks/useAiDesigner";
import type { ModelViewerElement } from "@google/model-viewer";
import type { Product } from "../../types";

function hexToRgba(hex: string): [number, number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return [r, g, b, 1];
}

const DOOR_COLORS = [
  { id: "natural", label: "Натуральный", hex: "#c9a97a" },
  { id: "wenge",   label: "Венге",       hex: "#3b2314" },
  { id: "white",   label: "Белый",       hex: "#f5f5f5" },
  { id: "grey",    label: "Графит",      hex: "#4a4a4a" },
  { id: "walnut",  label: "Орех",        hex: "#7b4f2e" },
  { id: "oak",     label: "Дуб",         hex: "#d4a96a" },
];

type ArStatus = "idle" | "scanning" | "placed";

interface Props {
  product: Product;
  sellerSlug: string | undefined;
  similarProducts: Product[];
  arStatus: ArStatus;
  aiState: "idle" | "thinking" | "done";
  setAiState: (s: "idle" | "thinking" | "done") => void;
  aiRec: AiRecommendation | null;
  onAiDesigner: () => void;
  viewerRef: React.RefObject<ModelViewerElement | null>;
}

export function ArPlacedBar({
  product, sellerSlug, similarProducts,
  arStatus, aiState, setAiState, aiRec, onAiDesigner, viewerRef,
}: Props) {
  const [showColors, setShowColors] = useState(false);
  const [activeColor, setActiveColor] = useState(DOOR_COLORS[0].id);
  const [showSwap, setShowSwap] = useState(false);

  const applyMaterialColor = useCallback((colorHex: string) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const materials = viewer.model?.materials;
    if (!materials || materials.length === 0) return;
    const rgba = hexToRgba(colorHex);
    for (const material of materials) {
      // ensureLoaded() обязателен в model-viewer >=3 — иначе
      // «Material has not been loaded» крашит страницу.
      const mat = material as typeof material & { ensureLoaded?: () => Promise<void> };
      Promise.resolve(mat.ensureLoaded?.())
        .then(() => { try { material.pbrMetallicRoughness.setBaseColorFactor(rgba); } catch { /* skip */ } })
        .catch(() => { /* материал не готов — пропускаем */ });
    }
  }, [viewerRef]);
  const [shared, setShared] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);

  const getShareUrl = useCallback(() =>
    sellerSlug
      ? `${window.location.origin}/s/${sellerSlug}/${product.id}`
      : `${window.location.origin}/model/${product.id}`,
    [sellerSlug, product.id],
  );

  const shareVia = useCallback(async (channel: "whatsapp" | "telegram" | "copy") => {
    const shareUrl = getShareUrl();
    const text = encodeURIComponent(`Примерил дверь «${product.name}» в AR — посмотри!\n${shareUrl}`);
    if (channel === "whatsapp") {
      window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
      toast.success("Открываем WhatsApp...", "💬");
    } else if (channel === "telegram") {
      window.open(
        `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(`Примерил дверь «${product.name}» в AR — посмотри!`)}`,
        "_blank", "noopener,noreferrer",
      );
      toast.success("Открываем Telegram...", "✈");
    } else {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
      toast.success("Ссылка скопирована", "✓");
    }
    metrica.share(channel);
    setShowShareMenu(false);
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  }, [getShareUrl, product.name]);

  const handleShare = useCallback(async () => {
    const shareUrl = getShareUrl();
    if (navigator.share) {
      await navigator.share({ title: product.name, text: `Примерил дверь «${product.name}» в AR — посмотри!`, url: shareUrl });
      metrica.share("native");
      toast.success("Поделились ссылкой!", "↗");
    } else {
      setShowShareMenu(v => !v);
    }
  }, [getShareUrl, product.name]);

  if (arStatus !== "placed") return null;

  return (
    <>
      {/* Placed bar + action row */}
      {!showSwap && aiState !== "done" && (
        <div className="ar-placed-bar-wrap">
          {showColors && (
            <div className="ar-color-row">
              <p className="ar-color-label">Цвет</p>
              <div className="ar-color-swatches">
                {DOOR_COLORS.map(c => (
                  <button
                    key={c.id}
                    className={`ar-color-swatch ${activeColor === c.id ? "active" : ""}`}
                    style={{ background: c.hex }}
                    onClick={() => { setActiveColor(c.id); applyMaterialColor(c.hex); }}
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

            {/* Labelled action buttons — "для дурака": icon + text, clear purpose */}
            <div className="ar-placed-actions ar-placed-actions--labelled">
              <button
                className={`ar-action-labelled ${showColors ? "ar-action-labelled--active" : ""}`}
                onClick={() => setShowColors(v => !v)}
                aria-label="Цвет"
              >
                <div className="ar-color-dot" style={{ background: DOOR_COLORS.find(c => c.id === activeColor)?.hex }} />
                <span>Цвет</span>
              </button>

              <button
                className={`ar-action-labelled ${aiState === "thinking" ? "ar-action-labelled--loading" : ""}`}
                onClick={onAiDesigner}
                disabled={aiState === "thinking"}
                aria-label="AI совет"
              >
                {aiState === "thinking"
                  ? <span className="ar-action-spinner" />
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2a10 10 0 1 0 10 10" /><path d="M12 12l4-4" /><circle cx="19" cy="5" r="3" fill="currentColor" />
                    </svg>}
                <span>AI совет</span>
              </button>

              <ScreenshotBtn
                productId={product.id}
                productName={product.name}
                productPrice={formatPrice(product.price)}
                labelled
              />

              <button className="ar-action-labelled ar-action-labelled--share" onClick={handleShare} aria-label="Поделиться">
                {shared
                  ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                    </svg>}
                <span>{shared ? "Отправлено" : "Другу"}</span>
              </button>

              {similarProducts.length > 0 && (
                <button className="ar-action-labelled" onClick={() => setShowSwap(true)}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 16V4m0 0L3 8m4-4 4 4" /><path d="M17 8v12m0 0 4-4m-4 4-4-4" />
                  </svg>
                  <span>Другой</span>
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
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
              </svg>
              WhatsApp
            </button>
            <button className="share-menu-item share-tg" onClick={() => shareVia("telegram")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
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
      {aiState === "done" && aiRec && (
        <div className="ar-ai-card">
          <button className="ar-ai-close" onClick={() => setAiState("idle")}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
          <p className="ar-ai-title">✨ AI-дизайнер</p>
          <p className="ar-ai-style">{aiRec.emoji} Стиль интерьера: <strong>{aiRec.style}</strong></p>
          {aiRec.tip && <p className="ar-ai-tip">{aiRec.tip}</p>}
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

      {/* Product swap sheet */}
      {showSwap && (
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
    </>
  );
}
