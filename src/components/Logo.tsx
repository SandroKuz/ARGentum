/**
 * ARdesign Logo — five flat-design variants for selection.
 *
 *   variant="aperture"  (current default) — flat 8-blade aperture, charcoal.
 *                       Photography / vision metaphor → "we let you SEE it".
 *   variant="frame"     minimal portal frame with corner brackets + dimension dots.
 *                       AR-bracket metaphor → "примерь в твоём пространстве".
 *   variant="cube"      isometric 3-face cube with 3 tonal stops.
 *                       Most universal, immediate 3D meaning.
 *   variant="spark"     aperture + ONE Living-Coral blade (crown).
 *                       Brand DNA + B2C warmth — superseded by portal.
 *   variant="portal"    ★ DEFAULT — THE BRAND MARK ★ doorway/threshold
 *                       + a Living-Coral object placed inside. Designer-
 *                       panel pick: ownable, 16px-safe, product-verb.
 *   variant="monogram"  abstract A+R letterform monogram with negative-space.
 *                       Most distinctive, best as favicon / app-icon.
 *   variant="scan"      vectorised distillation of the photoreal "scan
 *                       aperture" key visual: a clean lens silhouette
 *                       (survives 16px) + a point-cloud ring (LiDAR/
 *                       photo→3D DNA) + ONE coral focal dot. Keeps the
 *                       cinematic concept but is reproducible & scalable
 *                       — unlike the raster render it derives from.
 *
 * All variants: flat fills, no gradients (spark+scan use 2 fills), no shadows.
 * Print-safe at any size, works on favicon AND billboard.
 */

export type LogoVariant = "aperture" | "frame" | "cube" | "spark" | "monogram" | "scan" | "portal";

interface LogoProps {
  size?: number;
  withText?: boolean;
  textColor?: string;
  className?: string;
  dark?: boolean;
  layout?: "vertical" | "horizontal";
  variant?: LogoVariant;
}

export const LOGO_FILL = "#2b2b2b";
// Living Coral (Pantone 16-1546) — proven mass-appeal hue: warmth, optimism,
// human connection, "по-человечески". Reads friendlier & less "alert-red"
// than the prior #ff6b5b, and its warm temperature harmonises with the
// deep neutral #2b2b2b (stronger figure-ground than the old washed #3a3a3a
// → reads premium + confident, while staying softer than harsh pure black).
export const LOGO_ACCENT = "#ff6f61";   // single accent for "spark" + heading hover

export function LogoIcon({
  size = 40,
  className = "",
  fill = LOGO_FILL,
  variant = "portal",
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
      {variant === "spark"    && <SparkMark    fill={fill} accent={LOGO_ACCENT} />}
      {variant === "monogram" && <MonogramMark fill={fill} />}
      {variant === "scan"     && <ScanMark     fill={fill} accent={LOGO_ACCENT} />}
      {variant === "portal"   && <PortalMark   fill={fill} accent={LOGO_ACCENT} />}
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

/** Variant 2: AR portal frame — corner brackets + interior dimension line. */
function FrameMark({ fill }: { fill: string }) {
  return (
    <g fill="none" stroke={fill} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 32 V18 H32" />
      <path d="M68 18 H82 V32" />
      <path d="M82 68 V82 H68" />
      <path d="M32 82 H18 V68" />
      <line x1="35" y1="50" x2="65" y2="50" strokeWidth="4" />
      <circle cx="35" cy="50" r="4" fill={fill} stroke="none" />
      <circle cx="65" cy="50" r="4" fill={fill} stroke="none" />
    </g>
  );
}

/** Variant 3: isometric cube — 3 visible faces, 3 tonal stops. */
function CubeMark({ fill }: { fill: string }) {
  return (
    <g transform="translate(50,50)">
      <path d="M0,-30 L26,-15 L0,0 L-26,-15 Z" fill={fill} />
      <path d="M-26,-15 L0,0 L0,30 L-26,15 Z" fill="#1f1f1f" />
      <path d="M26,-15 L0,0 L0,30 L26,15 Z"   fill="#5a5a5a" />
    </g>
  );
}

/** Variant 4 — ★ THE BRAND MARK (default) ★ aperture with ONE coral blade.
 *  Recognisable camera/vision metaphor (AR = "we let you SEE it") + B2C
 *  warmth from a single Living-Coral accent. Perception psychology:
 *  the accent sits at the TOP blade — the crown/12-o'clock position
 *  carries the most visual authority, is the first fixation point in a
 *  centred mark, and reads as a positive "spark/highlight" (not a missing
 *  piece, which a bottom/side accent risks). Stable across favicon,
 *  app-icon and every lockup. Flat 2-fill, print- & dark-safe. */
function SparkMark({ fill, accent }: { fill: string; accent: string }) {
  const blades = Array.from({ length: 8 }, (_, i) => i * 45);
  const accentIndex = 0; // rotate(0) → top blade (12 o'clock): crown / first-fixation / "spark".
  return (
    <g transform="translate(50,50)">
      {blades.map((angle, i) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path
            d="M3,-7 C9,-19 22,-32 14,-44 C5,-50 -14,-38 -18,-25 C-21,-14 -10,-4 3,-7 Z"
            fill={i === accentIndex ? accent : fill}
          />
        </g>
      ))}
    </g>
  );
}

/** Variant 5: A+R monogram with negative-space.
 *  An "A" silhouette (slanted triangle + crossbar) overlapping with an "R"
 *  curve on the right. Reads as "AR" but only after a beat — that beat is
 *  what makes it memorable (Nike-swoosh principle: distinctive ≠ obvious). */
function MonogramMark({ fill }: { fill: string }) {
  return (
    <g fill={fill} transform="translate(50,50)">
      {/* A — left slanted form with negative-space crossbar */}
      <path d="M-30,28 L-10,-32 L10,-32 L-2,28 L-12,28 L-9,18 L-21,18 L-24,28 Z M-18,8 L-13,8 L-15.5,-2 Z" fillRule="evenodd" />
      {/* R — right vertical with bowl + leg */}
      <path d="M10,-32 L24,-32 C32,-32 36,-26 36,-19 C36,-13 33,-8 28,-6 L37,28 L26,28 L19,-2 L18,-2 L18,28 L10,28 Z M18,-23 L18,-10 L22,-10 C25,-10 27,-13 27,-16 C27,-20 25,-23 22,-23 Z" fillRule="evenodd" />
    </g>
  );
}

/** Variant 6: vectorised "scan aperture".
 *  Distillation of the photoreal key-visual the founder shared. Three
 *  layers, each with a job at a different zoom level:
 *   • Lens silhouette (stroke) — the recognisable mark; an eye/aperture
 *     that survives favicon 16px where dot textures die.
 *   • Point-cloud ring (30 dots) — the LiDAR / photo→3D brand DNA from
 *     the render; reads as scan texture large, degrades to a soft halo
 *     small (harmless, not noise).
 *   • One coral focal dot at centre — brand accent + eye-magnet + the
 *     "focus → примерь" semantic; visible at every size. */
function ScanMark({ fill, accent }: { fill: string; accent: string }) {
  const N = 30;
  const dots = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const x = +(44 * Math.cos(a)).toFixed(2);
    const y = +(29 * Math.sin(a)).toFixed(2);
    const r = +(1.15 + 0.55 * Math.abs(Math.sin(2 * a))).toFixed(2);
    return { x, y, r };
  });
  return (
    <g transform="translate(50,50)">
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={fill} />
      ))}
      <path
        d="M-33,0 C-20,-20 20,-20 33,0 C20,20 -20,20 -33,0 Z"
        fill="none"
        stroke={fill}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <circle cx="0" cy="0" r="5" fill={accent} />
    </g>
  );
}

