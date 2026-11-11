/**
 * MeasurementGuide — door size information overlay.
 * Shows door dimensions, standard sizes reference, and measurement tips.
 * Appears as a bottom sheet toggled from the ModelPage.
 */
import { Ruler, MoveVertical, MoveHorizontal, BrickWall, RotateCw, Box, type LucideIcon } from "lucide-react";

interface DoorSpec {
  width_mm: number;
  height_mm: number;
  depth_mm?: number;
  name: string;
}

const STANDARD_SIZES = [
  { label: "Стандарт квартиры", w: 860, h: 2050, note: "Самый популярный" },
  { label: "Входная 960",       w: 960, h: 2050, note: "Частный дом / новостройка" },
  { label: "Межкомнатная 700",  w: 700, h: 2000, note: "Ванная, санузел" },
  { label: "Межкомнатная 800",  w: 800, h: 2000, note: "Жилые комнаты" },
  { label: "Широкий проём",     w: 1200, h: 2100, note: "Двустворчатая" },
];

const TIPS: { icon: LucideIcon; tip: string }[] = [
  { icon: Ruler, tip: "Измерьте проём по ширине в трёх точках — берите минимум" },
  { icon: MoveVertical, tip: "Высота — от пола до дверной перемычки" },
  { icon: BrickWall, tip: "Учтите толщину наличников: +5–7 см с каждой стороны" },
  { icon: MoveHorizontal, tip: "Глубина коробки должна равняться толщине стены" },
  { icon: RotateCw, tip: "Направление открывания: смотрите на петли в AR-примерке" },
];

function ProgressBar({ value, max, color = "#0071e3" }: { value: number; max: number; color?: string }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div style={{ height: 6, borderRadius: 3, background: "var(--border, rgba(0,0,0,.1))", overflow: "hidden" }}>
      <div style={{ height: "100%", borderRadius: 3, width: `${pct}%`, background: color, transition: "width .4s" }} />
    </div>
  );
}

export function MeasurementGuide({ spec, onClose }: { spec: DoorSpec; onClose: () => void }) {
  const { width_mm, height_mm, depth_mm = 75, name } = spec;
  const aspectRatio = height_mm / width_mm;
  const doorScale = Math.min(140, Math.max(60, 90 / aspectRatio)); // px width for diagram

  // Human height reference: avg 175cm
  const humanH = 1750;
  const humanPct = (humanH / height_mm) * 100;

  // Find closest standard
  const closest = STANDARD_SIZES.reduce((best, s) => {
    const d = Math.abs(s.w - width_mm) + Math.abs(s.h - height_mm);
    return d < (Math.abs(best.w - width_mm) + Math.abs(best.h - height_mm)) ? s : best;
  });
  const isStandard = Math.abs(closest.w - width_mm) < 20 && Math.abs(closest.h - height_mm) < 20;

  return (
    <div className="measure-sheet-overlay" onClick={onClose}>
      <div className="measure-sheet" onClick={e => e.stopPropagation()}>
        {/* Handle */}
        <div className="measure-handle" />

        <div className="measure-header">
          <h3 className="measure-title">Размеры двери</h3>
          <button className="measure-close" onClick={onClose} aria-label="Закрыть">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="measure-body">
          {/* Door diagram */}
          <div className="measure-diagram">
            <div className="measure-door-wrap" style={{ width: doorScale }}>
              {/* Door silhouette */}
              <div className="measure-door" style={{ width: doorScale, height: doorScale * aspectRatio }}>
                {/* Width label */}
                <div className="measure-dim-w">
                  <span className="measure-dim-line measure-dim-line-h" />
                  <span className="measure-dim-val">{width_mm}</span>
                </div>
                {/* Height label */}
                <div className="measure-dim-h">
                  <span className="measure-dim-line measure-dim-line-v" />
                  <span className="measure-dim-val">{height_mm}</span>
                </div>
                {/* Door handle */}
                <div className="measure-door-handle" />
              </div>
              {/* Human silhouette */}
              <div className="measure-human" style={{ height: `${humanPct}%` }}>
                <div className="measure-human-head" />
                <div className="measure-human-body" />
              </div>
            </div>
          </div>

          {/* Dimension pills */}
          <div className="measure-pills">
            <div className="measure-pill">
              <span className="measure-pill-icon">↔</span>
              <div>
                <p className="measure-pill-val">{width_mm} мм</p>
                <p className="measure-pill-label">Ширина</p>
              </div>
            </div>
            <div className="measure-pill">
              <span className="measure-pill-icon">↕</span>
              <div>
                <p className="measure-pill-val">{height_mm} мм</p>
                <p className="measure-pill-label">Высота</p>
              </div>
            </div>
            <div className="measure-pill">
              <span className="measure-pill-icon"><Box size={18} strokeWidth={1.8} aria-hidden="true" /></span>
              <div>
                <p className="measure-pill-val">{depth_mm} мм</p>
                <p className="measure-pill-label">Глубина</p>
              </div>
            </div>
          </div>

          {/* Standard match */}
          <div className={`measure-standard-tag ${isStandard ? "measure-standard-match" : "measure-standard-custom"}`}>
            {isStandard
              ? `Стандартный размер — ${closest.label} (${closest.note})`
              : `Нестандартный размер — требуется проверка проёма`}
          </div>

          {/* Area & proportions */}
          <div className="measure-section">
            <p className="measure-section-title">Площадь и пропорции</p>
            <div className="measure-prop-rows">
              <div className="measure-prop-row">
                <span>Площадь полотна</span>
                <strong>{((width_mm * height_mm) / 1_000_000).toFixed(2)} м²</strong>
              </div>
              <div className="measure-prop-row">
                <span>Соотношение</span>
                <strong>1 : {(height_mm / width_mm).toFixed(2)}</strong>
              </div>
              <div className="measure-prop-row">
                <span>Человек проходит</span>
                <strong>{humanPct >= 100 ? "свободно" : "с трудом"}</strong>
              </div>
            </div>
          </div>

          {/* Standard sizes */}
          <div className="measure-section">
            <p className="measure-section-title">Стандартные размеры</p>
            {STANDARD_SIZES.map(s => {
              const isCurrent = Math.abs(s.w - width_mm) < 20 && Math.abs(s.h - height_mm) < 20;
              return (
                <div key={s.label} className={`measure-std-row ${isCurrent ? "measure-std-current" : ""}`}>
                  <div>
                    <p className="measure-std-label">{s.label}</p>
                    <p className="measure-std-note">{s.note}</p>
                  </div>
                  <span className="measure-std-size">{s.w}×{s.h}</span>
                </div>
              );
            })}
          </div>

          {/* Measurement tips */}
          <div className="measure-section">
            <p className="measure-section-title">Как измерить проём</p>
            <div className="measure-tips">
              {TIPS.map((t, i) => (
                <div key={i} className="measure-tip">
                  <span className="measure-tip-icon" aria-hidden="true"><t.icon size={16} strokeWidth={1.8} /></span>
                  <span className="measure-tip-text">{t.tip}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
