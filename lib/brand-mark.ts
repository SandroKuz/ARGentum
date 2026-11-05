/**
 * Знак ARdesign «Диафрагма» для серверных SVG (OG-карточки, sharp → JPEG).
 * Та же геометрия, что в src/components/Logo.tsx и public/logo.svg.
 */
const HEX = "50,33 64.72,41.5 64.72,58.5 50,67 35.28,58.5 35.28,41.5";
const CUTS =
  "M64.72 41.5L116.68 71.5M64.72 58.5L64.72 118.5M50 67L-1.96 97" +
  "M35.28 58.5L-16.68 28.5M35.28 41.5L35.28 -18.5M50 33L101.96 3";

export const BRAND_INK = "#1D1D1F";
export const BRAND_ACCENT = "#FF6B5B";

/** <g> со знаком в квадрате size×size с левым верхним углом (x, y). */
export function brandMarkSvg(opts: { x: number; y: number; size: number; ink?: string; id: string }): string {
  const { x, y, size, ink = BRAND_INK, id } = opts;
  const k = size / 100;
  return `<g transform="translate(${x},${y}) scale(${k})">
    <defs><mask id="${id}"><circle cx="50" cy="50" r="42" fill="#fff"/><polygon points="${HEX}" fill="#000"/>
      <path d="${CUTS}" stroke="#000" stroke-width="3.4" stroke-linecap="round"/></mask></defs>
    <circle cx="50" cy="50" r="42" fill="${ink}" mask="url(#${id})"/>
    <circle cx="50" cy="50" r="8" fill="${BRAND_ACCENT}"/>
  </g>`;
}
