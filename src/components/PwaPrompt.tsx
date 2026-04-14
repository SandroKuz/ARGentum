/**
 * PwaPrompt — smart "Add to Home Screen" banner.
 *
 * Trigger strategy (research-backed):
 *   • After first AR placement — peak engagement moment
 *   • Or after 3rd visit if AR was never used
 *   Never shows if already installed, dismissed forever, or within 7 days of last dismiss.
 */
import { useEffect, useState } from "react";
import { getStorageJSON, setStorageJSON, getStorageString, setStorageString } from "../lib/storage";

const DISMISSED_KEY = "dsar_pwa_dismissed_at";
const VISITS_KEY    = "dsar_visit_count";
const COOLDOWN_MS   = 7 * 24 * 60 * 60 * 1000; // 7 days

type IosNavigator = Navigator & { readonly standalone?: boolean };
interface BeforeInstallPrompt extends Event {
  prompt(): void;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isIos() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
function isStandalone() {
  return (navigator as IosNavigator).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
}
function wasDismissedRecently() {
  const ts = parseInt(getStorageString(DISMISSED_KEY, "0"), 10);
  return ts > 0 && Date.now() - ts < COOLDOWN_MS;
}

/** Dispatch from useArSession after successful AR placement */
export function firePwaPromptEvent() {
  window.dispatchEvent(new CustomEvent("ar-placed-pwa"));
}

export function PwaPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPrompt | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);

  const shouldShow = () => !isStandalone() && !wasDismissedRecently();

  useEffect(() => {
    if (isStandalone()) return;

    // Track visits
    const visits = getStorageJSON<number>(VISITS_KEY, 0) + 1;
    setStorageJSON(VISITS_KEY, visits);

    // Capture native Android install prompt
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    // Trigger 1: after AR placement (peak engagement)
    const onArPlaced = () => {
      if (shouldShow()) { setIos(isIos()); setVisible(true); }
    };
    window.addEventListener("ar-placed-pwa", onArPlaced);

    // Trigger 2: after 3rd visit as fallback (delayed)
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (visits >= 3 && shouldShow()) {
      timer = setTimeout(() => { setIos(isIos()); setVisible(true); }, 8_000);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("ar-placed-pwa", onArPlaced);
      if (timer) clearTimeout(timer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const dismiss = () => {
    setVisible(false);
    setStorageString(DISMISSED_KEY, String(Date.now()));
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
      <div className="pwa-prompt-icon">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="2" width="18" height="20" rx="2" />
          <path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
        </svg>
      </div>
      <div className="pwa-prompt-body">
        <p className="pwa-prompt-title">Добавить ARdesign</p>
        <p className="pwa-prompt-sub">
          {ios ? 'Нажмите «Поделиться» → «На экран Домой»' : 'Быстрый доступ · работает офлайн'}
        </p>
      </div>
      <div className="pwa-prompt-actions">
        {!ios && (
          <button className="pwa-install-btn" onClick={install}>Установить</button>
        )}
        <button className="pwa-dismiss-btn" onClick={dismiss} aria-label="Закрыть">×</button>
      </div>
    </div>
  );
}
