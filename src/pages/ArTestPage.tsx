/**
 * AR diagnostic page — isolates the "white screen" cause into ONE of:
 *   (a) device has no working ARCore,
 *   (b) our GLB isn't reachable from Scene Viewer's separate-process fetch,
 *   (c) the `ar_only` launch mode itself,
 *   (d) intent:// isn't routed to Scene Viewer at all.
 *
 * Тестирует НАШУ модель с НАШЕГО сервера (relative → absolute, тот же URL что
 * в проде) РЯДОМ с эталонной моделью Google. Сравнение даёт точный диагноз —
 * см. таблицу внизу страницы.
 *
 * NOT linked from the main UI — only via direct URL /ar-test.
 */

import { useEffect, useRef, useState } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import "@google/model-viewer";

// Bump on every change so we can confirm the deployed build from the phone.
const BUILD_TAG = "ar-mv-23";

// One timestamp per page load — appended to the door URL so the native viewer
// bypasses nginx's 30-day immutable cache and always pulls the current file.
const BOOT = Date.now();

type Form = "intent" | "https";
type Mode = "ar_only" | "ar_preferred";

// A real <model-viewer> with its NATIVE AR button — byte-for-byte the
// modelviewer.dev setup. If our door's native button works here but our
// ModelPage doesn't, the bug is in our ModelPage integration, not the model.
// Shows what model-viewer itself reports for canActivateAR.
function NativeMV({ src, label }: { src: string; label: string }) {
  const ref = useRef<ModelViewerElement | null>(null);
  const [status, setStatus] = useState("загрузка…");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const can = el.canActivateAR;
      setStatus(`loaded=${!!el.loaded} · canActivateAR=${can === undefined ? "?" : can}`);
    };
    const onLoad = () => setTimeout(read, 150);
    const onErr = () => setStatus("ошибка загрузки модели");
    const onAr = (e: Event) => {
      const s = (e as CustomEvent<{ status?: string }>).detail?.status;
      setStatus(`ar-status: ${s}`);
    };
    el.addEventListener("load", onLoad);
    el.addEventListener("error", onErr);
    el.addEventListener("ar-status", onAr);
    setTimeout(read, 600);
    return () => { el.removeEventListener("load", onLoad); el.removeEventListener("error", onErr); el.removeEventListener("ar-status", onAr); };
  }, []);
  return (
    <section style={{ background: "#11141f", border: "1px solid rgba(255,255,255,.1)", borderRadius: 18, padding: 14, marginBottom: 14 }}>
      <p style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{label}</p>
      <model-viewer
        ref={ref}
        src={src}
        ar
        ar-modes="webxr scene-viewer quick-look"
        camera-controls
        touch-action="pan-y"
        environment-image="neutral"
        exposure="1.1"
        shadow-intensity="1"
        style={{ width: "100%", height: 260, background: "#1a1d2b", borderRadius: 12 }}
      />
      <p style={{ fontSize: 12, color: "#34d399", marginTop: 8, fontFamily: "monospace" }}>{status}</p>
      <p style={{ fontSize: 11, color: "rgba(245,247,252,.45)", marginTop: 4 }}>
        Жми синюю кнопку AR в правом нижнем углу самой модели (это родная кнопка Google).
      </p>
    </section>
  );
}

// Our production model as an ABSOLUTE same-origin URL. Two forms so the user
// can A/B whether the ?v= query string is what breaks Scene Viewer's loader
// (a documented Scene Viewer footgun) vs the model itself.
function ourModelClean() {
  return new URL("/models/russian_entrance_door.glb", location.origin).href;
}
function ourModelVersioned() {
  return ourModelClean() + "?v=9";
}

