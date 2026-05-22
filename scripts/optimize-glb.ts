/**
 * GLB optimizer — ARGentum door models.
 *
 * Pipeline per file:
 *   1. dedup      — remove duplicate meshes/textures
 *   2. prune      — remove unused nodes/materials
 *   3. weld       — merge near-identical vertices (better meshopt compression)
 *   4. meshopt    — EXT_meshopt_compression (Khronos standard, supported in model-viewer 4+)
 *   5. quantize   — quantize positions/normals/UVs to reduce vertex bytes
 *   6. textureCompress (webp, 1024px) — texture budget control
 *
 * We skip Draco because model-viewer 4 supports meshopt natively and Draco requires
 * an extra decoder WASM. Meshopt + quantize gives similar ratios with less overhead.
 *
 * Usage:
 *   npx tsx scripts/optimize-glb.ts [--dry-run]          # all models in public/models/
 *   npx tsx scripts/optimize-glb.ts path/to/file.glb     # single file
 */

import { NodeIO } from "@gltf-transform/core";
import { dedup, prune, weld, meshopt, quantize, textureCompress } from "@gltf-transform/functions";
import {
  EXTMeshoptCompression,
  KHRMaterialsSpecular,
  KHRMaterialsPBRSpecularGlossiness,
} from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MODELS_DIR = path.join(ROOT, "public/models");
const DRY_RUN = process.argv.includes("--dry-run");

// ─── Collect targets ──────────────────────────────────────────────────────────
const targets: string[] = [];
const posArgs = process.argv.slice(2).filter(a => !a.startsWith("--"));

if (posArgs.length > 0) {
  for (const p of posArgs) {
    const abs = path.isAbsolute(p) ? p : path.join(process.cwd(), p);
    if (!fs.existsSync(abs)) { console.error(`Not found: ${abs}`); process.exit(1); }
    targets.push(abs);
  }
} else {
  const files = fs.readdirSync(MODELS_DIR).filter(f => f.endsWith(".glb"));
  targets.push(...files.map(f => path.join(MODELS_DIR, f)));
}

// ─── IO ───────────────────────────────────────────────────────────────────────
const io = new NodeIO()
  .registerExtensions([
    EXTMeshoptCompression,
    KHRMaterialsSpecular,
    KHRMaterialsPBRSpecularGlossiness,
  ])
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

// ─── Helpers ─────────────────────────────────────────────────────────────────
function mb(bytes: number) { return (bytes / 1024 / 1024).toFixed(2) + " MB"; }
function pct(before: number, after: number) {
  return before === 0 ? "n/a" : (((before - after) / before) * 100).toFixed(1) + "%";
}

function pad(s: string, n: number) { return s.padEnd(n).slice(0, n); }

// ─── Init meshoptimizer ───────────────────────────────────────────────────────
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

// ─── Process ─────────────────────────────────────────────────────────────────
console.log(`\n${"─".repeat(72)}`);
console.log(`  ARGentum GLB Optimizer${DRY_RUN ? " (DRY RUN — no files written)" : ""}`);
console.log(`${"─".repeat(72)}`);
console.log(
  pad("  File", 40),
  pad("Before", 10),
  pad("After", 10),
  pad("Saved", 8),
);
console.log("─".repeat(72));

let totalBefore = 0, totalAfter = 0;

for (const srcPath of targets) {
  const basename = path.basename(srcPath);
  const before = fs.statSync(srcPath).size;
  totalBefore += before;

  try {
    const doc = await io.read(srcPath);

    // NOTE: no meshopt / quantize — Android Scene Viewer (the AR launcher) does
    // NOT support EXT_meshopt_compression, so meshopt-compressed GLBs silently
    // fail in AR. We keep geometry uncompressed and lean on webp textures
    // (browser-native, AR-safe) for the size win. Do not re-add meshopt.
    await doc.transform(
      dedup(),
      prune(),
      weld(),
      textureCompress({
        encoder: undefined, // use sharp if available, fall through to canvas otherwise
        targetFormat: "webp",
        resize: [1024, 1024],
      }),
    );

    if (!DRY_RUN) {
      const glb = await io.writeBinary(doc);
      fs.writeFileSync(srcPath, glb);
      const after = fs.statSync(srcPath).size;
      totalAfter += after;
      console.log(
        pad(`  ${basename}`, 40),
        pad(mb(before), 10),
        pad(mb(after), 10),
        pad(pct(before, after), 8),
      );
    } else {
      const glb = await io.writeBinary(doc);
      const after = glb.byteLength;
      totalAfter += after;
      console.log(
        pad(`  ${basename}`, 40),
        pad(mb(before), 10),
        pad(mb(after), 10),
        pad(pct(before, after), 8),
      );
    }
  } catch (err) {
    console.error(`  ✗ ${basename}: ${err}`);
    totalAfter += before; // no change for failed files
  }
}

console.log("─".repeat(72));
console.log(
  pad("  TOTAL", 40),
  pad(mb(totalBefore), 10),
  pad(mb(totalAfter), 10),
  pad(pct(totalBefore, totalAfter), 8),
);
console.log(`${"─".repeat(72)}\n`);
