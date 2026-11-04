/**
 * BeforeAfter — interactive split-screen slider.
 *
 * Left side:  "До" — photo of the room / doorway without the door
 * Right side: "После" — 3D model-viewer render of the selected door
 *
 * The user drags the divider to reveal more of either side.
 * Works with mouse, touch, and keyboard (← →).
 *
 * Usage:
 *   <BeforeAfter modelUrl="/models/door_723.glb" thumbnail={null} />
 */
import { useEffect, useRef, useState, useCallback } from "react";
import "@google/model-viewer";

interface Props {
  modelUrl: string;
  thumbnail: string | null;
  productName: string;
}

const CLAMP = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function BeforeAfter({ modelUrl, thumbnail, productName }: Props) {
  const [pct, setPct] = useState(50);          // divider position 0–100
  const [dragging, setDragging] = useState(false);
  const [revealed, setRevealed] = useState(false); // one-time animation on mount
  const containerRef = useRef<HTMLDivElement>(null);

  // Reveal animation on mount: sweep from 95→50
  useEffect(() => {
    const t1 = setTimeout(() => setRevealed(true), 400);
    const t2 = setTimeout(() => setPct(50), 800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  useEffect(() => {
    if (revealed) {
      let p = 95;
      const step = () => {
        p = Math.max(50, p - 2.5);
        setPct(p);
        if (p > 50) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  }, [revealed]);

  const getPct = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return 50;
    return CLAMP(((clientX - rect.left) / rect.width) * 100, 2, 98);
  }, []);

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (!dragging) return;
    setPct(getPct(e.clientX));
  }, [dragging, getPct]);

  const onTouchMove = useCallback((e: TouchEvent) => {
    if (!dragging) return;
    e.preventDefault();
    setPct(getPct(e.touches[0].clientX));
  }, [dragging, getPct]);

  const stopDrag = useCallback(() => setDragging(false), []);

  useEffect(() => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopDrag);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", stopDrag);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", stopDrag);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", stopDrag);
    };
  }, [onMouseMove, onTouchMove, stopDrag]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft")  setPct(p => CLAMP(p - 5, 2, 98));
    if (e.key === "ArrowRight") setPct(p => CLAMP(p + 5, 2, 98));
  };

  return (
    <div className="ba-wrap">
      {/* Label row */}
      <div className="ba-labels">
        <span className="ba-label ba-label--before">До</span>
        <span className="ba-label ba-label--after">После</span>
      </div>

      {/* Slider container */}
      <div
        ref={containerRef}
        className="ba-container"
        role="slider"
        aria-label="До/После сравнение двери"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={2}
        aria-valuemax={98}
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {/* ── BEFORE side (left) — empty doorway placeholder ── */}
        <div className="ba-side ba-side--before">
          <div className="ba-before-content">
            {thumbnail ? (
              <img src={thumbnail} alt="Без двери" className="ba-before-img" />
            ) : (
              <div className="ba-doorway-silhouette">
                {/* Doorway outline */}
                <div className="ba-doorway-frame">
                  <div className="ba-doorway-arch" />
                </div>
                <p className="ba-before-hint">Без двери</p>
              </div>
            )}
          </div>
          {/* Dark overlay for visual depth */}
          <div className="ba-before-vignette" />
        </div>

        {/* ── AFTER side (right) — 3D model-viewer ── */}
        <div className="ba-side ba-side--after" style={{ clipPath: `inset(0 0 0 ${pct}%)` }}>
          <model-viewer
            src={modelUrl}
            camera-controls=""
            auto-rotate=""
            shadow-intensity="1.2"
            environment-image="neutral"
            style={{ width: "100%", height: "100%", background: "transparent" }}
            aria-label={productName}
          />
          <div className="ba-after-tag">С дверью</div>
        </div>

        {/* ── Divider line + handle ── */}
        <div
          className={`ba-divider ${dragging ? "ba-divider--dragging" : ""}`}
          style={{ left: `${pct}%` }}
          onMouseDown={e => { e.preventDefault(); setDragging(true); }}
          onTouchStart={e => { e.preventDefault(); setDragging(true); }}
          aria-hidden="true"
        >
          <div className="ba-handle">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </div>
        </div>

        {/* Tap hint — fades after first interaction */}
        {pct === 50 && !dragging && (
          <div className="ba-tap-hint">← Перетащи →</div>
        )}
      </div>

      {/* Keyboard hint */}
      <p className="ba-kbd-hint">Используйте ← → для точной настройки</p>
    </div>
  );
}
