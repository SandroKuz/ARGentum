import { useEffect, useState } from "react";

/**
 * Locally-generated QR (no third-party API → no URL leak, works offline).
 * `qrcode` is lazy-loaded so it never weighs on pages that don't show it.
 */
export function QrToPhone({ url, size = 112 }: { url: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    import("qrcode")
      .then(QR => QR.toDataURL(url, { width: size, margin: 1, color: { dark: "#0f172a", light: "#ffffff" } }))
      .then(d => { if (alive) setSrc(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, [url, size]);

  if (!src) return <div className="ar-ns-qr ar-ns-qr--loading" style={{ width: size, height: size }} aria-hidden />;
  return <img className="ar-ns-qr" src={src} alt="QR-код для открытия на смартфоне" width={size} height={size} />;
}
