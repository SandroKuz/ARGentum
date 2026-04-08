import { useCallback, useRef } from "react";
import { LogoIcon } from "./Logo";
import type { ModelViewerElement } from "@google/model-viewer";

interface Props {
  viewerRef: React.RefObject<ModelViewerElement | null>;
  visible: boolean;
}

const TRANSLATE_STEP_M = 0.04;
const SCALE_FACTOR     = 0.10;
const ROTATE_STEP_DEG  = 15;
const MIN_SCALE        = 0.3;
const MAX_SCALE        = 3.0;

// Shared SVG wrapper — eliminates 6 repeated attributes across 9 icons
function Ico({ size = 20, sw = 2.5, children }: { size?: number; sw?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

// Event handler factory — eliminates e.preventDefault() boilerplate on 8 buttons
const pd = (fn: () => void) => (e: React.PointerEvent) => { e.preventDefault(); fn(); };

export function ArOverlay({ viewerRef, visible }: Props) {
  const scaleRef    = useRef(1.0);
  const rotationRef = useRef(0);
  const posRef      = useRef({ x: 0, z: 0 });

  const apply = useCallback(() => {
    const v = viewerRef.current;
    if (!v) return;
    const s = scaleRef.current;
    v.setAttribute("scale", `${s} ${s} ${s}`);
    v.setAttribute("orientation", `0deg ${rotationRef.current}deg 0deg`);
  }, [viewerRef]);

  const translate = useCallback((dx: number, dz: number) => {
    posRef.current.x += dx;
    posRef.current.z += dz;
    apply();
  }, [apply]);

  const scale = useCallback((delta: number) => {
    scaleRef.current = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scaleRef.current + delta));
    apply();
  }, [apply]);

  const rotate = useCallback((deg: number) => {
    rotationRef.current = (rotationRef.current + deg + 360) % 360;
    apply();
  }, [apply]);

  const reset = useCallback(() => {
    scaleRef.current = 1.0; rotationRef.current = 0; posRef.current = { x: 0, z: 0 };
    const v = viewerRef.current;
    if (!v) return;
    v.setAttribute("scale", "1 1 1");
    v.setAttribute("orientation", "0deg 0deg 0deg");
  }, [viewerRef]);

  if (!visible) return null;

  return (
    <div className="ar-overlay" aria-hidden="true">

      {/* Watermark */}
      <div className="ar-watermark">
        <LogoIcon size={52} className="ar-watermark-icon" />
        <span className="ar-watermark-text">AR<b>design</b></span>
      </div>

      {/* Manipulation pad */}
      <div className="ar-manip-pad">

        {/* Scale & Rotate row */}
        <div className="ar-manip-row ar-manip-row--top">
          <button className="ar-manip-btn ar-manip-btn--rotate" onPointerDown={pd(() => rotate(-ROTATE_STEP_DEG))} aria-label="Повернуть влево">
            <Ico sw={2.2}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></Ico>
          </button>
          <button className="ar-manip-btn ar-manip-btn--scale-down" onPointerDown={pd(() => scale(-SCALE_FACTOR))} aria-label="Уменьшить">
            <Ico><line x1="5" y1="12" x2="19" y2="12" /></Ico>
          </button>
          <button className="ar-manip-btn ar-manip-btn--scale-up" onPointerDown={pd(() => scale(SCALE_FACTOR))} aria-label="Увеличить">
            <Ico><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></Ico>
          </button>
          <button className="ar-manip-btn ar-manip-btn--rotate" onPointerDown={pd(() => rotate(ROTATE_STEP_DEG))} aria-label="Повернуть вправо">
            <Ico sw={2.2}><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /></Ico>
          </button>
        </div>

        {/* D-pad */}
        <div className="ar-dpad">
          <button className="ar-dpad-btn ar-dpad-up" onPointerDown={pd(() => translate(0, -TRANSLATE_STEP_M))} aria-label="Вперёд">
            <Ico size={18}><polyline points="18 15 12 9 6 15" /></Ico>
          </button>
          <div className="ar-dpad-mid">
            <button className="ar-dpad-btn ar-dpad-left" onPointerDown={pd(() => translate(-TRANSLATE_STEP_M, 0))} aria-label="Влево">
              <Ico size={18}><polyline points="15 18 9 12 15 6" /></Ico>
            </button>
            <button className="ar-dpad-center" onPointerDown={pd(reset)} aria-label="Сбросить положение">
              <Ico size={14}><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 .49-4.5" /></Ico>
            </button>
            <button className="ar-dpad-btn ar-dpad-right" onPointerDown={pd(() => translate(TRANSLATE_STEP_M, 0))} aria-label="Вправо">
              <Ico size={18}><polyline points="9 18 15 12 9 6" /></Ico>
            </button>
          </div>
          <button className="ar-dpad-btn ar-dpad-down" onPointerDown={pd(() => translate(0, TRANSLATE_STEP_M))} aria-label="Назад">
            <Ico size={18}><polyline points="6 9 12 15 18 9" /></Ico>
          </button>
        </div>

        <p className="ar-manip-hint">Перемещение · Масштаб · Поворот</p>
      </div>
    </div>
  );
}
