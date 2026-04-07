/**
 * PwaPrompt — shows "Add to Home Screen" banner 30 s after first visit.
 * Works for both iOS (manual instructions) and Android/Chrome (beforeinstallprompt).
 */
import { useEffect, useState } from "react";

const DISMISSED_KEY = "dsar_pwa_dismissed";

// iOS-only non-standard navigator property (not in lib.dom.d.ts)
type IosNavigator = Navigator & { readonly standalone?: boolean };
// Chrome non-standard BeforeInstallPromptEvent (not in lib.dom.d.ts)
interface BeforeInstallPrompt extends Event {
  prompt(): void;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function isInStandaloneMode() {
  return ((navigator as IosNavigator).standalone === true) ||
    window.matchMedia("(display-mode: standalone)").matches;
}

export function PwaPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPrompt | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Never show if already installed or user dismissed
    if (isInStandaloneMode()) return;
    if (sessionStorage.getItem(DISMISSED_KEY)) return;

    // Android / Chrome: capture the native install prompt
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    // Delay showing so it doesn't interrupt the first impression
    const timer = setTimeout(() => {
      if (isIos() && !isInStandaloneMode()) {
        setShowIos(true);
        setVisible(true);
      }
      // Android prompt shown when user taps install
    }, 30_000);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      clearTimeout(timer);
    };
  }, []);

  // Show Android prompt banner once deferredPrompt arrives (after 30s)
  useEffect(() => {
    if (!deferredPrompt) return;
    const timer = setTimeout(() => setVisible(true), 30_000);
    return () => clearTimeout(timer);
  }, [deferredPrompt]);

  const dismiss = () => {
    setVisible(false);
    sessionStorage.setItem(DISMISSED_KEY, "1");
  };

  const install = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") setDeferredPrompt(null);
    }
    dismiss();
  };

  if (!visible) return null;

  return (
    <div className="pwa-prompt" role="dialog" aria-label="Установить приложение">
      <div className="pwa-prompt-icon">🚪</div>
      <div className="pwa-prompt-body">
        <p className="pwa-prompt-title">Добавить ARdesign.by на экран</p>
        <p className="pwa-prompt-sub">
          {showIos
            ? 'Нажмите «Поделиться» → «На экран Домой»'
            : 'Быстрый доступ без браузера'}
        </p>
      </div>
      <div className="pwa-prompt-actions">
        {!showIos && (
          <button className="pwa-install-btn" onClick={install}>
            Установить
          </button>
        )}
        <button className="pwa-dismiss-btn" onClick={dismiss} aria-label="Закрыть">
          ×
        </button>
      </div>
    </div>
  );
}
