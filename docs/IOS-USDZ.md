# iOS USDZ Pipeline — Quick Look AR Support

> **Risk addressed**: PRE-MORTEM #3 (P=0.25, iOS QuickLook degrade)
> **Status**: shipped 2026-05-14 — all 8 public/models/*.glb have sibling .usdz files
> **Owner**: re-run `npm run convert:usdz` after every GLB upload / regen

## Why

`<model-viewer ar-modes="webxr scene-viewer quick-look">` on iPhones uses **Apple Quick Look**, which only accepts USDZ format. Without `ios-src` attribute pointing to a USDZ file:

- iPhone users see a 2D model viewer
- **No AR button** at all (model-viewer hides it if no compatible source)
- ~40% of Belarus mobile market = iOS = silent funnel leak

This is the single most impactful arch fix pre-launch. Fixed by a build-time GLB→USDZ converter + `ios-src` attribute wiring.

## How it works

```
Seller uploads GLB                          Build / pre-deploy step
       │                                            │
       ▼                                            ▼
public/models/door.glb              npm run convert:usdz
       │                                            │
       └───────────── ┬──────────────────────────── ┘
                     ▼
              public/models/door.usdz  (sibling, same basename)
                     │
                     ▼
        <model-viewer
          src="/models/door.glb"
          ios-src="/models/door.usdz"   ← derived: .glb → .usdz
          ar-modes="webxr scene-viewer quick-look"
        />
                     │
                     ▼
       ┌───────────── ┴──────────────┐
   Android (Scene Viewer)        iOS (Quick Look)
       uses .glb                    uses .usdz
```

## Files

| Path | Purpose |
|---|---|
| `scripts/glb-to-usdz.ts` | Node CLI converter using `three.js` GLTFLoader + USDZExporter |
| `package.json` `convert:usdz` | `npx tsx scripts/glb-to-usdz.ts` |
| `package.json` `convert:usdz:force` | re-converts even if `.usdz` is newer than `.glb` |
| `src/pages/ModelPage.tsx` | `<model-viewer ios-src=...>` (main catalog page) |
| `src/pages/TryARPage.tsx` | `<model-viewer ios-src=...>` (lead-magnet flow) |

`BeforeAfter.tsx` uses model-viewer WITHOUT `ar=""` — pure preview, no Quick Look needed.

## Operational checklist

| When | Action |
|---|---|
| Seller uploads new GLB | run `npm run convert:usdz` (idempotent — skips current .usdz) |
| `npm run optimize:glb` re-encodes | re-run `npm run convert:usdz --force` |
| CI deploy | add `npm run convert:usdz` step BEFORE `npm run build` |
| R2 production storage | mirror `.usdz` next to `.glb` (same key prefix) |

## Limitations + edge cases

- **Texture size variance**: USDZ does not support all GLTF material features 1:1. Specifically, some emissive/normal maps may not transfer cleanly. Spot-check critical models on real iPhone before public launch.
- **File size**: USDZ is ~1.3-1.8× larger than meshopt-compressed GLB (no Draco/meshopt equivalent in USD). The 958 KB `door_with_frame.usdz` is the largest in our catalog.
- **R2 lifecycle**: when `routes/seller.ts` deletes a product, R2 GC needs to remove BOTH `.glb` and `.usdz`. Currently only `.glb` is tracked. **TODO**: extend the storage delete handler.
- **Meshy AI output**: Meshy returns GLB only. Run conversion in the post-Meshy webhook (TODO in `routes/import.ts` Meshy completion handler).

## How the script works (technical)

1. Load GLB via `three.js` `GLTFLoader` (Node compat: polyfill `self` global, set MeshoptDecoder for compressed GLBs that came through `optimize-glb.ts`)
2. Pass loaded `gltf.scene` to `USDZExporter.parseAsync()` → returns `Uint8Array`
3. Write sibling `.usdz` file
4. By default skips conversion if `.usdz.mtime >= .glb.mtime` — pass `--force` to override

## What still needs human verification

- Real iPhone (iOS 17+) device test against `https://ardesign.by/m/1` after launch
- Verify Quick Look opens in AR mode (camera permission prompt → place door)
- If `ios-src` URL 404s, model-viewer should silently hide the AR button (not crash) — observed behaviour, not contractual

## Where this fits in the audit

`docs/ARCHITECTURE-AUDIT.md` §1 MVP gaps #1: this was the **#1 blocker for public PR release**. Now shipped. Next: R2 lifecycle (#4) and Sentry config (#6).
