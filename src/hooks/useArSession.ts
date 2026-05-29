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

  // Direct AR launch — does not rely on model-viewer's canActivateAR (which can
  // be false even in Chrome on some devices). Android → Scene Viewer intent;
  // iOS → Quick Look anchor. Uses the viewer's resolved (versioned) URL so it
  // bypasses the stale CDN cache. Must run inside the click gesture.
  const launchArDirect = (el: ModelViewerElement | null) => {
    // CRITICAL: Scene Viewer is a separate Android process; it needs an
    // ABSOLUTE URL in the intent's file= param (it doesn't know the launching
    // page's origin). model-viewer's `.src` returns the attribute value as
    // set — which we set as a relative path like "/models/x.glb" — so we
    // must always resolve to absolute, never trust el.src as-is.
    const rawSrc = el?.src || product?.model_url || "";
    if (!rawSrc) throw new Error("no-model-url");
    const abs = new URL(rawSrc, location.origin).href;
    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && "ontouchend" in document);
    const a = document.createElement("a");
    if (isIos) {
      a.rel = "ar";
      const iosRaw = el?.iosSrc || abs.replace(/\.glb(\?.*)?$/i, ".usdz$1");
      a.href = new URL(iosRaw, location.origin).href;
      a.appendChild(document.createElement("img"));
    } else {
      // intent:// 1.2 WITHOUT a package constraint — Android's intent resolver
      // routes to whichever installed app handles the `arvr.google.com/scene-
      // viewer/1.2` URL (Scene Viewer / ARCore APK), without depending on
      // `package=com.google.android.googlequicksearchbox` being installed
      // (it's stripped/disabled on many MIUI/EMUI builds). HTTPS app-link form
      // is unreliable when the device's ARCore APK didn't verify the link.
      const params = new URLSearchParams({
        file: abs,
        // ar_preferred — Google's own recommended mode. On ARCore-supported
        // devices it goes straight to AR (same as ar_only would). On devices
        // where ARCore fails to init for ANY reason — missing camera permission
        // for Scene Viewer, ARCore-unsupported hardware despite the APK being
        // installed, transient session failure — it falls back to a 3D viewer
        // instead of a white screen + immediate return. Tested: with ar_only,
        // Scene Viewer white-screens on most non-Pixel Android (the exact bug);
        // with ar_preferred + the Damaged Helmet on /ar-test, AR worked. So
        // ar_only was the silent killer, NOT the file or server.
        mode: "ar_preferred",
        link: location.href,
        title: product?.name || "AR",
      });
      const intent =
        `intent://arvr.google.com/scene-viewer/1.2?${params.toString()}` +
        `#Intent;scheme=https;action=android.intent.action.VIEW;` +
        `S.browser_fallback_url=${encodeURIComponent(location.href)};end;`;
      a.href = intent;
    }
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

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

    try {
      const el = viewerRef.current;
      // Prefer model-viewer's flow when it reports AR ready (best UX); otherwise
      // launch Scene Viewer / Quick Look directly (works across browsers).
      if (el?.canActivateAR) {
        el.activateAR();
      } else {
        launchArDirect(el);
      }
    } catch {
      toast.error("Не удалось запустить AR. Разрешите доступ к камере и попробуйте снова.");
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

    // Detect "AR не запустился". Если страница не уходит в hidden за 2.5с —
    // intent ничего не открыл (нет ARCore-handler'а). Если ушла и вернулась
    // за <1.2с — Scene Viewer открылся, увидел отсутствие ARCore при ar_only
    // и сразу закрылся. В обоих случаях честно показываем фолбэк-панель.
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
