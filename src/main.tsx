import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import "./styles/showroom.css";
import { captureSource } from "./lib/funnel";

// Источник визита (QR-табличка / виджет на сайте продавца) — до роутера,
// пока ?src= ещё в адресной строке.
captureSource();

// Defence-in-depth: refuse to let known third-party WebView / browser-helper
// injection errors take down the whole React tree. The first cause we saw in
// this class was MIUI Mi Browser's video helper; if a future ROM injects a
// similar broken helper, we'd rather lose a tiny feature than the entire
// product page. Real errors from OUR code aren't matched by this allowlist.
const IGNORED_INJECTIONS = /\bMiuiVideo|MIUI helper|miui_browser/i;
window.addEventListener("error", (e) => {
  if (e?.message && IGNORED_INJECTIONS.test(e.message)) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);
window.addEventListener("unhandledrejection", (e) => {
  const reason = e?.reason;
  const msg = typeof reason === "string" ? reason : (reason instanceof Error ? reason.message : "");
  if (msg && IGNORED_INJECTIONS.test(msg)) {
    e.preventDefault();
  }
});

// Sentry — production error tracking (dynamic import keeps bundle lean)
if (import.meta.env.PROD && import.meta.env.VITE_SENTRY_DSN) {
  import("@sentry/react").then(Sentry => {
    Sentry.init({
      dsn: import.meta.env.VITE_SENTRY_DSN as string,
      environment: "production",
      release: (globalThis as Record<string, unknown>).__APP_VERSION__ as string | undefined,
      tracesSampleRate: 0.1,
      replaysOnErrorSampleRate: 0,
      // Defence-in-depth — never ship user PII to Sentry.
      // Drops: Authorization / Cookie headers, URL query strings (refs, search),
      // user.email / user.ip, and any breadcrumb data field that looks like
      // email / password / token / jwt / sid / secret / hex.
      sendDefaultPii: false,
      beforeSend(event) {
        if (event.request) {
          if (event.request.headers) {
            delete event.request.headers["Authorization"];
            delete event.request.headers["authorization"];
            delete event.request.headers["Cookie"];
            delete event.request.headers["cookie"];
          }
          if (event.request.url) event.request.url = event.request.url.split("?")[0];
          delete event.request.query_string;
          delete event.request.cookies;
        }
        if (event.user) {
          event.user = event.user.id ? { id: event.user.id } : undefined;
        }
        return event;
      },
      beforeBreadcrumb(b) {
        if (b.data && typeof b.data === "object") {
          const data = b.data as Record<string, unknown>;
          for (const k of Object.keys(data)) {
            if (/email|password|token|jwt|sid|secret|hex/i.test(k)) {
              data[k] = "[redacted]";
            }
          }
        }
        return b;
      },
      integrations: [],
    });
  }).catch(() => {/* non-blocking */});
}

// Register Service Worker for PWA offline support
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {/* ignore */});
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
