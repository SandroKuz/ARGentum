import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";

// Swallow third-party-injected errors that have nothing to do with our code.
// Known offender: Mi Browser / MIUI WebView injects a "photoMode"-using
// helper script into pages, and on some MIUI builds the helper references a
// global that was never defined → ReferenceError that React's ErrorBoundary
// would otherwise catch and use to blank out the entire product page.
// We don't fix their bug; we refuse to let it kill our UI.
const IGNORED_INJECTIONS = /\bphotoMode\b|\bMiuiVideo|MIUI helper|miui_browser/i;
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
