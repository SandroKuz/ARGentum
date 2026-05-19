import { useState } from "react";
import { Link } from "react-router-dom";
import { Logo, type LogoVariant } from "../components/Logo";

/**
 * Logo preview page — only listed in dev. Lets the owner side-by-side
 * compare the three variants at large size on light + dark backgrounds.
 *
 * Visit: https://ardesign.by/dev/logo  (also /dev/logo-preview)
 *
 * After the variant is chosen: edit the default in `Logo.tsx` (line ~123)
 * and remove this page if no longer needed.
 */
export function LogoPreviewPage() {
  const [picked, setPicked] = useState<LogoVariant>("spark");
  const variants: { id: LogoVariant; title: string; subtitle: string; vibe: string; recommended?: boolean }[] = [
    { id: "portal",   title: "Portal",   subtitle: "Doorway + placed object", vibe: "★ DEFAULT ★ Designer-panel pick · ownable · 16px-safe · product-verb", recommended: true },
    { id: "spark",    title: "Spark",    subtitle: "Aperture + coral accent", vibe: "Brand DNA + B2C warmth (superseded by portal)" },
    { id: "scan",     title: "Scan",     subtitle: "Lens + point-cloud ring", vibe: "Vectorised key-visual · LiDAR/photo→3D DNA · scalable" },
    { id: "monogram", title: "Monogram", subtitle: "A+R negative space",      vibe: "Most distinctive · best favicon / app-icon" },
    { id: "aperture", title: "Aperture", subtitle: "8-blade diaphragm",       vibe: "Editorial · current · safe" },
    { id: "frame",    title: "Frame",    subtitle: "AR-bracket portal",      vibe: "Literal AR / measure / fit" },
    { id: "cube",     title: "Cube",     subtitle: "Isometric 3 faces",      vibe: "Universal · instant 3D reading" },
  ];

  return (
    <div style={{ minHeight: "100dvh", background: "#f5f5f7", padding: "32px 16px" }}>
      <header style={{ maxWidth: 1100, margin: "0 auto 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Link to="/" style={{ color: "#0071e3", textDecoration: "none", fontSize: 14 }}>← Назад на главную</Link>
        <h1 style={{ fontSize: 22, fontWeight: 600, color: "#1d1d1f", margin: 0 }}>Логотип — выбор варианта</h1>
        <div style={{ width: 100 }} />
      </header>

      <main style={{ maxWidth: 1100, margin: "0 auto" }}>
        {/* Currently picked — large preview */}
        <section style={{ background: "#fff", borderRadius: 18, padding: 32, marginBottom: 24, textAlign: "center" }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: "#8e8e93", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 16px" }}>
            Выбран: <strong style={{ color: "#0071e3" }}>{picked}</strong>
          </p>
          <Logo size={140} variant={picked} layout="vertical" />
        </section>

        {/* Side-by-side comparison */}
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, marginBottom: 24 }}>
          {variants.map(v => (
            <button
              key={v.id}
              type="button"
              onClick={() => setPicked(v.id)}
              style={{
                background: "#fff",
                border: picked === v.id ? "2px solid #0071e3" : v.recommended ? "2px solid #ff6f61" : "2px solid transparent",
                borderRadius: 16,
                padding: 24,
                cursor: "pointer",
                textAlign: "left",
                transition: "all .15s",
                position: "relative",
              }}
            >
              {v.recommended && (
                <span style={{
                  position: "absolute", top: 12, right: 12,
                  fontSize: 10, fontWeight: 700, color: "#fff",
                  background: "#ff6f61", padding: "3px 8px", borderRadius: 6,
                  textTransform: "uppercase", letterSpacing: "0.06em",
                }}>Рекомендую</span>
              )}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "20px 0 24px" }}>
                <Logo size={90} variant={v.id} layout="vertical" />
              </div>
              <p style={{ fontSize: 16, fontWeight: 600, color: "#1d1d1f", margin: "0 0 4px" }}>{v.title}</p>
              <p style={{ fontSize: 13, color: "#6e6e73", margin: "0 0 8px" }}>{v.subtitle}</p>
              <p style={{ fontSize: 12, color: "#8e8e93", margin: 0 }}>{v.vibe}</p>
            </button>
          ))}
        </section>

        {/* On dark background */}
        <section style={{ background: "#0a0a12", borderRadius: 18, padding: 40, marginBottom: 24, textAlign: "center" }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: "#8e9ab0", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 24px" }}>
            На тёмном фоне
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 60, flexWrap: "wrap" }}>
            {variants.map(v => (
              <div key={v.id} style={{ textAlign: "center" }}>
                <Logo size={80} variant={v.id} layout="vertical" dark />
                <p style={{ fontSize: 11, color: "#8e9ab0", marginTop: 12 }}>{v.title}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Horizontal layout */}
        <section style={{ background: "#fff", borderRadius: 18, padding: 32 }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: "#8e8e93", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 24px" }}>
            Горизонтальный формат (для шапок)
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            {variants.map(v => (
              <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 24, padding: "12px 0", borderBottom: "1px solid #f0f0f3" }}>
                <Logo size={36} variant={v.id} layout="horizontal" />
                <span style={{ marginLeft: "auto", fontSize: 12, color: "#8e8e93" }}>{v.title}</span>
              </div>
            ))}
          </div>
        </section>

        <p style={{ marginTop: 32, fontSize: 13, color: "#6e6e73", textAlign: "center" }}>
          Когда выберешь — скажи мне «возьми <em>cube</em>» (или другой) — переключу default везде в проекте.
        </p>
      </main>
    </div>
  );
}
