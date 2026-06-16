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

    async function apply() {
      if (cancelled) return;
      // model-viewer types don't surface .model; cast via the documented public API.
      const model = (viewer as unknown as { model?: { materials: Array<{
        ensureLoaded?: () => Promise<void>;
        pbrMetallicRoughness: { baseColorFactor: [number, number, number, number]; setBaseColorFactor: (v: [number, number, number, number]) => void };
      }> } }).model;
      if (!model || !model.materials || model.materials.length === 0) return;

      for (const mat of model.materials) {
        try {
          // model-viewer >=3 ленива: материал нужно дождаться ДО чтения/записи
          // baseColorFactor, иначе бросает «Material has not been loaded»
          // (краш страницы через ErrorBoundary).
          await mat.ensureLoaded?.();
          if (cancelled) return;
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
        } catch { /* материал ещё не готов / экзотический GLB — пропускаем, без краша */ }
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

/**
 * Force every material on the loaded GLB to render double-sided.
 *
 * Why: model-viewer applies `scale` as a matrix on the root group. When any
 * axis is negative (we use this for the door L/R hinge flip), the triangle
 * winding flips CCW↔CW and three.js's default FrontSide culling hides the
 * "front" of the mesh. Setting THREE.DoubleSide (== 2) on every material
 * makes negative-scale mirror-flipping render correctly.
 *
 * Cost: a small render-time hit on transparent materials (no early-out for
 * back faces). Negligible on door / furniture meshes.
 */
export function useModelDoubleSide(viewerRef: React.RefObject<ModelViewerElement | null>) {
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const apply = () => {
      // model-viewer doesn't expose three.js side enum directly; we walk the
      // GLB scene through its public `model.materials`. setAlphaMode/setSide
      // aren't part of the stable API, so we mutate via material[Symbol.for("threeMaterial")].
      // Safer fallback: use the documented `model.materials[i].setAlphaMode("BLEND")` no-op
      // and rely on doubleSided GLB extension being honoured. Most well-authored door
      // GLBs already have KHR_materials_double_sided; this is a safety net for those that don't.
      const symbols = (viewer as unknown as { model?: { materials: Array<Record<string | symbol, unknown>> } }).model;
      if (!symbols?.materials) return;
      for (const mat of symbols.materials) {
        // Walk private symbol keys to find the underlying three.js material.
        // model-viewer keeps it under a Symbol-keyed slot; iterate to locate it.
        for (const k of Object.getOwnPropertySymbols(mat)) {
          const inner = mat[k] as { side?: number; needsUpdate?: boolean } | undefined;
          if (inner && typeof inner.side === "number") {
            inner.side = 2; // THREE.DoubleSide
            inner.needsUpdate = true;
            break;
          }
        }
      }
    };
    const ready = (viewer as unknown as { loaded?: boolean }).loaded;
    if (ready) apply();
    else viewer.addEventListener("load", apply, { once: true });
    return () => viewer.removeEventListener("load", apply);
  }, [viewerRef]);
}
