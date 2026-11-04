/**
 * DimensionOverlay — живые размерные линии на 3D-модели (Ш и В в миллиметрах).
 *
 * Отвечает на главный страх покупателя «а влезет?» ещё ДО входа в AR: линии
 * привязаны к рёбрам bounding box самой модели (model-viewer hotspots), поэтому
 * вращаются вместе с ней и всегда показывают реальные габариты из GLB.
 * Конкурентный разбор (docs/COMPETITORS-2026.md, фича №1).
 *
 * Использование — ребёнок <model-viewer>:
 *   <model-viewer ref={mv}> <DimensionOverlay mv={mv} ready={loaded} /> </model-viewer>
 * `ready` = модель загружена (по событию load); при смене src выставьте false→true.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { ModelViewerElement } from "@google/model-viewer";

type Vec = { x: number; y: number; z: number };

const SPOTS = ["l", "r", "t", "w", "h"] as const;
const slot = (k: string) => `hotspot-dim-${k}`;

/** 0.964 м → «960 мм»: округляем до 10 мм — точнее покупателю не нужно. */
const mm = (m: number) => `${Math.round((m * 1000) / 10) * 10} мм`;

export function DimensionOverlay({ mv, ready }: { mv: RefObject<ModelViewerElement | null>; ready: boolean }) {
  const [dims, setDims] = useState<Vec | null>(null);
  const lineW = useRef<SVGLineElement>(null);
  const lineH = useRef<SVGLineElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = mv.current;
    if (!ready || !el) { setDims(null); return; }

    const s = el.getDimensions();
    const c = el.getBoundingBoxCenter();
    // Плоская или пустая модель — линии бессмысленны.
    if (!(s.x > 0.01 && s.y > 0.01)) { setDims(null); return; }

    const x2 = s.x / 2, y2 = s.y / 2, z2 = s.z / 2;
    // Передняя нижняя грань (ширина) + переднее правое ребро (высота).
    const pos: Record<(typeof SPOTS)[number], [number, number, number]> = {
      l: [c.x - x2, c.y - y2, c.z + z2],
      r: [c.x + x2, c.y - y2, c.z + z2],
      t: [c.x + x2, c.y + y2, c.z + z2],
      w: [c.x, c.y - y2, c.z + z2],
      h: [c.x + x2, c.y, c.z + z2],
    };
    for (const k of SPOTS) {
      const [px, py, pz] = pos[k];
      el.updateHotspot({ name: slot(k), position: `${px}m ${py}m ${pz}m` });
    }
    setDims({ x: s.x, y: s.y, z: s.z });

    // Линии пересчитываем каждый кадр: auto-rotate двигает камеру постоянно.
    let raf = 0;
    const draw = () => {
      const a = el.queryHotspot(slot("l"));
      const b = el.queryHotspot(slot("r"));
      const t = el.queryHotspot(slot("t"));
      if (a && b && t && lineW.current && lineH.current) {
        lineW.current.setAttribute("x1", String(a.canvasPosition.x));
        lineW.current.setAttribute("y1", String(a.canvasPosition.y));
        lineW.current.setAttribute("x2", String(b.canvasPosition.x));
        lineW.current.setAttribute("y2", String(b.canvasPosition.y));
        lineH.current.setAttribute("x1", String(b.canvasPosition.x));
        lineH.current.setAttribute("y1", String(b.canvasPosition.y));
        lineH.current.setAttribute("x2", String(t.canvasPosition.x));
        lineH.current.setAttribute("y2", String(t.canvasPosition.y));
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mv, ready]);

  const on = dims !== null;
  return (
    <>
      {SPOTS.filter(k => k === "l" || k === "r" || k === "t").map(k => (
        <span key={k} slot={slot(k)} className="dim-dot" data-on={on || undefined} aria-hidden />
      ))}
      <span slot={slot("w")} className="dim-label" data-on={on || undefined}>
        {dims ? mm(dims.x) : ""}
      </span>
      <span slot={slot("h")} className="dim-label dim-label--h" data-on={on || undefined}>
        {dims ? mm(dims.y) : ""}
      </span>
      <svg ref={svg} className="dim-lines" data-on={on || undefined} aria-hidden>
        <line ref={lineW} />
        <line ref={lineH} />
      </svg>
    </>
  );
}
