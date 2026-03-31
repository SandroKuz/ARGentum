/**
 * ARdesign logo — camera aperture / shutter blade vortex.
 * Matches the brand identity: 8 curved blades forming a spinning aperture.
 *
 * Props:
 *   size     — icon size in px (default 32)
 *   color    — blade fill (default "currentColor")
 *   withText — render "ARdesign" wordmark next to icon (default false)
 *   textColor— wordmark color (default "currentColor")
 *   className— extra classes on wrapper
 */
interface LogoProps {
  size?: number;
  color?: string;
  withText?: boolean;
  textColor?: string;
  className?: string;
}

export function LogoIcon({
  size = 32,
  color = "currentColor",
  className = "",
}: Pick<LogoProps, "size" | "color" | "className">) {
  // 8 curved aperture blades, each rotated 45° — vortex / shutter style
  // Each blade: thin curved triangle sweeping clockwise
  const blades = Array.from({ length: 8 }, (_, i) => i * 45);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ARdesign logo"
    >
      <g transform="translate(50,50)">
        {blades.map(angle => (
          <g key={angle} transform={`rotate(${angle})`}>
            {/* Curved blade: starts near center, sweeps out and curves */}
            <path
              d="M3,-6 C6,-18 16,-34 10,-42 C4,-50 -14,-38 -18,-24 C-22,-10 -10,-4 3,-6 Z"
              fill={color}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function Logo({
  size = 32,
  color = "currentColor",
  withText = true,
  textColor,
  className = "",
}: LogoProps) {
  const tc = textColor ?? color;

  if (!withText) {
    return <LogoIcon size={size} color={color} className={className} />;
  }

  return (
    <span
      className={`logo-brand ${className}`}
      style={{ display: "inline-flex", alignItems: "center", gap: size * 0.28, lineHeight: 1 }}
    >
      <LogoIcon size={size} color={color} />
      <span
        className="logo-wordmark"
        style={{
          fontSize: size * 0.72,
          fontWeight: 300,
          letterSpacing: "-0.02em",
          color: tc,
          fontFamily: "-apple-system, 'SF Pro Display', 'Helvetica Neue', sans-serif",
        }}
      >
        AR<span style={{ fontWeight: 600 }}>design</span>
      </span>
    </span>
  );
}
