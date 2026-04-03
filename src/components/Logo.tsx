/**
 * ARdesign Logo — faithful recreation of the brand mark.
 *
 * The icon is a camera-aperture / shutter-blade vortex with eight blades
 * arranged in a pinwheel. Each blade carries a radial gradient that gives
 * the 3-D, extruded-plastic feel visible in the actual brand asset:
 *   • leading (bright) edge ≈ #9a9a9a
 *   • body                  ≈ #3a3a3a
 *   • trailing (dark) edge  ≈ #111
 *
 * The wordmark uses the exact split: "AR" thin (300) · "design" semibold (600).
 */

interface LogoProps {
  size?: number;
  color?: string;       // blade tint override (default: dark gradient)
  withText?: boolean;
  textColor?: string;
  className?: string;
  dark?: boolean;       // true → white wordmark (e.g. on dark bg)
}

export function LogoIcon({
  size = 40,
  className = "",
}: Pick<LogoProps, "size" | "className">) {
  // Eight blades.  Each blade path is drawn in local coords (centered at 0,0)
  // as a curved swept-wedge, then rotated i×45°.
  //
  // Blade shape: fat teardrop sweeping from near-centre to outer rim,
  // curving clockwise so the vortex spins counter-clockwise when read naturally.
  const bladeCount = 8;
  const blades = Array.from({ length: bladeCount }, (_, i) => i * 45);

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
      <defs>
        {/* Gradient per blade — bright leading edge, dark body, very dark trailing */}
        {blades.map(angle => (
          <linearGradient
            key={`g${angle}`}
            id={`bg${angle}`}
            x1="0%" y1="0%" x2="100%" y2="100%"
            gradientTransform={`rotate(${angle + 30}, 0.5, 0.5)`}
          >
            <stop offset="0%"   stopColor="#b0b0b0" />
            <stop offset="30%"  stopColor="#505050" />
            <stop offset="70%"  stopColor="#1e1e1e" />
            <stop offset="100%" stopColor="#0a0a0a" />
          </linearGradient>
        ))}

        {/* Subtle drop shadow for 3-D depth */}
        <filter id="blade-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="1" dy="1.5" stdDeviation="1.2" floodColor="#000" floodOpacity="0.55" />
        </filter>
      </defs>

      {/* ── Blades ── */}
      <g transform="translate(50,50)" filter="url(#blade-shadow)">
        {blades.map(angle => (
          <g key={angle} transform={`rotate(${angle})`}>
            {/*
              Blade path (all units relative to the 50×50 half-viewport):
              Starts near centre, sweeps wide and arcs back in.
              The curve is slightly asymmetric to hint at perspective.
            */}
            <path
              d="M4,-5
                 C8,-16 18,-32 12,-43
                 C6,-52 -13,-40 -17,-26
                 C-21,-12 -9,-3 4,-5 Z"
              fill={`url(#bg${angle})`}
            />
          </g>
        ))}

        {/* Central highlight dot — the "lens" of the aperture */}
        <circle r="5" fill="#2a2a2a" />
        <circle r="2.5" fill="#686868" />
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
  const tc = textColor ?? (dark ? "#ffffff" : "#1d1d1f");

  if (!withText) return <LogoIcon size={size} className={className} />;

  return (
    <span
      className={`logo-brand ${className}`}
      style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.3), lineHeight: 1 }}
    >
      <LogoIcon size={size} />
      <span
        className="logo-wordmark"
        style={{
          fontSize: Math.round(size * 0.68),
          letterSpacing: "-0.025em",
          color: tc,
          fontFamily: "-apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        <span style={{ fontWeight: 300 }}>AR</span>
        <span style={{ fontWeight: 600 }}>design</span>
      </span>
    </span>
  );
}
