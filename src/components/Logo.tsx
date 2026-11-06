/**
 * ARdesign — знак «Два мира» (ноябрь 2026, выбор основателя).
 *
 * Бесконечность-лемниската, нарисованная одной линией: левая петля —
 * ваша комната (графит), правая — виртуальный предмет (коралл). Два кольца
 * AR, которые встретились. Плоско, без градиентов; держит 16 px.
 * Отличие от самой известной «бесконечности» (Meta — синяя объёмная петля
 * с градиентом): плоская двухцветная лемниската. Синим и градиентом —
 * никогда (docs/BRAND-KIT.md).
 */
export const LOGO_FILL = "#1D1D1F";
export const LOGO_ACCENT = "#FF6B5B";

// Лемниската Бернулли, a=44, вертикальный масштаб 1.35 (петли круглее для 16 px).
export const MARK_LEFT = "M50.0 50.0L48.9 48.5L47.8 47.1L46.7 45.6L45.6 44.2L44.5 42.8L43.3 41.4L42.1 40.0L40.9 38.7L39.6 37.4L38.3 36.1L37.0 34.9L35.5 33.8L34.1 32.7L32.5 31.8L30.9 30.9L29.3 30.2L27.5 29.6L25.7 29.2L23.9 29.0L22.0 29.0L20.1 29.3L18.3 29.8L16.4 30.6L14.5 31.7L12.8 33.1L11.2 34.8L9.7 36.8L8.4 39.1L7.4 41.6L6.6 44.3L6.2 47.1L6.0 50.0L6.2 52.9L6.6 55.7L7.4 58.4L8.4 60.9L9.7 63.2L11.2 65.2L12.8 66.9L14.5 68.3L16.4 69.4L18.3 70.2L20.1 70.7L22.0 71.0L23.9 71.0L25.7 70.8L27.5 70.4L29.3 69.8L30.9 69.1L32.5 68.2L34.1 67.3L35.5 66.2L37.0 65.1L38.3 63.9L39.6 62.6L40.9 61.3L42.1 60.0L43.3 58.6L44.5 57.2L45.6 55.8L46.7 54.4L47.8 52.9L48.9 51.5L50.0 50.0";
export const MARK_RIGHT = "M50.0 50.0L51.1 48.5L52.2 47.1L53.3 45.6L54.4 44.2L55.5 42.8L56.7 41.4L57.9 40.0L59.1 38.7L60.4 37.4L61.7 36.1L63.0 34.9L64.5 33.8L65.9 32.7L67.5 31.8L69.1 30.9L70.7 30.2L72.5 29.6L74.3 29.2L76.1 29.0L78.0 29.0L79.9 29.3L81.7 29.8L83.6 30.6L85.5 31.7L87.2 33.1L88.8 34.8L90.3 36.8L91.6 39.1L92.6 41.6L93.4 44.3L93.8 47.1L94.0 50.0L93.8 52.9L93.4 55.7L92.6 58.4L91.6 60.9L90.3 63.2L88.8 65.2L87.2 66.9L85.5 68.3L83.6 69.4L81.7 70.2L79.9 70.7L78.0 71.0L76.1 71.0L74.3 70.8L72.5 70.4L70.7 69.8L69.1 69.1L67.5 68.2L65.9 67.3L64.5 66.2L63.0 65.1L61.7 63.9L60.4 62.6L59.1 61.3L57.9 60.0L56.7 58.6L55.5 57.2L54.4 55.8L53.3 54.4L52.2 52.9L51.1 51.5L50.0 50.0";
const SW = 10;

interface IconProps {
  size?: number;
  className?: string;
  /** Цвет «реальной» петли: графит на светлом, белый на тёмном. */
  fill?: string;
  /** Одна прорисовка линии при появлении (prefers-reduced-motion гасит). */
  animate?: boolean;
}

export function LogoIcon({ size = 40, className = "", fill = LOGO_FILL, animate = false }: IconProps) {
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
      <path className="logo-mark-real" d={MARK_LEFT} pathLength={100} stroke={fill} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <path className="logo-mark-virtual" d={MARK_RIGHT} pathLength={100} stroke={LOGO_ACCENT} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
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

  // Слово — Tenor Sans (гарнитура заголовков «Свет в темноте», см. DESIGN.md).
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
