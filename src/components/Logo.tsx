/**
 * ARdesign Logo — flat charcoal aperture mark.
 *
 * Eight curved triangular blades spiralling around a small void, all in a
 * single flat `#3a3a3a` (matches the user-supplied reference mark).
 * No gradients, no shadow — clean editorial look that prints well on packaging
 * and stays sharp at favicon size.
 *
 * Wordmark: single weight "Ardesign" set in Outfit Light, wide tracking.
 * Layout: vertical (icon centred above wordmark) by default; horizontal for
 * navbars / compact contexts.
 */

interface LogoProps {
  size?: number;
  withText?: boolean;
  textColor?: string;
  className?: string;
  dark?: boolean;                          // true → white wordmark on dark bg
  layout?: "vertical" | "horizontal";     // default: "vertical"
}

export const LOGO_FILL = "#3a3a3a";

export function LogoIcon({
  size = 40,
  className = "",
  fill = LOGO_FILL,
}: Pick<LogoProps, "size" | "className"> & { fill?: string }) {
  const blades = Array.from({ length: 8 }, (_, i) => i * 45);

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
      <g transform="translate(50,50)">
        {blades.map(angle => (
          <g key={angle} transform={`rotate(${angle})`}>
            {/* Curved triangular blade — sharper outer tip, gentle inner hook,
                small gap between siblings creates the spiral negative space. */}
            <path
              d="M3,-7
                 C9,-19 22,-32 14,-44
                 C5,-50 -14,-38 -18,-25
                 C-21,-14 -10,-4 3,-7 Z"
              fill={fill}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function Logo({
  size = 40,
  withText = true,
  textColor,
  dark = false,
  layout = "vertical",
  className = "",
}: LogoProps) {
  const tc = textColor ?? (dark ? "#ffffff" : LOGO_FILL);

  if (!withText) return <LogoIcon size={size} className={className} fill={dark ? "#ffffff" : LOGO_FILL} />;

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
        <LogoIcon size={size} fill={dark ? "#ffffff" : LOGO_FILL} />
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
      <LogoIcon size={size} fill={dark ? "#ffffff" : LOGO_FILL} />
      {wordmark}
    </span>
  );
}
