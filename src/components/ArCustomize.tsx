/**
 * ArCustomize — physical-fit controls for AR (size + opening side).
 *
 * Council verdict: hide behind a single toggle to avoid clutter on the
 * product page. Only render for categories where physical fit matters.
 *
 *  Doors:           W × H sliders + side flip
 *  Windows:         W × H sliders
 *  Stairs/Fence/Gate: W × H × D sliders
 *  Anything else:   component renders nothing (gate at parent)
 *
 * Sliders are bounded ±20% around the declared dimension — outside that
 * range the AR fitting becomes meaningless and the GLB stops looking
 * like the product. Reset chip restores 100%.
 */
import { useState } from "react";
import { ALL_CATEGORIES } from "../lib/categories";

export interface CustomizeState {
  /** Multipliers (1 = original). Persisted across the AR session. */
  scaleW: number;
  scaleH: number;
  scaleD: number;
  /** "left" or "right" hinge. Only meaningful for doors. */
  side: "left" | "right";
}

export const DEFAULT_CUSTOMIZE: CustomizeState = {
  scaleW: 1, scaleH: 1, scaleD: 1, side: "right",
};

interface Props {
  category: string;
  /** Original dimensions in mm — shown next to sliders for reference. */
  width_mm: number;
  height_mm: number;
  depth_mm: number;
  value: CustomizeState;
  onChange: (next: CustomizeState) => void;
}

const RANGE = { min: 0.8, max: 1.2, step: 0.01 };

function fitGroup(category: string): "doors" | "windows" | "exterior" | null {
  const info = ALL_CATEGORIES.find(c => c.slug === category);
  if (!info) return null;
  if (category === "entrance" || category === "interior") return "doors";
  if (category === "windows") return "windows";
  if (info.group === "exterior" && (category === "stairs" || category === "fence" || category === "gate")) return "exterior";
  return null;
}

export function ArCustomize({ category, width_mm, height_mm, depth_mm, value, onChange }: Props) {
  const group = fitGroup(category);
  const [open, setOpen] = useState(false);
  if (!group) return null;

  const showDepth = group === "exterior";
  const showSide  = group === "doors";

  const update = (patch: Partial<CustomizeState>) => onChange({ ...value, ...patch });
  const isDirty =
    value.scaleW !== 1 || value.scaleH !== 1 || value.scaleD !== 1 || value.side !== "right";

  return (
    <div className="ar-custom">
      <button
        type="button"
        className={`ar-custom-toggle ${open ? "is-open" : ""}`}
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
      >
        <span>Размеры и сторона</span>
        {isDirty && <span className="ar-custom-dot" aria-label="Изменено" />}
        <svg className="ar-custom-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <polyline points={open ? "18 15 12 9 6 15" : "6 9 12 15 18 9"} />
        </svg>
      </button>

      {open && (
        <div className="ar-custom-body">
          <SliderRow label="Ширина" mm={width_mm}  v={value.scaleW} onChange={x => update({ scaleW: x })} />
          <SliderRow label="Высота" mm={height_mm} v={value.scaleH} onChange={x => update({ scaleH: x })} />
          {showDepth && (
            <SliderRow label="Глубина" mm={depth_mm} v={value.scaleD} onChange={x => update({ scaleD: x })} />
          )}
          {showSide && (
            <div className="ar-custom-row">
              <span className="ar-custom-row-label">Сторона</span>
              <div className="ar-custom-side">
                <button type="button"
                  className={`ar-side-btn ${value.side === "left" ? "is-active" : ""}`}
                  onClick={() => update({ side: "left" })}>← Левая</button>
                <button type="button"
                  className={`ar-side-btn ${value.side === "right" ? "is-active" : ""}`}
                  onClick={() => update({ side: "right" })}>Правая →</button>
              </div>
            </div>
          )}
          {isDirty && (
            <button type="button" className="ar-custom-reset" onClick={() => onChange(DEFAULT_CUSTOMIZE)}>
              Сбросить
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SliderRow({ label, mm, v, onChange }: { label: string; mm: number; v: number; onChange: (x: number) => void }) {
  return (
    <div className="ar-custom-row">
      <span className="ar-custom-row-label">{label}</span>
      <input
        type="range"
        min={RANGE.min} max={RANGE.max} step={RANGE.step}
        value={v}
        onChange={e => onChange(Number(e.target.value))}
        className="ar-custom-slider"
        aria-label={`${label} (миллиметры)`}
      />
      <span className="ar-custom-row-value">{Math.round(mm * v)} мм</span>
    </div>
  );
}
