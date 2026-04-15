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
  const [showPaywall, setShowPaywall] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const hasShownConfetti = useRef(false);

  // Detect AR support (WebXR or iOS Quick Look)
  useEffect(() => {
    const checkAr = async () => {
      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      if (isIos) { setArSupported(true); return; }
      if ("xr" in navigator) {
        try {
          const ok = await (navigator as unknown as { xr: { isSessionSupported: (s: string) => Promise<boolean> } }).xr.isSessionSupported("immersive-ar");
          setArSupported(ok);
          return;
        } catch { /* fall through */ }
      }
      setArSupported(/android/i.test(navigator.userAgent));
    };
    checkAr();
  }, []);

  // Listen to model-viewer ar-status events for IKEA Place style UX
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    const onArStatus = (e: Event) => {
      const status: string = (e as CustomEvent<{ status: string }>).detail?.status ?? "";
      if (status === "session-started") {
        setArStatus("scanning");
        haptic.light();
      } else if (status === "object-placed") {
        setArStatus("placed");
        setArWasPlaced(true);
        haptic.success();
        if (!hasShownConfetti.current) {
          hasShownConfetti.current = true;
          setShowConfetti(true);
          toast.success("Дверь установлена! 🎉", "✓");
          firePwaPromptEvent();
          if (product) metrica.arPlaced(product.id);
        }
      } else if (status === "not-presenting") {
        setArStatus("idle");
      }
    };

    viewer.addEventListener("ar-status", onArStatus);
    return () => viewer.removeEventListener("ar-status", onArStatus);
  }, [product, viewerRef]);

  const handleArStart = async () => {
    if (!product || arStarted || arLoading) return;
    setArLoading(true);
    try {
      if (!quota) {
        if (!isReferral && isDemoExhausted()) {
          setShowPaywall(true);
          metrica.paywallShown();
          return;
        }
        if (!isReferral) incrementDemo();
      } else {
        const result = await trackArView(product.id);
        await refreshQuota();
        if (!result.allowed) {
          setShowPaywall(true);
          metrica.paywallShown();
          return;
        }
      }
      metrica.arStart(product.id, product.category);
      setArStarted(true);
      requestAnimationFrame(() => {
        try { viewerRef.current?.activateAR(); }
        catch { /* AR not available on this device */ }
      });
    } finally {
      setArLoading(false);
    }
  };

  return {
    arStatus, arWasPlaced, arSupported,
    arStarted, arLoading,
    showPaywall, setShowPaywall,
    showConfetti, setShowConfetti,
    handleArStart,
  };
}
