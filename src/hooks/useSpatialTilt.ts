/**
 * useSpatialTilt — Apple/Linear-grade 3D-tilt по движению курсора.
 *
 * Возвращает обработчики для контейнера (cards rail / single card). На hover
 * вычисляем нормализованное положение курсора (-1..1) и пишем CSS-переменные
 * --tx / --ty каждой карточке; CSS делает transform: perspective+rotateX/Y.
 *
 * Эффект ощущается «дорого» и не требует видео/3D-runtime. Авто-отключается
 * на touch-устройствах (там это либо jitter, либо неуместно).
 */
import { useEffect, useRef } from "react";

interface Options {
  /** Селектор карточки внутри ref-контейнера. Default ".cx-card". */
  selector?: string;
  /** Максимальный наклон в градусах. Default 6. */
  maxTilt?: number;
}

export function useSpatialTilt<T extends HTMLElement>({ selector = ".cx-card", maxTilt = 6 }: Options = {}) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    // На touch — без эффекта (jitter при скролле).
    if (window.matchMedia("(hover: none)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const onMove = (e: PointerEvent) => {
      const target = (e.target as Element).closest(selector) as HTMLElement | null;
      if (!target || !root.contains(target)) return;
      const r = target.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width)  * 2 - 1;  // -1..1
      const y = ((e.clientY - r.top)  / r.height) * 2 - 1;  // -1..1
      target.style.setProperty("--tx", String(+(x).toFixed(2)));
      target.style.setProperty("--ty", String(+(y).toFixed(2)));
      target.style.setProperty("--tilt", `${maxTilt}deg`);
      target.classList.add("is-tilted");
    };
    const onLeave = (e: PointerEvent) => {
      const target = (e.target as Element).closest(selector) as HTMLElement | null;
      if (target) {
        target.style.removeProperty("--tx");
        target.style.removeProperty("--ty");
        target.classList.remove("is-tilted");
      }
    };

    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave, true);
    return () => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave, true);
    };
  }, [selector, maxTilt]);

  return ref;
}