/** Variant 7 — ★ DEFAULT — THE BRAND MARK ★ "Portal" v3 (Gradient Portal).
 *  Diagonal gradient frame (coral top-left → dark) + arch portal cutout (evenodd).
 *  Gradient beam traces AR-object trajectory. Coral sphere = placed object.
 *  3 elements, 4 encoded ideas: frame/portal · gradient energy · beam/motion · placed object.
 *  Self-contained gradients (ignores fill/accent props — gradient is canonical).
 *  Works on any background. Premium dimensional version: public/logo-hero.svg. */
function PortalMark({ fill: _fill, accent: _accent }: { fill: string; accent: string }) {
  return (
    <>
      <defs>
        <linearGradient id="pm-fg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%"   stopColor="#ff6f61"/>
          <stop offset="28%"  stopColor="#3d1f1a"/>
          <stop offset="100%" stopColor="#1a1a22"/>
        </linearGradient>
        <linearGradient id="pm-bg" gradientUnits="userSpaceOnUse" x1="30" y1="79" x2="56" y2="44">
          <stop offset="0%"   stopColor="#ff6f61" stopOpacity="0"/>
          <stop offset="100%" stopColor="#ff6f61" stopOpacity="0.48"/>
        </linearGradient>
        <radialGradient id="pm-sg" cx="36%" cy="30%" r="68%">
          <stop offset="0%"   stopColor="#ff9a84"/>
          <stop offset="100%" stopColor="#e8432f"/>
        </radialGradient>
        <filter id="pm-gf" x="-90%" y="-90%" width="280%" height="280%">
          <feGaussianBlur stdDeviation="5.5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <clipPath id="pm-pc">
          <path d="M28,84 L28,46 A22,22 0 0 1 72,46 L72,84 Z"/>
        </clipPath>
      </defs>
      {/* Gradient frame with arch portal cutout */}
      <path fill="url(#pm-fg)" fillRule="evenodd"
            d="M18,0 H82 Q100,0 100,18 V82 Q100,100 82,100 H18 Q0,100 0,82 V18 Q0,0 18,0 Z
               M28,84 L28,46 A22,22 0 0 1 72,46 L72,84 Z"/>
      {/* Beam: AR-object trajectory through portal */}
      <line x1="30" y1="79" x2="56" y2="44"
            stroke="url(#pm-bg)" strokeWidth="3" strokeLinecap="round"
            clipPath="url(#pm-pc)"/>
      {/* Coral AR sphere with glow */}
      <g filter="url(#pm-gf)">
        <circle cx="60" cy="40" r="10" fill="url(#pm-sg)"/>
      </g>
    </>
  );
}

export function Logo({
  size = 40,
  withText = true,
  textColor,
  dark = false,
  layout = "vertical",
  className = "",
  variant = "portal",
}: LogoProps) {
  const tc = textColor ?? (dark ? "#ffffff" : LOGO_FILL);

  if (!withText) return <LogoIcon size={size} className={className} fill={dark ? "#ffffff" : LOGO_FILL} variant={variant} />;

  // Modern two-weight Outfit wordmark — brand-correct "ARdesign": bold "AR"
  // (the product verb) + lighter "design", tight negative tracking for a
  // technical, contemporary lockup. Outfit is preconnected in index.html.
  const wordmark = (
    <span
      className="logo-wordmark"
      style={{
        fontSize: layout === "vertical" ? Math.round(size * 0.62) : Math.round(size * 0.72),
        letterSpacing: "-0.02em",
        color: tc,
        lineHeight: 1,
        fontFamily: "'Outfit', -apple-system, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      <span style={{ fontWeight: 700 }}>AR</span><span style={{ fontWeight: 400, opacity: 0.9 }}>design</span>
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
