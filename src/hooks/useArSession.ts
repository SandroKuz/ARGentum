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
) {
  const { quota, refreshQuota } = useSession();
  const [arStatus, setArStatus] = useState<ArStatus>("idle");
  const [arWasPlaced, setArWasPlaced] = useState(false);
  const [arSupported, setArSupported] = useState<boolean | null>(null);
  const [arStarted, setArStarted] = useState(false);
  const [arLoading, setArLoading] = useState(false);
  // arFailed = пользователь вернулся со Scene Viewer почти сразу без AR-сессии
  // (видно по visibilitychange). На дешёвых Android без ARCore Scene Viewer
  // отказывается запускаться при mode=ar_only → возврат в течение секунды.
  const [arFailed, setArFailed] = useState(false);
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
        setArStatus("scanning");
        setShowScanHint(false);
        haptic.light();
        // Start scan-hint timer: if no surface in 8s, show help
        if (scanHintTimer.current) clearTimeout(scanHintTimer.current);
        scanHintTimer.current = setTimeout(() => setShowScanHint(true), SCAN_HINT_DELAY_MS);
      } else if (status === "object-placed") {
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
    if (!product || arStarted) return;

    // Synchronous quota/paywall gate — no awaits before activateAR.
    if (!quota) {
      if (!isReferral && isDemoExhausted()) { setShowPaywall(true); metrica.paywallShown(); return; }
    } else if (typeof quota.remaining === "number" && quota.remaining <= 0) {
      setShowPaywall(true); metrica.paywallShown(); return;
    }

    const el = viewerRef.current;
    // Use model-viewer's OWN AR launch — it's exactly what modelviewer.dev /
    // Google use, and it places models in AR on the user's Xiaomi where our
    // hand-rolled intent:// gave a 404. model-viewer has years of per-device
    // Scene Viewer / Quick Look workarounds baked in; do NOT reinvent them.
    // If model-viewer reports AR can't activate here, that's an honest signal —
    // show the 3D fallback rather than forcing a broken intent (which produced
    // the arvr.google.com 404 strand on this very device).
    if (!el?.canActivateAR) {
      setArFailed(true);
      return;
    }
    try {
      el.activateAR();
    } catch {
      setArFailed(true);
      return;
    }

    metrica.arStart(product.id, product.category);
    setArStarted(true);
    setArFailed(false);
    // Record the view without blocking the AR launch.
    if (!quota) {
      if (!isReferral) incrementDemo();
    } else {
      trackArView(product.id).then(() => refreshQuota()).catch(() => {});
    }

    // Safety net around model-viewer's activateAR(): if the page never goes
    // hidden within 2.5s, Scene Viewer/Quick Look never opened; if it returns
    // in <1.2s, AR opened and bailed immediately. Either way show the honest
    // 3D fallback. (model-viewer's own ar-status events cover the happy path.)
    const t0 = Date.now();
    let wentHidden = false;
    const cleanup = () => {
      document.removeEventListener("visibilitychange", onVis);
      window.clearTimeout(failTimer);
    };
    const onVis = () => {
      if (document.hidden) { wentHidden = true; return; }
      const elapsed = Date.now() - t0;
      cleanup();
      // With mode=ar_preferred, Scene Viewer falls back to a 3D viewer when AR
      // can't start — that's still useful (user sees the model rotating). We
      // only show the honest-fallback dialog when Scene Viewer NEVER opened
      // (intent didn't route) or returned so fast they couldn't have seen
      // anything (<1.2s = white-flash + return, the classic "broken" feel).
      if (!wentHidden || elapsed < 1200) setArFailed(true);
    };
    document.addEventListener("visibilitychange", onVis);
    const failTimer = window.setTimeout(() => { if (!wentHidden) { cleanup(); setArFailed(true); } }, 2500);
  };

  const dismissArFailed = () => setArFailed(false);

  return {
    arStatus, arWasPlaced, arSupported,
    arStarted, arLoading,
    showPaywall, setShowPaywall,
    showConfetti, setShowConfetti,
    showScanHint,
    arFailed, dismissArFailed,
    handleArStart,
  };
}
