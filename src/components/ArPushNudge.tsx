/**
 * ArPushNudge — contextual push subscription prompt that appears
 * 4 seconds after the user places a door in AR (peak intent moment).
 * Shows once per device; silent dismiss = never ask again.
 */
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "../lib/api";
import { getStorageString, setStorageString } from "../lib/storage";
import { toast } from "../hooks/useToast";
import { metrica } from "../lib/metrica";

const ASKED_KEY  = "dsar_push_ar_asked";
const PUSH_OK    = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;

async function getVapidKey(): Promise<string> {
  const data = await apiFetch<{ key: string }>("/api/push/vapid-public-key");
  return data.key;
}

function urlBase64ToUint8Array(b64: string): Uint8Array {
  const pad  = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw  = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

interface Props {
  arPlaced: boolean;   // true once arStatus === "placed"
  productName: string;
}

export function ArPushNudge({ arPlaced, productName }: Props) {
  const [visible, setVisible]   = useState(false);
  const [loading, setLoading]   = useState(false);
  const [granted, setGranted]   = useState(false);

  useEffect(() => {
    if (!arPlaced || !PUSH_OK) return;
    if (getStorageString(ASKED_KEY)) return;
    // Check if already subscribed
    navigator.serviceWorker.getRegistration("/").then(reg => {
      if (!reg) return;
      reg.pushManager.getSubscription().then(sub => {
        if (sub) { setStorageString(ASKED_KEY, "1"); return; }
        const t = setTimeout(() => setVisible(true), 4000);
        return () => clearTimeout(t);
      });
    });
  }, [arPlaced]);

  const dismiss = () => {
    setStorageString(ASKED_KEY, "1");
    setVisible(false);
  };

  const subscribe = useCallback(async () => {
    setLoading(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.info("Уведомления заблокированы в настройках браузера");
        dismiss();
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const key = await getVapidKey();
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });
      await apiFetch("/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      metrica.pushSubscribed();
      setGranted(true);
      setStorageString(ASKED_KEY, "1");
      setTimeout(() => setVisible(false), 2000);
    } catch {
      dismiss();
    } finally {
      setLoading(false);
    }
  }, []);

  if (!visible) return null;

  return (
    <div className="ar-push-nudge" role="dialog" aria-label="Включить уведомления">
      {granted ? (
        <div className="ar-push-success">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34c759" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>Уведомления включены!</span>
        </div>
      ) : (
        <>
          <div className="ar-push-body">
            <div className="ar-push-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>
            <div className="ar-push-text">
              <p className="ar-push-title">Уведомлять о похожих?</p>
              <p className="ar-push-sub">Новые двери, акции и снижение цен</p>
            </div>
            <button className="ar-push-dismiss" onClick={dismiss} aria-label="Закрыть">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="ar-push-actions">
            <button className="ar-push-btn-no" onClick={dismiss}>Нет</button>
            <button className="ar-push-btn-yes" onClick={subscribe} disabled={loading}>
              {loading ? <span className="ar-push-spinner" /> : "Включить"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
