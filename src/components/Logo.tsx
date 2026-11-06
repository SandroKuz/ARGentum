/**
 * ARdesign — знак «Лента» (ноябрь 2026, выбор основателя).
 *
 * Лента Мёбиуса, свёрнутая в бесконечность: один перекрут — лицевая сторона
 * (ваша комната, графит/белый) перетекает в изнанку (виртуальный предмет,
 * коралл) без шва. Большой живой вариант — облако точек на главной
 * (ParticleInfinity); здесь — плоская версия для шапки, вкладки и иконок,
 * посчитанная из той же поверхности (96 граней, порядок художника).
 * Никогда синим и никогда градиентом (отличие от Meta) — docs/BRAND-KIT.md.
 */
export const LOGO_FILL = "#1D1D1F";
export const LOGO_ACCENT = "#FF6B5B";

import { MARK_PATHS } from "../lib/brand-geom";
export { MARK_PATHS };

interface IconProps {
  size?: number;
  className?: string;
  /** Цвет лицевой стороны: графит на светлом, белый на тёмном. */
  fill?: string;
  /** Мягкое появление (prefers-reduced-motion гасит). */
  animate?: boolean;
}

export function LogoIcon({ size = 40, className = "", fill = LOGO_FILL, animate = false }: IconProps) {
  const back = fill.toLowerCase() === "#ffffff" ? "#FF8A7C" : LOGO_ACCENT;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      className={`logo-mark${animate ? " logo-mark--animate" : ""} ${className}`}
      role="img"
      aria-label="ARdesign"
    >
      {MARK_PATHS.map(([d, face], i) => (
        <path key={i} d={d} fill={face ? fill : back} stroke={face ? fill : back} strokeWidth={1.4} strokeLinejoin="round" />
      ))}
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
  const wordmark = (
    <span
      className="logo-wordmark"
      style={{
        fontSize: layout === "vertical" ? Math.round(size * 0.6) : Math.round(size * 0.66),
        fontFamily: "'Tenor Sans', Onest, -apple-system, 'Segoe UI', sans-serif",
        fontWeight: 400,
        letterSpacing: "0.01em",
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
        gap: Math.round(size * (layout === "vertical" ? 0.16 : 0.26)),
        lineHeight: 1,
      }}
    >
      <LogoIcon size={size} fill={ink} animate={animate} />
      {wordmark}
    </span>
  );
}
