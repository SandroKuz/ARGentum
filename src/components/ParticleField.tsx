import { useEffect, useRef } from "react";

/**
 * Lightweight glowing-particle field on <canvas>. Sprite-based (pre-rendered
 * radial glows + "lighter" compositing) so it stays smooth on phones. Sizes to
 * its parent, pauses when the tab is hidden, and is disabled for reduced-motion.
 */
const COLORS = ["#3b82f6", "#60a5fa", "#fb923c", "#a78bfa", "#dbeafe"];

export function ParticleField({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sprites = COLORS.map(c => {
      const s = document.createElement("canvas");
      const S = 32; s.width = S; s.height = S;
      const g = s.getContext("2d")!;
      const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      grad.addColorStop(0, c);
      grad.addColorStop(0.4, `${c}66`);
      grad.addColorStop(1, "transparent");
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);
      return s;
    });

    let w = 0, h = 0, raf = 0;
    type P = { x: number; y: number; vx: number; vy: number; size: number; a: number; s: number };
    let parts: P[] = [];

    const build = () => {
      const rect = parent.getBoundingClientRect();
      w = rect.width; h = rect.height;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(80, Math.max(24, Math.floor((w * h) / 16000)));
      parts = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.16,
        vy: (Math.random() - 0.5) * 0.16 - 0.04,
        size: Math.random() * 10 + 4,
        a: Math.random() * 0.5 + 0.22,
        s: Math.floor(Math.random() * sprites.length),
      }));
    };

    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -24) p.x = w + 24; else if (p.x > w + 24) p.x = -24;
        if (p.y < -24) p.y = h + 24; else if (p.y > h + 24) p.y = -24;
        ctx.globalAlpha = p.a;
        ctx.drawImage(sprites[p.s], p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      raf = requestAnimationFrame(tick);
    };

    build();
    tick();
    const ro = new ResizeObserver(build);
    ro.observe(parent);
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick); };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden />;
}
