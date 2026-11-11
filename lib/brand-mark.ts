/**
 * Знак ARdesign «Лента» для серверных SVG (OG-карточки, sharp → JPEG).
 * Та же геометрия, что в src/components/Logo.tsx.
 */
import { MARK_PATHS } from "../src/lib/brand-geom.js";

export const BRAND_INK = "#1D1D1F";
export const BRAND_ACCENT = "#FF6B5B";

/** <g> со знаком в квадрате size×size с левым верхним углом (x, y). */
export function brandMarkSvg(opts: { x: number; y: number; size: number; ink?: string; id?: string }): string {
  const { x, y, size, ink = BRAND_INK } = opts;
  const back = ink.toUpperCase() === "#FFFFFF" ? "#FF8A7C" : BRAND_ACCENT;
  const k = size / 100;
  const paths = MARK_PATHS.map(([d, f]) => `<path d="${d}" fill="${f ? ink : back}" stroke="${f ? ink : back}" stroke-width="1.4" stroke-linejoin="round"/>`).join("");
  return `<g transform="translate(${x},${y}) scale(${k})">${paths}</g>`;
}
