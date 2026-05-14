/**
 * GLB → USDZ converter for iOS Quick Look AR.
 *
 * Why: <model-viewer ar-modes="webxr scene-viewer quick-look"> on iPhones uses
 * Quick Look — which requires USDZ format (not GLB). Without ios-src pointing
 * to a USDZ, iPhone users get a 2D model viewer with NO AR button, regardless
 * of device capability. PRE-MORTEM.md Risk #3 (P=0.25, ~40% iOS users impacted).
 *
 * Pipeline:
 *   1. Load GLB via three.js GLTFLoader (Node-compatible — no DOM/WebGL needed)
 *   2. Patch the loaded scene textures into the USDZ exporter
 *   3. Run USDZExporter → returns ZIP Uint8Array
 *   4. Write sibling `<basename>.usdz` next to the GLB
 *
 * Usage:
 *   npx tsx scripts/glb-to-usdz.ts                           # all public/models/*.glb
 *   npx tsx scripts/glb-to-usdz.ts public/models/door.glb    # single file
 *   npx tsx scripts/glb-to-usdz.ts --force                   # overwrite existing .usdz
 *
 * Wired to:
 *   - package.json scripts: "convert:usdz"
 *   - <model-viewer ios-src={glbUrl.replace('.glb', '.usdz')}> in:
 *       src/pages/ModelPage.tsx
 *       src/components/BeforeAfter.tsx
 *       src/pages/TryARPage.tsx
 *
 * Fallback: if .usdz file is 404 → iOS falls back to opening GLB (broken AR but
 * not crash). Run this script BEFORE production deploy. See docs/IOS-USDZ.md.
 */

// three.js requires a `self` global for some module code paths; provide it.
// (Node has globalThis but not `self` — three.js stdlib touches both.)
if (typeof (globalThis as { self?: unknown }).self === "undefined") {
  (globalThis as { self: typeof globalThis }).self = globalThis;
}

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { USDZExporter } from "three/examples/jsm/exporters/USDZExporter.js";
import { MeshoptDecoder } from "meshoptimizer";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const ROOT       = path.resolve(__dirname, "..");

interface ConvertOpts {
  force: boolean;
  dryRun: boolean;
}

async function convertOne(glbPath: string, opts: ConvertOpts): Promise<void> {
  const usdzPath = glbPath.replace(/\.glb$/i, ".usdz");
  const baseName = path.basename(glbPath);

  if (!opts.force) {
    try {
      const glbStat  = await fs.stat(glbPath);
      const usdzStat = await fs.stat(usdzPath);
      if (usdzStat.mtimeMs >= glbStat.mtimeMs) {
        console.log(`  skip ${baseName} — usdz is current`);
        return;
      }
    } catch { /* usdz missing — proceed */ }
  }

  console.log(`  convert ${baseName}`);
  if (opts.dryRun) { console.log("    (dry-run, skipping)"); return; }

  // GLTFLoader expects ArrayBuffer for .glb
  const glbBuffer = await fs.readFile(glbPath);
  const arrayBuf  = glbBuffer.buffer.slice(glbBuffer.byteOffset, glbBuffer.byteOffset + glbBuffer.byteLength);

  const loader = new GLTFLoader();
  // Many of our GLBs use EXT_meshopt_compression via optimize-glb.ts pipeline.
  loader.setMeshoptDecoder(MeshoptDecoder as unknown as Parameters<typeof loader.setMeshoptDecoder>[0]);
  const gltf = await new Promise<{ scene: THREE.Object3D }>((resolve, reject) => {
    loader.parse(arrayBuf as ArrayBuffer, "", resolve, reject);
  });

  const exporter = new USDZExporter();
  // USDZExporter#parseAsync returns Promise<Uint8Array>
  // Note: textures use the embedded GLB images — already loaded by GLTFLoader.
  const usdzBytes = await exporter.parseAsync(gltf.scene);

  await fs.writeFile(usdzPath, usdzBytes);
  const kbIn  = Math.round(glbBuffer.byteLength / 1024);
  const kbOut = Math.round(usdzBytes.byteLength / 1024);
  console.log(`    ${kbIn} KB GLB → ${kbOut} KB USDZ`);
}

async function findAllGlbs(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await findAllGlbs(p));
    else if (e.isFile() && /\.glb$/i.test(e.name)) out.push(p);
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const opts: ConvertOpts = {
    force:  args.includes("--force"),
    dryRun: args.includes("--dry-run"),
  };
  const targets = args.filter(a => !a.startsWith("--"));

  let files: string[];
  if (targets.length > 0) {
    files = targets.map(t => path.resolve(ROOT, t));
  } else {
    const modelsDir = path.join(ROOT, "public", "models");
    files = await findAllGlbs(modelsDir);
  }

  console.log(`GLB → USDZ: ${files.length} file(s)${opts.dryRun ? " (dry-run)" : ""}${opts.force ? " (force)" : ""}`);
  let okCount = 0, failCount = 0;
  for (const file of files) {
    try {
      await convertOne(file, opts);
      okCount++;
    } catch (err) {
      failCount++;
      console.error(`  FAIL ${path.basename(file)}: ${(err as Error).message}`);
    }
  }
  console.log(`Done: ${okCount} ok, ${failCount} failed`);
  if (failCount > 0) process.exit(1);
}

main().catch(err => { console.error(err); process.exit(1); });
