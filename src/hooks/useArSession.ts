import { useEffect, useRef, useState } from "react";
import { trackArView } from "../lib/api";
import { useSession } from "./useSession";
import { incrementDemo, isDemoExhausted } from "./useDemoQuota";
import { toast } from "./useToast";
import { haptic } from "../lib/haptic";
import { firePwaPromptEvent } from "../components/PwaPrompt";
import { metrica } from "../lib/metrica";
import type { ModelViewerElement } from "@google/model-viewer";
import type { Product } from "../types";

type ArStatus = "idle" | "scanning" | "placed";

// Show floor-scan hint if surface not found within this many ms
const SCAN_HINT_DELAY_MS = 8_000;

export function useArSession(
  product: Product | null,
  viewerRef: React.RefObject<ModelViewerElement | null>,
  isReferral: boolean,
  arProxyRef?: React.RefObject<HTMLButtonElement | null>,
) {
  const { quota, refreshQuota } = useSession();
  const [arStatus, setArStatus] = useState<ArStatus>("idle");
  // Mirror of arStatus readable synchronously inside timers/callbacks.
  const arStatusRef = useRef<ArStatus>("idle");
  const [arWasPlaced, setArWasPlaced] = useState(false);
  const [arSupported, setArSupported] = useState<boolean | null>(null);
  const [arStarted, setArStarted] = useState(false);
  const [arLoading, setArLoading] = useState(false);
  // arFailed = пользователь вернулся со Scene Viewer почти сразу без AR-сессии
  // (видно по visibilitychange). На дешёвых Android без ARCore Scene Viewer
  // отказывается запускаться при mode=ar_only → возврат в течение секунды.
  const [arFailed, setArFailed] = useState(false);
  // Exact reason model-viewer's activateAR() rejected — surfaced in the fallback
  // dialog so we diagnose the real cause instead of guessing attributes.
  const [arFailReason, setArFailReason] = useState("");
  const [showPaywall, setShowPaywall] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [showScanHint, setShowScanHint] = useState(false);
  const hasShownConfetti = useRef(false);
  const scanHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Detect AR support. model-viewer does AR via Quick Look (iOS) and Scene
  // Viewer (Android) WITHOUT WebXR — so any mobile is AR-capable. Gating on
  // navigator.xr.isSessionSupported("immersive-ar") wrongly disabled the button
  // on the many Android phones that report WebXR-AR false but run Scene Viewer.
  useEffect(() => {
    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && "ontouchend" in document);
    const isAndroid = /android/i.test(ua);
    if (isIos || isAndroid) { setArSupported(true); return; }
    setArSupported(false); // desktop → QR-to-phone handoff
  }, []);

  // Listen to model-viewer ar-status events for IKEA Place style UX
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    const onArStatus = (e: Event) => {
      const status: string = (e as CustomEvent<{ status: string }>).detail?.status ?? "";
      if (status === "session-started") {
        arStatusRef.current = "scanning";
        setArStatus("scanning");
        setArFailed(false); // AR really started — clear any pending fallback
        setShowScanHint(false);
        haptic.light();
        // Start scan-hint timer: if no surface in 8s, show help
        if (scanHintTimer.current) clearTimeout(scanHintTimer.current);
        scanHintTimer.current = setTimeout(() => setShowScanHint(true), SCAN_HINT_DELAY_MS);
      } else if (status === "object-placed") {
        arStatusRef.current = "placed";
        setArStatus("placed");
        setArWasPlaced(true);
        setShowScanHint(false);
        if (scanHintTimer.current) { clearTimeout(scanHintTimer.current); scanHintTimer.current = null; }
        haptic.success();
        if (!hasShownConfetti.current) {
          hasShownConfetti.current = true;
          setShowConfetti(true);
          toast.success("Готово — объект в вашей комнате");
          firePwaPromptEvent();
          if (product) metrica.arPlaced(product.id);
        }
      } else if (status === "not-presenting") {
        arStatusRef.current = "idle";
        setArStatus("idle");
        setShowScanHint(false);
        if (scanHintTimer.current) { clearTimeout(scanHintTimer.current); scanHintTimer.current = null; }
      }
    };

    viewer.addEventListener("ar-status", onArStatus);
    return () => {
      viewer.removeEventListener("ar-status", onArStatus);
      if (scanHintTimer.current) clearTimeout(scanHintTimer.current);
    };
  }, [product, viewerRef]);

  // IMPORTANT: activateAR() must run synchronously inside the click gesture.
  // Scene Viewer (Android) / WebXR require transient user activation; awaiting
  // (trackArView) or deferring (requestAnimationFrame) before activateAR loses
  // it and the browser silently blocks the AR launch. So we gate synchronously,
  // launch AR immediately, then record the view in the background.
  const handleArStart = () => {
    if (!product) { window.alert("AR-diag: product=null"); return; }

    // Synchronous quota/paywall gate — no awaits before activateAR.
    if (!quota) {
      if (!isReferral && isDemoExhausted()) { setShowPaywall(true); metrica.paywallShown(); return; }
    } else if (typeof quota.remaining === "number" && quota.remaining <= 0) {
      setShowPaywall(true); metrica.paywallShown(); return;
    }

    const el = viewerRef.current;
    if (!el) {
      window.alert("AR-diag: viewerRef.current=null — viewer не смонтирован");
      setArFailReason("viewer ref is null"); setArFailed(true); return;
    }

    // Snapshot model-viewer state at click time, show it in an alert and ALSO
    // set arFailed=true so the dialog shows (catches the silent activateAR
    // resolve case). The alert proves the click reached us; the diagnostic
    // tells us why model-viewer wouldn't launch AR. Two channels = unmissable.
    const ext = el as unknown as { loaded?: boolean; arModes?: string };
    const ctx = `loaded=${ext.loaded} can=${el.canActivateAR} modes=${ext.arModes ?? "?"} box=${el.clientWidth}x${el.clientHeight}`;
    window.alert(`AR-diag: тап дошёл. ${ctx}`);

    try {
      Promise.resolve(el.activateAR())
        .then(() => {
          // If activateAR resolved but ar-status never went to session-started,
          // it was the silent no-op. Schedule a check.
          window.setTimeout(() => {
            if (arStatusRef.current === "idle") {
              setArFailReason(`activateAR silently resolved · ${ctx}`);
              setArFailed(true);
            }
          }, 1500);
        })
        .catch((e) => {
          setArFailReason(`activateAR rejected · ${ctx} · ${e instanceof Error ? e.message : String(e)}`);
          setArFailed(true);
        });
    } catch (e) {
      setArFailReason(`activateAR threw · ${ctx} · ${e instanceof Error ? e.message : String(e)}`);
      setArFailed(true);
    }

    metrica.arStart(product.id, product.category);
    // Record the view without blocking the AR launch.
    if (!quota) {
      if (!isReferral) incrementDemo();
    } else {
      trackArView(product.id).then(() => refreshQuota()).catch(() => {});
    }
    // No visibilitychange/timer heuristic: model-viewer's activateAR() Promise
    // rejection (above) is the authoritative "AR unavailable" signal, and its
    // ar-status events drive the in-AR UX. The old timer was a leftover from
    // the hand-rolled intent era and could false-trigger the fallback over a
    // successful (slightly slow) Scene Viewer launch.
  };

  const dismissArFailed = () => setArFailed(false);

  return {
    arStatus, arWasPlaced, arSupported,
    arStarted, arLoading,
    showPaywall, setShowPaywall,
    showConfetti, setShowConfetti,
    showScanHint,
    arFailed, dismissArFailed, arFailReason,
    handleArStart,
  };
}
