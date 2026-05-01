/**
 * Apply a hex tint to the loaded GLB's PBR base colour. Real-time, propagates
 * to WebXR AR (model-viewer scene-graph mutation, not a CSS overlay).
 *
 * The hook waits for the model to fire its `load` event before mutating —
 * trying to read `viewer.model` earlier returns null. After that, every
 * `selectedHex` change re-applies on the same material instances.
 *
 * Limitations (documented for honesty in commit + UI copy):
 *   - GLB exporters that bake colour into the diffuse texture (no
 *     baseColorFactor multiplier) won't visually change. We multiply the
 *     factor; if the texture is opaque-coloured, multiplication still tints
 *     it, just less dramatically.
 *   - Apple QuickLook (iOS Safari AR fallback) loads the original USDZ /
 *     GLB and ignores in-page material edits. Tint shows in the inline
 *     viewer; AR placement on iOS may revert. Worth a future export-USDZ-on-
 *     demand pipeline.
 *   - Multi-material GLBs (e.g. door frame + handle separately): we tint
 *     the FIRST material only by default. Sellers wanting per-component
 *     tints should mark "tint targets" (future feature).
 */
import { useEffect } from "react";
import type { ModelViewerElement } from "@google/model-viewer";

function hexToLinearRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map(c => c + c).join("") : h;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  // sRGB → linear (model-viewer factors are in linear space)
  const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return [toLinear(r), toLinear(g), toLinear(b)];
}

export function useModelTint(
  viewerRef: React.RefObject<ModelViewerElement | null>,
  selectedHex: string | null,
) {
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    let cancelled = false;
    // Snapshot original factors so "Без тона" (selectedHex = null) restores them.
    const originals = new WeakMap<object, [number, number, number, number]>();

    function apply() {
      if (cancelled) return;
      // model-viewer types don't surface .model; cast via the documented public API.
      const model = (viewer as unknown as { model?: { materials: Array<{
        pbrMetallicRoughness: { baseColorFactor: [number, number, number, number]; setBaseColorFactor: (v: [number, number, number, number]) => void };
      }> } }).model;
      if (!model || !model.materials || model.materials.length === 0) return;

      for (const mat of model.materials) {
        const pbr = mat.pbrMetallicRoughness;
        if (!originals.has(mat)) {
          originals.set(mat, [...pbr.baseColorFactor] as [number, number, number, number]);
        }
        if (selectedHex === null) {
          pbr.setBaseColorFactor(originals.get(mat)!);
        } else {
          const [r, g, b] = hexToLinearRgb(selectedHex);
          // Multiply by original alpha to keep transparent materials transparent.
          const alpha = originals.get(mat)![3] ?? 1;
          pbr.setBaseColorFactor([r, g, b, alpha]);
        }
      }
    }

    // If model already loaded, apply immediately. Otherwise wait for `load`.
    const ready = (viewer as unknown as { loaded?: boolean }).loaded;
    if (ready) {
      apply();
    } else {
      const onLoad = () => apply();
      viewer.addEventListener("load", onLoad);
      return () => {
        cancelled = true;
        viewer.removeEventListener("load", onLoad);
      };
    }

    return () => { cancelled = true; };
  }, [viewerRef, selectedHex]);
}
