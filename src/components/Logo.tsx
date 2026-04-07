/**
 * ARGentum Logo — silver aperture vortex + wordmark.
 *
 * The icon is a camera-aperture / shutter-blade vortex with eight blades.
 * Silver gradient reflects the brand name: Argentum (лат. серебро).
 *   • leading (bright) edge ≈ #b8b8c0  (silver)
 *   • body                  ≈ #505060  (dark silver)
 *   • trailing (dark) edge  ≈ #0a0a12  (midnight)
 *
 * Wordmark split: "AR" ultralight (200) · "Gentum" bold (700).
 */

interface LogoProps {
  size?: number;
  withText?: boolean;
  textColor?: string;
  className?: string;
  dark?: boolean;       // true → white wordmark (e.g. on dark bg)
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
      aria-label="ARGentum"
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
            <stop offset="0%"   stopColor="#b8b8c0" />
            <stop offset="30%"  stopColor="#505060" />
            <stop offset="70%"  stopColor="#1e1e28" />
            <stop offset="100%" stopColor="#0a0a12" />
          </linearGradient>
        ))}
        <filter id="blade-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="1" dy="1.5" stdDeviation="1.2" floodColor="#0a0a12" floodOpacity="0.6" />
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
        <circle r="5" fill="#1e1e2e" />
        <circle r="2.5" fill="#8e9ab0" />
      </g>
    </svg>
  );
}

export function Logo({
  size = 40,
  withText = true,
  textColor,
  dark = false,
  className = "",
}: LogoProps) {
  const tc = textColor ?? (dark ? "#f0f0f8" : "#1a1a2e");

  if (!withText) return <LogoIcon size={size} className={className} />;

  return (
    <span
      className={`logo-brand ${className}`}
      style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.28), lineHeight: 1 }}
    >
      <LogoIcon size={size} />
      <span
        className="logo-wordmark"
        style={{
          fontSize: Math.round(size * 0.65),
          letterSpacing: "-0.035em",
          color: tc,
          fontFamily: "-apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        <span style={{ fontWeight: 200 }}>AR</span>
        <span style={{ fontWeight: 700 }}>Gentum</span>
      </span>
    </span>
  );
}
