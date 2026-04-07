/**
 * ARdesign.by Logo — faithful recreation of the brand mark.
 *
 * Eight-blade aperture vortex. Blade colours match the actual asset:
 *   • leading (bright) edge ≈ #9a9a9a  (mid-grey highlight)
 *   • body                  ≈ #3a3a3a  (dark charcoal)
 *   • trailing (dark) edge  ≈ #111111  (near-black)
 *
 * Wordmark split: "AR" thin (300) · "design" semibold (600) — lowercase.
 * Default layout: VERTICAL (icon centred above wordmark) — matches brand asset.
 * Use layout="horizontal" for navbars / compact contexts.
 */

interface LogoProps {
  size?: number;
  withText?: boolean;
  textColor?: string;
  className?: string;
  dark?: boolean;                          // true → white wordmark on dark bg
  layout?: "vertical" | "horizontal";     // default: "vertical"
}

export function LogoIcon({
  size = 40,
  className = "",
}: Pick<LogoProps, "size" | "className">) {
  const blades = Array.from({ length: 8 }, (_, i) => i * 45);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ARdesign.by"
      role="img"
    >
      <defs>
        {blades.map(angle => (
          <linearGradient
            key={`g${angle}`}
            id={`bg${angle}`}
            x1="0%" y1="0%" x2="100%" y2="100%"
            gradientTransform={`rotate(${angle + 30}, 0.5, 0.5)`}
          >
            <stop offset="0%"   stopColor="#9a9a9a" />
            <stop offset="25%"  stopColor="#4a4a4a" />
            <stop offset="65%"  stopColor="#222222" />
            <stop offset="100%" stopColor="#111111" />
          </linearGradient>
        ))}
        <filter id="blade-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="1" dy="1.5" stdDeviation="1.2" floodColor="#000" floodOpacity="0.55" />
        </filter>
      </defs>

      <g transform="translate(50,50)" filter="url(#blade-shadow)">
        {blades.map(angle => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path
              d="M4,-5
                 C8,-16 18,-32 12,-43
                 C6,-52 -13,-40 -17,-26
                 C-21,-12 -9,-3 4,-5 Z"
              fill={`url(#bg${angle})`}
            />
          </g>
        ))}
        <circle r="5.5" fill="#1a1a1a" />
        <circle r="2.5" fill="#585858" />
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
  const tc = textColor ?? (dark ? "#ffffff" : "#1d1d1f");

  if (!withText) return <LogoIcon size={size} className={className} />;

  const wordmark = (
    <span
      className="logo-wordmark"
      style={{
        fontSize: layout === "vertical" ? Math.round(size * 0.52) : Math.round(size * 0.65),
        letterSpacing: "-0.02em",
        color: tc,
        fontFamily: "-apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      <span style={{ fontWeight: 300 }}>AR</span>
      <span style={{ fontWeight: 600 }}>design</span>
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
          gap: Math.round(size * 0.18),
          lineHeight: 1,
        }}
      >
        <LogoIcon size={size} />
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
        gap: Math.round(size * 0.28),
        lineHeight: 1,
      }}
    >
      <LogoIcon size={size} />
      {wordmark}
    </span>
  );
}
