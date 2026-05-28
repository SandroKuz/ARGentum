/**
 * AR diagnostic page — isolates "наша модель vs всё остальное".
 *
 * Loads Google's canonical Astronaut.glb (modelviewer.dev) into Scene Viewer
 * with the EXACT same launch path we use in production. Three possible outcomes:
 *
 *   Astronaut встаёт в комнату      → Scene Viewer + ARCore + устройство ок,
 *                                     наша модель имеет специфическую несовместимость.
 *   Astronaut белый/возвращается    → проблема не в нашей модели — на этом устройстве
 *                                     не открывается Scene Viewer (ARCore, app-link,
 *                                     или другая системная вещь).
 *   Google's page открывается в браузере → intent:// не перехвачен, ARCore не зарегистрирован
 *                                          как handler — нужно обновить Google Play Services for AR.
 *
 * NOT linked from the main UI — only accessible via direct URL /ar-test.
 */
const TEST_MODELS = [
  { name: "Astronaut (Google)", url: "https://modelviewer.dev/shared-assets/models/Astronaut.glb" },
  { name: "Damaged Helmet (Khronos)", url: "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb" },
];

function launchTest(file: string, title: string, form: "intent" | "https") {
  const params = new URLSearchParams({ file, mode: "ar_preferred", link: location.href, title });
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

export function ArTestPage() {
  return (
    <div style={{ minHeight: "100dvh", background: "#06070d", color: "#f5f7fc", padding: "32px 20px", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>AR-диагностика</h1>
        <p style={{ color: "rgba(245,247,252,.7)", lineHeight: 1.5, fontSize: 14, marginBottom: 24 }}>
          Открой эту страницу в <strong>Google Chrome на телефоне</strong> и нажми кнопку.
          Это запустит Scene Viewer с эталонной моделью Google, чтобы проверить,
          работает ли AR-движок на твоём устройстве.
        </p>

        {TEST_MODELS.map(m => (
          <section key={m.url} style={{ background: "#11141f", border: "1px solid rgba(255,255,255,.08)", borderRadius: 18, padding: 18, marginBottom: 14 }}>
            <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>{m.name}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button onClick={() => launchTest(m.url, m.name, "intent")} style={btn("amber")}>intent://</button>
              <button onClick={() => launchTest(m.url, m.name, "https")} style={btn("blue")}>https://</button>
            </div>
            <p style={{ fontSize: 12, color: "rgba(245,247,252,.45)", marginTop: 10, lineHeight: 1.5 }}>
              Файл: <code style={{ fontSize: 11, color: "rgba(245,247,252,.55)" }}>{m.url}</code>
            </p>
          </section>
        ))}

        <div style={{ marginTop: 24, padding: 16, background: "rgba(59,130,246,.08)", border: "1px solid rgba(59,130,246,.2)", borderRadius: 12, fontSize: 13, lineHeight: 1.6, color: "rgba(245,247,252,.78)" }}>
          <p style={{ fontWeight: 600, marginBottom: 6 }}>Что это диагностирует</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li><strong>Модель встаёт в AR</strong> — Scene Viewer и ARCore работают; наша модель имеет тонкость, чиню её.</li>
            <li><strong>Белый экран / куб / возврат</strong> — наша модель тут не при чём; проблема в ARCore или системе Android.</li>
            <li><strong>Открылась страница Google в браузере</strong> — Android не перехватил intent; нужно обновить «Google Play Services for AR».</li>
          </ul>
        </div>

        <p style={{ marginTop: 28, fontSize: 12, color: "rgba(245,247,252,.4)", textAlign: "center" }}>
          <a href="/" style={{ color: "rgba(245,247,252,.6)" }}>← На главную</a>
        </p>
      </div>
    </div>
  );
}

function btn(color: "amber" | "blue"): React.CSSProperties {
  const bg = color === "amber" ? "linear-gradient(135deg, #fb923c, #f97316)" : "linear-gradient(135deg, #3b82f6, #2563eb)";
  const fg = color === "amber" ? "#1a1206" : "#fff";
  return {
    flex: 1, minWidth: 140, height: 46, padding: "0 18px", border: "none", borderRadius: 100,
    background: bg, color: fg, fontSize: 14, fontWeight: 700, cursor: "pointer",
  };
}
