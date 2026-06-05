import { useState } from "react";
import { toast } from "../hooks/useToast";
import { useArHistory } from "../hooks/useArHistory";
import { metrica } from "../lib/metrica";
import type { ModelViewerElement } from "@google/model-viewer";

interface Props {
  productId?: number;
  productName?: string;
  productPrice?: string;
  labelled?: boolean;
}

// Cached HTMLImageElement of /logo.svg so the watermark is the real PortalMark
// (coral arch portal), not a flat text pill. Loaded once per session, then
// drawn via ctx.drawImage. Falls back to text-only if the load fails — never
// blocks the screenshot.
let logoImgPromise: Promise<HTMLImageElement | null> | null = null;
function loadLogo(): Promise<HTMLImageElement | null> {
  if (logoImgPromise) return logoImgPromise;
  logoImgPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/logo.svg";
  });
  return logoImgPromise;
}

export function ScreenshotBtn({ productId, productName, productPrice, labelled }: Props = {}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { save: saveToHistory } = useArHistory();

  const capture = async () => {
    const viewer = document.getElementById("ar-viewer") as ModelViewerElement | null;
    if (!viewer?.toBlob || busy) return;
    setBusy(true);
    try {
      const blob: Blob = await viewer.toBlob();
      const img = await createImageBitmap(blob);

      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1080 / img.width);
      canvas.width  = Math.round(img.width  * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d")!;

      // AR screenshot
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Bottom gradient overlay
      const grad = ctx.createLinearGradient(0, canvas.height * 0.6, 0, canvas.height);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.72)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const pad = canvas.width * 0.05;

      // Product name
      if (productName) {
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.round(canvas.width * 0.046)}px -apple-system,sans-serif`;
        ctx.textBaseline = "alphabetic";
        const nameY = canvas.height - (productPrice ? canvas.height * 0.12 : canvas.height * 0.07);
        ctx.fillText(productName, pad, nameY);
      }
      // Price
      if (productPrice) {
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.font = `${Math.round(canvas.width * 0.036)}px -apple-system,sans-serif`;
        ctx.fillText(productPrice, pad, canvas.height - canvas.height * 0.065);
      }

      // Brand pill — bottom-right. Real PortalMark logo + "ARdesign" wordmark
      // on a frosted-dark pill. Reads as a watermark, not an ad — partner sees
      // the brand glyph not just text.
      const logo = await loadLogo();
      const pillH = canvas.height * 0.07;
      const pillText = "ARdesign";
      ctx.font = `700 ${Math.round(pillH * 0.46)}px Outfit,-apple-system,sans-serif`;
      const textW = ctx.measureText(pillText).width;
      const logoSize = pillH * 0.7;
      const innerGap = pillH * 0.22;
      const sidePad = pillH * 0.42;
      const pillW = sidePad + logoSize + innerGap + textW + sidePad;
      const pillX = canvas.width - pillW - pad;
      const pillY = canvas.height - pillH - pad * 0.9;
      const r = pillH / 2;

      // Frosted dark pill — sits well over any AR background
      ctx.fillStyle = "rgba(11,14,24,0.78)";
      ctx.beginPath();
      ctx.moveTo(pillX + r, pillY);
      ctx.lineTo(pillX + pillW - r, pillY);
      ctx.arcTo(pillX + pillW, pillY, pillX + pillW, pillY + r, r);
      ctx.lineTo(pillX + pillW, pillY + pillH - r);
      ctx.arcTo(pillX + pillW, pillY + pillH, pillX + pillW - r, pillY + pillH, r);
      ctx.lineTo(pillX + r, pillY + pillH);
      ctx.arcTo(pillX, pillY + pillH, pillX, pillY + pillH - r, r);
      ctx.lineTo(pillX, pillY + r);
      ctx.arcTo(pillX, pillY, pillX + r, pillY, r);
      ctx.closePath();
      ctx.fill();

      // Thin coral hairline outline — premium watermark feel
      ctx.lineWidth = Math.max(1, canvas.width * 0.0015);
      ctx.strokeStyle = "rgba(255,111,97,0.55)";
      ctx.stroke();

      const logoX = pillX + sidePad;
      const logoY = pillY + (pillH - logoSize) / 2;
      if (logo) {
        ctx.drawImage(logo, logoX, logoY, logoSize, logoSize);
      } else {
        // Fallback: coral circle so the watermark never reads as broken
        ctx.fillStyle = "#ff6f61";
        ctx.beginPath();
        ctx.arc(logoX + logoSize / 2, logoY + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(pillText, logoX + logoSize + innerGap, pillY + pillH / 2);

      const shareBlob: Blob = await new Promise(res =>
        canvas.toBlob(b => res(b!), "image/jpeg", 0.93)
      );
      const fname = `ARdesign-${(productName ?? "door").replace(/\s+/g, "-")}.jpg`;
      const shareFile = new File([shareBlob], fname, { type: "image/jpeg" });

      // Auto-save to AR History (silent, non-blocking)
      if (productId && productName) {
        saveToHistory(productId, productName, shareBlob).catch(() => {});
      }

      if (navigator.share && navigator.canShare?.({ files: [shareFile] })) {
        await navigator.share({
          title: productName ?? "ARdesign",
          text: `Примерил у себя дома: «${productName ?? ""}» — ARdesign.by`,
          files: [shareFile],
        });
        toast.success("Фото отправлено!", "📸");
      } else {
        const url = URL.createObjectURL(shareBlob);
        const a = document.createElement("a");
        a.href = url; a.download = fname; a.click();
        URL.revokeObjectURL(url);
        toast.success("Фото сохранено", "💾");
      }

      if (productId) metrica.arScreenshot(productId);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch { /**/ }
    finally { setBusy(false); }
  };

  if (labelled) {
    return (
      <button className={`ar-action-labelled ${done ? "ar-action-labelled--active" : ""}`} onClick={capture} disabled={busy} aria-label="Скриншот">
        {busy ? (
          <span className="ar-action-spinner" />
        ) : done ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
        )}
        <span>{done ? "Сохранено" : "Фото"}</span>
      </button>
    );
  }

  return (
    <button className="icon-btn screenshot-btn" onClick={capture} disabled={busy} aria-label="Скриншот">
      {busy ? (
        <span className="screenshot-spinner" />
      ) : done ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34c759" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      )}
    </button>
  );
}
