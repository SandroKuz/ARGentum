/**
 * ARdesign Logo — three flat-design variants for selection.
 *
 *   variant="aperture" (default, current) — 8-blade aperture, flat charcoal.
 *                       Photography / vision metaphor → "we let you SEE it".
 *   variant="frame"   — minimal portal frame with corner brackets + interior
 *                       line. AR-bracket metaphor → "примерь в твоём пространстве".
 *   variant="cube"    — 3-face isometric cube, dark+mid+light triplet.
 *                       3D metaphor → instantly readable as "3D / spatial".
 *
 * All three: flat fills, no gradients, no shadows. Print-safe at any size.
 * Wordmark: single-weight Outfit Light "Ardesign" with wide tracking.
 *
 * Selection guide:
 *   - "aperture"  most distinctive, slight learning curve
 *   - "frame"     literal AR / measure / fit message
 *   - "cube"      most universal, immediate 3D meaning
 */

export type LogoVariant = "aperture" | "frame" | "cube";

interface LogoProps {
  size?: number;
  withText?: boolean;
  textColor?: string;
  className?: string;
  dark?: boolean;                          // true → white wordmark on dark bg
  layout?: "vertical" | "horizontal";     // default: "vertical"
  variant?: LogoVariant;                   // default: "aperture"
}

export const LOGO_FILL = "#3a3a3a";

export function LogoIcon({
  size = 40,
  className = "",
  fill = LOGO_FILL,
  variant = "aperture",
}: Pick<LogoProps, "size" | "className" | "variant"> & { fill?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ARdesign"
      role="img"
    >
      {variant === "aperture" && <ApertureMark fill={fill} />}
      {variant === "frame"    && <FrameMark    fill={fill} />}
      {variant === "cube"     && <CubeMark     fill={fill} />}
    </svg>
  );
}

/** Variant 1: 8-blade aperture (current). Refined editorial mark. */
function ApertureMark({ fill }: { fill: string }) {
  const blades = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <g transform="translate(50,50)">
      {blades.map(angle => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path
            d="M3,-7 C9,-19 22,-32 14,-44 C5,-50 -14,-38 -18,-25 C-21,-14 -10,-4 3,-7 Z"
            fill={fill}
          />
        </g>
      ))}
    </g>
  );
}

/** Variant 2: AR portal frame — corner brackets + interior dimension line.
 *  Reads as "примерь в твоём пространстве" — literal AR/AEC bracket. */
function FrameMark({ fill }: { fill: string }) {
  const stroke = fill;
  return (
    <g fill="none" stroke={stroke} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
      {/* Four corner brackets ⎡ ⎤ ⎣ ⎦ */}
      <path d="M18 32 V18 H32" />
      <path d="M68 18 H82 V32" />
      <path d="M82 68 V82 H68" />
      <path d="M32 82 H18 V68" />
      {/* Interior dimension: small dot + line to indicate "scaling / measure" */}
      <line x1="35" y1="50" x2="65" y2="50" strokeWidth="4" />
      <circle cx="35" cy="50" r="4" fill={fill} stroke="none" />
      <circle cx="65" cy="50" r="4" fill={fill} stroke="none" />
    </g>
  );
}

/** Variant 3: isometric cube — 3 visible faces, 3 tonal stops.
 *  Reads instantly as "3D / spatial". Most universal of the three. */
function CubeMark({ fill }: { fill: string }) {
  // Three tonal stops derived from a single source colour for the 3 faces.
  // Top:    fill  (lightest of the three since it catches "light")
  // Left:   ~70% lightness shift toward black
  // Right:  ~50% lightness shift toward black
  const top   = fill;
  const left  = "#1f1f1f";
  const right = "#5a5a5a";
  return (
    <g transform="translate(50,50)">
      {/* Top face (rhombus pointing up) */}
      <path d="M0,-30 L26,-15 L0,0 L-26,-15 Z" fill={top} />
      {/* Left face */}
      <path d="M-26,-15 L0,0 L0,30 L-26,15 Z" fill={left} />
      {/* Right face */}
      <path d="M26,-15 L0,0 L0,30 L26,15 Z" fill={right} />
    </g>
  );
}

export function Logo({
  size = 40,
  withText = true,
  textColor,
  dark = false,
  layout = "vertical",
  className = "",
  variant = "aperture",
}: LogoProps) {
  const tc = textColor ?? (dark ? "#ffffff" : LOGO_FILL);

  if (!withText) return <LogoIcon size={size} className={className} fill={dark ? "#ffffff" : LOGO_FILL} variant={variant} />;

  // Single-weight Outfit wordmark — capital A, lowercase rest, wide tracking.
  // Outfit is already preconnected in index.html (Google Fonts).
  const wordmark = (
    <span
      className="logo-wordmark"
      style={{
        fontSize: layout === "vertical" ? Math.round(size * 0.62) : Math.round(size * 0.72),
        fontWeight: 300,
        letterSpacing: "0.02em",
        color: tc,
        fontFamily: "'Outfit', -apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      Ardesign
    </span>
  );

  if (layout === "vertical") {
    return (
      <span
        className={`logo-brand logo-brand--vertical ${className}`}
        style={{
          display: "inline-flex",
          flexDirection: "column",
          alignItems: "center",
          gap: Math.round(size * 0.16),
          lineHeight: 1,
        }}
      >
        <LogoIcon size={size} fill={dark ? "#ffffff" : LOGO_FILL} variant={variant} />
        {wordmark}
      </span>
    );
  }

  return (
    <span
      className={`logo-brand ${className}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: Math.round(size * 0.32),
        lineHeight: 1,
      }}
    >
      <LogoIcon size={size} fill={dark ? "#ffffff" : LOGO_FILL} variant={variant} />
      {wordmark}
    </span>
  );
}
