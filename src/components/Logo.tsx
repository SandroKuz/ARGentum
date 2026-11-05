/**
 * ARdesign — знак «Диафрагма» (ноябрь 2026, решение основателя).
 *
 * Шесть лепестков диафрагмы, в центре фокуса — коралловый «предмет»:
 * то, что покупатель ставит в комнату через камеру. Плоско, два цвета,
 * без градиентов и теней; держит 16 px и печать в один цвет.
 *
 * Отличие от известных «диафрагм» (напр. Aperture Science / Valve: 8
 * сегментов, пустой центр): 6 лепестков + заполненный коралловый центр +
 * словесная часть ARdesign. Регистрировать — комбинированным знаком.
 *
 * Цвета = токены «Шоурума»: --sr-ink #1D1D1F, --sr-accent #FF6B5B.
 * Подробно: docs/BRAND-KIT.md.
 */
import { useId } from "react";

export const LOGO_FILL = "#1D1D1F";
export const LOGO_ACCENT = "#FF6B5B";

// Геометрия: шестиугольное отверстие r=17 вокруг центра (50,50), разрезы
// между лепестками — продолжения его сторон до края диска R=42.
const HEX = "50,33 64.72,41.5 64.72,58.5 50,67 35.28,58.5 35.28,41.5";
const CUTS =
  "M64.72 41.5L116.68 71.5M64.72 58.5L64.72 118.5M50 67L-1.96 97" +
  "M35.28 58.5L-16.68 28.5M35.28 41.5L35.28 -18.5M50 33L101.96 3";

interface IconProps {
  size?: number;
  className?: string;
  /** Цвет лепестков: графит на светлом, белый на тёмном. */
  fill?: string;
  /** Одно «раскрытие» диафрагмы при появлении (prefers-reduced-motion гасит). */
  animate?: boolean;
}

export function LogoIcon({ size = 40, className = "", fill = LOGO_FILL, animate = false }: IconProps) {
  const mask = "ard-ap-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`logo-mark${animate ? " logo-mark--animate" : ""} ${className}`}
      role="img"
      aria-label="ARdesign"
    >
      <defs>
        <mask id={mask}>
          <circle cx="50" cy="50" r="42" fill="#fff" />
          <polygon points={HEX} fill="#000" />
          <path d={CUTS} stroke="#000" strokeWidth="3.4" strokeLinecap="round" />
        </mask>
      </defs>
      <g className="logo-mark-blades">
        <circle cx="50" cy="50" r="42" fill={fill} mask={`url(#${mask})`} />
      </g>
      <circle className="logo-mark-dot" cx="50" cy="50" r="8" fill={LOGO_ACCENT} />
    </svg>
  );
}

interface LogoProps extends IconProps {
  withText?: boolean;
  textColor?: string;
  dark?: boolean;
  layout?: "vertical" | "horizontal";
}

export function Logo({
  size = 40,
  withText = true,
  textColor,
  dark = false,
  layout = "vertical",
  className = "",
  animate = false,
}: LogoProps) {
  const ink = dark ? "#FFFFFF" : LOGO_FILL;
  if (!withText) return <LogoIcon size={size} className={className} fill={ink} animate={animate} />;

  // Словесная часть — Onest (единственная гарнитура продукта, см. DESIGN.md).
  const wordmark = (
    <span
      className="logo-wordmark"
      style={{
        fontSize: layout === "vertical" ? Math.round(size * 0.62) : Math.round(size * 0.72),
        fontFamily: "Onest, -apple-system, 'Segoe UI', Roboto, sans-serif",
        fontWeight: 650,
        letterSpacing: "-0.035em",
        color: textColor ?? ink,
        lineHeight: 1,
      }}
    >
      ARdesign
    </span>
  );

  return (
    <span
      className={`logo-brand${layout === "vertical" ? " logo-brand--vertical" : ""} ${className}`}
      style={{
        display: "inline-flex",
        flexDirection: layout === "vertical" ? "column" : "row",
        alignItems: "center",
        gap: Math.round(size * (layout === "vertical" ? 0.16 : 0.3)),
        lineHeight: 1,
      }}
    >
      <LogoIcon size={size} fill={ink} animate={animate} />
      {wordmark}
    </span>
  );
}
