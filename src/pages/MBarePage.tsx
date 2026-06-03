/**
 * Bare model-viewer route — final isolation test.
 *
 * Same model URL as ModelPage, same canActivateAR/loaded diagnostic line,
 * but NONE of ModelPage's surrounding React tree: no useArSession, no
 * useModelTint, no useModelDoubleSide, no PhotoHero overlay, no ModelHeader,
 * no ModelSheet, no SEO injection effects, no MetaTags. Just the element.
 *
 * If AR works here → the cause is somewhere in ModelPage's environment.
 * If AR fails too → the cause is at the page/app shell level.
 */
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import type { ModelViewerElement } from "@google/model-viewer";
import "@google/model-viewer";

const BUILD = "bare-1";

export function MBarePage() {
  const { id } = useParams<{ id: string }>();
  const ref = useRef<ModelViewerElement | null>(null);
  const [status, setStatus] = useState("init");

  // The same product mapping ModelPage uses — but inlined to avoid API
  // dependency. Defaults to russian_entrance_door for any id we don't know.
  const src = `/models/russian_entrance_door.glb?rev=13&bare=${BUILD}`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const ex = el as unknown as { loaded?: boolean; arModes?: string };
      setStatus(`loaded=${ex.loaded} can=${el.canActivateAR} modes=${ex.arModes ?? "?"}`);
    };
    const tick = window.setInterval(read, 300);
    el.addEventListener("load", read);
    el.addEventListener("ar-status", read);
    return () => { window.clearInterval(tick); el.removeEventListener("load", read); el.removeEventListener("ar-status", read); };
  }, []);

  const launch = () => {
    const el = ref.current;
    if (!el) { setStatus("ref=null"); return; }
    try {
      Promise.resolve(el.activateAR()).catch((e) => setStatus(`reject: ${e instanceof Error ? e.message : String(e)}`));
    } catch (e) {
      setStatus(`throw: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", background: "#06070d", color: "#f5f7fc", padding: 16, fontFamily: "Inter, sans-serif" }}>
      <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>id={id} · build={BUILD}</p>
      <p style={{ margin: "4px 0 12px", fontSize: 11, fontFamily: "monospace", color: "#34d399" }}>{status}</p>
      <model-viewer
        ref={ref}
        src={src}
        ar
        ar-modes="scene-viewer quick-look"
        camera-controls
        touch-action="pan-y"
        environment-image="neutral"
        exposure="1.1"
        shadow-intensity="1"
        style={{ width: "100%", height: "60vh", minHeight: 360, background: "#1a1d2b", borderRadius: 12 }}
      />
      <button
        onClick={launch}
        style={{ marginTop: 16, height: 56, borderRadius: 100, border: "none", background: "linear-gradient(135deg,#fb923c,#f97316)", color: "#0a0f08", fontSize: 16, fontWeight: 700, cursor: "pointer" }}
      >
        Примерить в AR (bare)
      </button>
      <p style={{ marginTop: 12, fontSize: 11, opacity: 0.5 }}>
        Если эта кнопка ставит дверь в комнату — окружение ModelPage блокирует AR.
        Если опять диалог — проблема системная, не в ModelPage.
      </p>
    </div>
  );
}
