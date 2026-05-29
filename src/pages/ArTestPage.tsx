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

import { useEffect, useState } from "react";

// Bump on every change so we can confirm the deployed build from the phone.
const BUILD_TAG = "ar-diag-4";

type Form = "intent" | "https";
type Mode = "ar_only" | "ar_preferred";

// Our production model, resolved to an ABSOLUTE same-origin URL exactly like
// production does (including the ?v=N cache-bust) — so this fetch hits the
// same bytes Scene Viewer gets when launched from the app.
function ourModelUrl() {
  return new URL("/models/russian_entrance_door.glb?v=8", location.origin).href;
}

function launchTest(file: string, title: string, form: Form, mode: Mode) {
  const params = new URLSearchParams({ file, mode, link: location.href, title });
  const url = form === "https"
    ? `https://arvr.google.com/scene-viewer/1.2?${params.toString()}`
    : `intent://arvr.google.com/scene-viewer/1.2?${params.toString()}` +
      `#Intent;scheme=https;action=android.intent.action.VIEW;` +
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
  const ok = s.status === "done" && s.httpStatus === 200 && s.magic === "glTF";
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
  const ourUrl = typeof window !== "undefined" ? ourModelUrl() : "";

  return (
    <div style={{ minHeight: "100dvh", background: "#06070d", color: "#f5f7fc", padding: "32px 20px", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>AR-диагностика</h1>
          <code style={{ fontSize: 12, color: "#34d399", background: "rgba(52,211,153,.12)", padding: "3px 8px", borderRadius: 6 }}>{BUILD_TAG}</code>
        </div>
        <p style={{ color: "rgba(245,247,252,.7)", lineHeight: 1.5, fontSize: 14, marginBottom: 24 }}>
          Открой в <strong>Google Chrome на телефоне</strong>. Нажимай кнопки сверху вниз
          и запоминай результат каждой — потом сверься с таблицей внизу. Сначала скажи мне
          метку сборки: <code style={{ color: "#34d399" }}>{BUILD_TAG}</code> — так я пойму,
          что задеплоен свежий код.
        </p>

        {/* ── 0. Серверная проверка из этого браузера — первая и главная ── */}
        {ourUrl && <ProbeCard url={ourUrl} />}

        {/* ── 1. НАША модель с НАШЕГО сервера — главный тест ── */}
        <section style={{ background: "#11141f", border: "1px solid rgba(52,211,153,.3)", borderRadius: 18, padding: 18, marginBottom: 14 }}>
          <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>1. Наша дверь — с нашего сервера</p>
          <p style={{ fontSize: 12, color: "rgba(245,247,252,.5)", marginBottom: 12, lineHeight: 1.5 }}>
            Это тот же файл, что в приложении. Сравниваем два режима запуска.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button onClick={() => launchTest(ourUrl, "ARdesign дверь", "intent", "ar_preferred")} style={btn("green")}>AR · ar_preferred</button>
            <button onClick={() => launchTest(ourUrl, "ARdesign дверь", "intent", "ar_only")} style={btn("amber")}>AR · ar_only</button>
          </div>
          <p style={{ fontSize: 12, color: "rgba(245,247,252,.45)", marginTop: 12, lineHeight: 1.5 }}>
            А ещё — просто открой файл, чтобы проверить, отдаёт ли его сервер вообще:
          </p>
          <a href={ourUrl} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 8, fontSize: 13, color: "#60a5fa", wordBreak: "break-all" }}>
            {ourUrl}
          </a>
        </section>

        {/* ── 2. Эталонные модели Google — проверка устройства ── */}
        {REFERENCE_MODELS.map(m => (
          <section key={m.url} style={{ background: "#11141f", border: "1px solid rgba(255,255,255,.08)", borderRadius: 18, padding: 18, marginBottom: 14 }}>
            <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>{m.name}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button onClick={() => launchTest(m.url, m.name, "intent", "ar_preferred")} style={btn("amber")}>intent://</button>
              <button onClick={() => launchTest(m.url, m.name, "https", "ar_preferred")} style={btn("blue")}>https://</button>
            </div>
            <p style={{ fontSize: 12, color: "rgba(245,247,252,.45)", marginTop: 10, lineHeight: 1.5 }}>
              Файл: <code style={{ fontSize: 11, color: "rgba(245,247,252,.55)" }}>{m.url}</code>
            </p>
          </section>
        ))}

        {/* ── Таблица диагноза ── */}
        <div style={{ marginTop: 24, padding: 16, background: "rgba(59,130,246,.08)", border: "1px solid rgba(59,130,246,.2)", borderRadius: 12, fontSize: 13, lineHeight: 1.6, color: "rgba(245,247,252,.82)" }}>
          <p style={{ fontWeight: 600, marginBottom: 8 }}>Как читать результат</p>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8 }}>
            <li><strong>Серверная проверка ВВЕРХУ красная (HTML вместо GLB)</strong> → причина найдена: nginx падает в SPA-фолбэк. Чиню один файл деплоя.</li>
            <li><strong>Astronaut встаёт, а наша дверь — белый экран</strong> → проблема в доставке нашего файла с сервера (или в самой модели). Чиню на нашей стороне.</li>
            <li><strong>Наша дверь: ar_preferred показывает модель, ar_only — белый</strong> → устройство без ARCore; режим <code>ar_only</code> честно отказывается. Это ожидаемо для телефонов без «Google Play Services for AR».</li>
            <li><strong>И наша дверь, и Astronaut — белый/возврат</strong> → у этого телефона нет рабочего ARCore. Не наш код. (Huawei без сервисов Google не сможет в принципе.)</li>
            <li><strong>Открывается страница Google в браузере</strong> → Android не перехватил intent; обнови «Google Play Services for AR».</li>
            <li><strong>Ссылка на файл выдаёт ошибку / не качается</strong> → сервер не отдаёт GLB наружу. Это и есть причина белого экрана.</li>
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
