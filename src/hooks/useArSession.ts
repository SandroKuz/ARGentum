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
  // Счётчик возвратов из нативной AR (Scene Viewer / Quick Look). Растёт, когда
  // страница снова видима после ухода в AR дольше 1.5 с. Нужен потому, что
  // Scene Viewer не шлёт ar-status → arWasPlaced на Android не взводится, и
  // страница раньше никак не реагировала на самый «горячий» момент покупателя.
  const [arReturnTick, setArReturnTick] = useState(0);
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
    if (!product) { setArFailReason("product=null"); setArFailed(true); return; }

    // Clear stale failure from a previous attempt so the dialog/state doesn't
    // linger and block the UI on the next tap.
    setArFailed(false);
    setArFailReason("");

    // Synchronous quota/paywall gate — no awaits before activateAR.
    if (!quota) {
      if (!isReferral && isDemoExhausted()) { setShowPaywall(true); metrica.paywallShown(); return; }
    } else if (typeof quota.remaining === "number" && quota.remaining <= 0) {
      setShowPaywall(true); metrica.paywallShown(); return;
    }

    const el = viewerRef.current;
    if (!el) { setArFailReason("viewer ref is null"); setArFailed(true); return; }

    // Real diagnostic was conclusive: loaded=true, can=false, modes ok, box
    // 407x490, activateAR silently resolves. model-viewer's MODULE-GLOBAL
    // isSceneViewerBlocked is latched true in this tab (any prior auto-fire
    // bounce sets it permanently, see model-viewer.js:87053/87303). We can't
    // unset it. But we don't need model-viewer to launch Scene Viewer — it's
    // just a navigation. Bypass: fire intent:// ourselves inside this gesture.
    // model-viewer remains responsible for the in-page 3D, ar-status events,
    // and the WebXR/Quick Look paths when can=true.
    const ua = navigator.userAgent;
    const isAndroid = /android/i.test(ua);
    const isIos = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && "ontouchend" in document);

    const launchSceneViewerDirect = () => {
      // Use product.model_url (source of truth) — model-viewer holds src as a
      // PROPERTY when set via React prop, so getAttribute("src") returns null.
      const raw = el.src || product.model_url;
      if (!raw) { setArFailReason("no model url"); setArFailed(true); return; }
      const absFile = new URL(raw, location.origin).href;
      const params = new URLSearchParams({
        // Same params model-viewer itself sets (model-viewer.js L87281-87290):
        //   mode=ar_preferred · disable_occlusion=true
        // disable_occlusion=true: object stays opaque on placement (no depth-
        // blending with the real scene). resizable is intentionally OMITTED →
        // Scene Viewer defaults to resizable=true so the buyer can pinch to
        // grow/shrink the object (matches ar-scale="auto" on the viewer). Door
        // starts at real size; user can adjust if needed.
        //
        // NOTE on the bottom info card (founder field-test, screens 3-4):
        // Scene Viewer is GOOGLE's app — we cannot add a watermark, a
        // "save to room" button, or product recommendations inside it, nor
        // remove its blue AR/3D cube. The only thing we control is this info
        // card via `title` + `link`. We deliberately OMIT both:
        //   · no `link`  → kills the "Перейти на сайт" button the founder
        //                  asked to remove
        //   · no `title` → collapses the white name strip at the bottom
        // Everything branded (logo screenshot, save-to-room, recommendations)
        // lives on OUR page, shown the instant the buyer taps × to leave AR.
        file: absFile,
        mode: "ar_preferred",
        disable_occlusion: "true",
      });
      const intent =
        `intent://arvr.google.com/scene-viewer/1.2?${params.toString()}` +
        `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;` +
        `action=android.intent.action.VIEW;` +
        `S.browser_fallback_url=${encodeURIComponent(location.href)};end;`;
      const a = document.createElement("a");
      a.href = intent;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    const launchQuickLookDirect = () => {
      // USDZ генерирует model-viewer (ios-src не задаётся) — готового файла
      // на сервере нет, поэтому ручной путь возможен только при явном iosSrc.
      const rawIos = el.iosSrc;
      if (!rawIos) { setArFailReason("quick look unavailable"); setArFailed(true); return; }
      const a = document.createElement("a");
      a.rel = "ar";
      a.href = new URL(rawIos, location.origin).href;
      a.appendChild(document.createElement("img"));
      document.body.appendChild(a);
      a.click();
      a.remove();
    };

    if (el.canActivateAR) {
      try {
        Promise.resolve(el.activateAR()).catch((e) => {
          setArFailReason(`activateAR rejected · ${e instanceof Error ? e.message : String(e)}`);
          setArFailed(true);
        });
      } catch (e) {
        setArFailReason(`activateAR threw · ${e instanceof Error ? e.message : String(e)}`);
        setArFailed(true);
      }
    } else if (isAndroid) {
      launchSceneViewerDirect();
    } else if (isIos) {
      launchQuickLookDirect();
    } else {
      setArFailReason("no AR path for this device");
      setArFailed(true);
    }

    metrica.arStart(product.id, product.category);
    // Only count a view when we have evidence the OS opened Scene Viewer:
    // the page becomes hidden (Chrome backgrounds while the AR app is up).
    // If no hidden event in 2.5s, the intent didn't actually open anything
    // (Chrome blocked it, no handler, user dismissed) — don't burn the demo.
    let counted = false;
    const onVis = () => {
      if (document.hidden && !counted) {
        counted = true;
        const leftAt = Date.now();
        const onBack = () => {
          if (document.hidden) return;
          document.removeEventListener("visibilitychange", onBack);
          // < 1.5 с — интент отскочил (нет ARCore / отмена), это не примерка.
          if (Date.now() - leftAt > 1500) setArReturnTick(t => t + 1);
        };
        document.addEventListener("visibilitychange", onBack);
        if (!quota) {
          if (!isReferral) incrementDemo();
        } else {
          trackArView(product.id).then(() => refreshQuota()).catch(() => {});
        }
      }
    };
    document.addEventListener("visibilitychange", onVis, { once: true });
    window.setTimeout(() => {
      document.removeEventListener("visibilitychange", onVis);
    }, 2500);
  };

  const dismissArFailed = () => setArFailed(false);

  return {
    arStatus, arWasPlaced, arSupported,
    arStarted, arLoading,
    showPaywall, setShowPaywall,
    showConfetti, setShowConfetti,
    showScanHint,
    arFailed, dismissArFailed, arFailReason,
    arReturnTick,
    handleArStart,
  };
}
