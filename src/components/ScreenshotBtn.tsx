export function ScreenshotBtn() {
  const takeScreenshot = async () => {
    const viewer = document.getElementById("ar-viewer") as any;
    if (!viewer?.toBlob) return;

    try {
      const blob = await viewer.toBlob({ idealAspect: true });
      const img = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);

      // Watermark
      const pad = 16;
      const fontSize = Math.max(16, Math.round(img.width / 30));
      ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
      const text = "DesignAR.by";
      const metrics = ctx.measureText(text);
      const boxW = metrics.width + pad * 2;
      const boxH = fontSize + pad * 1.5;
      const x = img.width - boxW - pad;
      const y = img.height - boxH - pad;

      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 8);
      ctx.fill();

      ctx.fillStyle = "#0058a3";
      ctx.fillText(text, x + pad, y + boxH - pad * 0.6);

      canvas.toBlob(b => {
        if (!b) return;
        const url = URL.createObjectURL(b);
        const a = document.createElement("a");
        a.href = url;
        a.download = `DesignAR-screenshot.png`;
        a.click();
        URL.revokeObjectURL(url);
      }, "image/png");
    } catch (e) {
      console.error("Screenshot failed:", e);
    }
  };

  return (
    <button className="icon-btn" onClick={takeScreenshot} aria-label="Скриншот" title="Скриншот">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    </button>
  );
}