function launchTest(file: string, title: string, form: Form, mode: Mode) {
  const params = new URLSearchParams({ file, mode, link: location.href, title });
  const url = form === "https"
    ? `https://arvr.google.com/scene-viewer/1.2?${params.toString()}`
    // package= matches model-viewer / Google's own intent. WITHOUT it, a
    // device that can't serve the intent makes Chrome open arvr.google.com
    // itself → 404 страница Google (the exact strand we saw). WITH it, the
    // fallback returns to our page.
    : `intent://arvr.google.com/scene-viewer/1.2?${params.toString()}` +
      `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;` +
      `action=android.intent.action.VIEW;` +
      `S.browser_fallback_url=${encodeURIComponent(location.href)};end;`;
  const a = document.createElement("a");
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const REFERENCE_MODELS = [
  { name: "Astronaut (Google)", url: "https://modelviewer.dev/shared-assets/models/Astronaut.glb" },
  { name: "Damaged Helmet (Khronos)", url: "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb" },
];

// Probe the server from the phone's BROWSER — same fetch path that Scene Viewer
// would use (separate process, same TLS, same nginx vhost). The goal is to
// catch nginx serving HTML (SPA fallback) instead of the GLB, which model-viewer
// recovers from but Scene Viewer can't → white screen.
type Probe = { status: "idle" | "loading" | "done" | "error"; httpStatus?: number; ctype?: string; len?: string; magic?: string; first?: string; err?: string };
function useFileProbe(url: string): [Probe, () => void] {
  const [s, setS] = useState<Probe>({ status: "idle" });
  const run = async () => {
    setS({ status: "loading" });
    try {
      // Range request: 0-15 bytes is enough to see the GLB magic ("glTF" + version)
      // OR the start of the HTML SPA fallback ("<!doctype" / "<html").
      const r = await fetch(url, { headers: { Range: "bytes=0-15" }, cache: "no-store" });
      const ctype = r.headers.get("content-type") || "";
      const len = r.headers.get("content-length") || r.headers.get("content-range") || "";
      const buf = new Uint8Array(await r.arrayBuffer());
      const magic = String.fromCharCode(...buf.slice(0, 4));
      const first = [...buf.slice(0, 12)].map(b => b.toString(16).padStart(2, "0")).join(" ");
      setS({ status: "done", httpStatus: r.status, ctype, len, magic, first });
    } catch (e) {
      setS({ status: "error", err: e instanceof Error ? e.message : String(e) });
    }
  };
  return [s, run];
}

function ProbeCard({ url }: { url: string }) {
  const [s, run] = useFileProbe(url);
  useEffect(() => { run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // 206 = Partial Content (our Range request) is just as valid as 200.
  const ok = s.status === "done" && (s.httpStatus === 200 || s.httpStatus === 206) && s.magic === "glTF";
  const html = s.status === "done" && /text\/html|<!doc|<html/i.test((s.ctype || "") + " " + (s.magic || ""));
  const color = ok ? "#34d399" : html ? "#f87171" : "rgba(245,247,252,.55)";
  return (
    <section style={{ background: "#11141f", border: `1px solid ${ok ? "rgba(52,211,153,.4)" : html ? "rgba(248,113,113,.4)" : "rgba(255,255,255,.08)"}`, borderRadius: 18, padding: 18, marginBottom: 14 }}>
      <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>
        Что сервер реально отдаёт этому телефону
      </p>
      {s.status === "loading" && <p style={{ fontSize: 13, color: "rgba(245,247,252,.55)" }}>Проверяю…</p>}
      {s.status === "error" && <p style={{ fontSize: 13, color: "#f87171" }}>Ошибка fetch: {s.err}</p>}
      {s.status === "done" && (
        <ul style={{ margin: 0, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6, fontSize: 13, lineHeight: 1.5 }}>
          <li><strong>HTTP:</strong> <code style={{ color }}>{s.httpStatus}</code></li>
          <li><strong>Content-Type:</strong> <code style={{ color }}>{s.ctype || "(нет)"}</code></li>
          <li><strong>Размер/Range:</strong> <code>{s.len || "(нет)"}</code></li>
          <li><strong>Первые байты:</strong> <code>{s.first}</code> → magic <code style={{ color }}>"{s.magic}"</code></li>
          <li style={{ marginTop: 6, fontSize: 12, color: "rgba(245,247,252,.7)" }}>
            {ok && "✓ Это валидный GLB. Сервер отдаёт правильно — белый экран НЕ из-за файла."}
            {html && "✗ Сервер отдаёт HTML вместо GLB. Это и есть причина — nginx падает в SPA-фолбэк. Чиню."}
            {!ok && !html && "⚠ Странный ответ. Скопируй и пришли мне."}
          </li>
        </ul>
      )}
      <button onClick={run} style={{ marginTop: 12, background: "transparent", color: "rgba(245,247,252,.7)", border: "1px solid rgba(255,255,255,.2)", borderRadius: 100, padding: "8px 16px", fontSize: 13, cursor: "pointer" }}>Проверить ещё раз</button>
      <p style={{ fontSize: 11, color: "rgba(245,247,252,.4)", marginTop: 10, wordBreak: "break-all" }}>{url}</p>
    </section>
  );
}

export function ArTestPage() {
  const clean = typeof window !== "undefined" ? ourModelClean() : "";
  const versioned = typeof window !== "undefined" ? ourModelVersioned() : "";

  return (
    <div style={{ height: "100dvh", overflowY: "auto", WebkitOverflowScrolling: "touch", background: "#06070d", color: "#f5f7fc", padding: "32px 20px 60px", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>AR-диагностика</h1>
          <code style={{ fontSize: 12, color: "#34d399", background: "rgba(52,211,153,.12)", padding: "3px 8px", borderRadius: 6 }}>{BUILD_TAG}</code>
        </div>
        <p style={{ color: "rgba(245,247,252,.7)", lineHeight: 1.5, fontSize: 14, marginBottom: 24 }}>
          Открой в <strong>Google Chrome на телефоне</strong>. Главный тест — два блока ниже:
          это настоящий <strong>model-viewer</strong> с родной AR-кнопкой Google (как modelviewer.dev).
          Жми синюю кнопку AR в углу каждой модели и запоминай результат. Сравнение нашей двери
          и шлема Google на одном устройстве даёт точный ответ. Метка сборки:{" "}
          <code style={{ color: "#34d399" }}>{BUILD_TAG}</code>.
        </p>

        {/* ── ГЛАВНЫЙ ТЕСТ: родной model-viewer, как modelviewer.dev ── */}
        <NativeMV src={clean + (clean.includes("?") ? "&" : "?") + "fresh=" + BOOT} label="① Наша дверь — через сам model-viewer (свежий файл, мимо кэша)" />
        <NativeMV src="https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb" label="② Шлем Google — через сам model-viewer (эталон)" />
        <div style={{ marginBottom: 24, padding: 14, background: "rgba(52,211,153,.06)", border: "1px solid rgba(52,211,153,.2)", borderRadius: 12, fontSize: 13, lineHeight: 1.55, color: "rgba(245,247,252,.8)" }}>
          <strong>Что мне прислать:</strong> для ① и ② — (а) что написано зелёным под моделью (canActivateAR),
          (б) появилась ли синяя AR-кнопка в углу, (в) что произошло при нажатии. Если ② (шлем) встаёт,
          а ① (дверь) нет — баг в нашей модели. Если оба не встают — в model-viewer/устройстве. Если оба
          встают — баг был в нашей старой обвязке, и прод уже починен.
        </div>

        {/* ── 0. Серверная проверка из этого браузера ── */}
        {clean && <ProbeCard url={clean} />}

        {/* ── A/B/C: чистый URL vs ?v= vs эталон Google ── */}
        <section style={{ background: "#11141f", border: "1px solid rgba(52,211,153,.3)", borderRadius: 18, padding: 18, marginBottom: 14 }}>
          <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>Жми эти 3 по очереди</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <button onClick={() => launchTest(clean, "ARdesign дверь", "intent", "ar_preferred")} style={btn("green")}>A · Наша дверь — чистый URL</button>
              <p style={{ fontSize: 11, color: "rgba(245,247,252,.45)", marginTop: 6, wordBreak: "break-all" }}>{clean}</p>
            </div>
            <div>
              <button onClick={() => launchTest(versioned, "ARdesign дверь", "intent", "ar_preferred")} style={btn("amber")}>B · Наша дверь — с ?v=8</button>
              <p style={{ fontSize: 11, color: "rgba(245,247,252,.45)", marginTop: 6, wordBreak: "break-all" }}>{versioned}</p>
            </div>
            <div>
              <button onClick={() => launchTest(REFERENCE_MODELS[0].url, "Astronaut", "intent", "ar_preferred")} style={btn("blue")}>C · Astronaut (Google, эталон)</button>
              <p style={{ fontSize: 11, color: "rgba(245,247,252,.45)", marginTop: 6, wordBreak: "break-all" }}>{REFERENCE_MODELS[0].url}</p>
            </div>
          </div>
        </section>

        {/* ── Таблица диагноза ── */}
        <div style={{ marginTop: 24, padding: 16, background: "rgba(59,130,246,.08)", border: "1px solid rgba(59,130,246,.2)", borderRadius: 12, fontSize: 13, lineHeight: 1.6, color: "rgba(245,247,252,.82)" }}>
          <p style={{ fontWeight: 600, marginBottom: 8 }}>Что значит результат (пришли мне A / B / C)</p>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8 }}>
            <li><strong>C (Astronaut) тоже белый</strong> → дело в Scene Viewer/ARCore/камере ЭТОГО телефона, не в нашем коде. Проверь: разрешена ли камера для «Google Play Services for AR» в настройках приложений.</li>
            <li><strong>C работает, A работает, B белый</strong> → причина = <code>?v=8</code> ломает загрузчик Scene Viewer. Убираю query из URL в проде — фикс на 100%.</li>
            <li><strong>C работает, A и B белые</strong> → причина в самой модели (хоть валидатор чист). Перегенерирую дверь под Scene Viewer.</li>
            <li><strong>Всё показывает модель на белом, но НЕ камеру</strong> → AR-сессия не стартует (камера/ARCore), но 3D работает. Это уже не «сломано». Разрешаем камеру Scene Viewer.</li>
            <li><strong>Дверь встала в комнате</strong> → 🎉 всё работает, фикс закрыт.</li>
          </ul>
        </div>

        <p style={{ marginTop: 28, fontSize: 12, color: "rgba(245,247,252,.4)", textAlign: "center" }}>
          <a href="/" style={{ color: "rgba(245,247,252,.6)" }}>← На главную</a>
        </p>
      </div>
    </div>
  );
}

function btn(color: "amber" | "blue" | "green"): React.CSSProperties {
  const bg =
    color === "amber" ? "linear-gradient(135deg, #fb923c, #f97316)" :
    color === "green" ? "linear-gradient(135deg, #34d399, #10b981)" :
    "linear-gradient(135deg, #3b82f6, #2563eb)";
  const fg = color === "blue" ? "#fff" : "#0a0f08";
  return {
    flex: 1, minWidth: 150, height: 46, padding: "0 18px", border: "none", borderRadius: 100,
    background: bg, color: fg, fontSize: 14, fontWeight: 700, cursor: "pointer",
  };
}
