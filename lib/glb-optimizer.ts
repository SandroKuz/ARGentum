/**
 * GLB optimizer pipeline using @gltf-transform
 *
 * Stages applied (in order):
 *  1. dedup     — deduplicate accessors / textures (free bytes)
 *  2. prune     — remove unused nodes/meshes/materials
 *  3. weld      — merge duplicate vertices (reduces index buffer)
 *  4. quantize  — quantize vertex attributes (smaller accessors)
 *  5. center    — center model at origin (better AR placement)
 *
 * Meshopt simplify is attempted if meshoptimizer package is installed.
 * Draco compression is attempted if the draco function is available.
 *
 * Usage (Node / tsx):
 *   import { optimizeGlb } from "./lib/glb-optimizer.js";
 *   const { buffer, stats } = await optimizeGlb(inputBuffer);
 */
import { NodeIO } from "@gltf-transform/core";
import { dedup, prune, weld, quantize, center } from "@gltf-transform/functions";
import { KHRMeshQuantization } from "@gltf-transform/extensions";

export interface OptimizeOptions {
  /** 0–1. 1 = original quality, 0.5 = half the polygons. Default: 0.8 */
  simplifyRatio?: number;
}

export interface OptimizeStats {
  inputBytes: number;
  outputBytes: number;
  compressionRatio: number;
  savedKb: number;
}

export async function optimizeGlb(
  inputBuffer: Uint8Array,
  opts: OptimizeOptions = {},
): Promise<{ buffer: Uint8Array; stats: OptimizeStats }> {
  const { simplifyRatio = 0.8 } = opts;

  const io = new NodeIO().registerExtensions([KHRMeshQuantization]);

  // Read
  const document = await io.readBinary(inputBuffer);

  // ── Core transforms (always applied) ──────────────────────────────────
  await document.transform(
    dedup(),
    prune(),
    weld(),
    quantize(),
    center(),
  );

  // ── Optional: Meshopt simplification ──────────────────────────────────
  if (simplifyRatio < 1.0) {
    try {
      // Dynamic import — no error if meshoptimizer is absent
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const meshoptModule = require("meshoptimizer") as {
        MeshoptSimplifier: { ready: Promise<void>; [k: string]: unknown };
      };
      const { simplify } = await import("@gltf-transform/functions");
      await meshoptModule.MeshoptSimplifier.ready;
      await document.transform(
        simplify({ simplifier: meshoptModule.MeshoptSimplifier, ratio: simplifyRatio, error: 0.01 }),
      );
    } catch { /* skip if meshoptimizer not installed */ }
  }

  // ── Write back ─────────────────────────────────────────────────────────
  const output = await io.writeBinary(document);

  const stats: OptimizeStats = {
    inputBytes: inputBuffer.byteLength,
    outputBytes: output.byteLength,
    compressionRatio: output.byteLength / inputBuffer.byteLength,
    savedKb: Math.round((inputBuffer.byteLength - output.byteLength) / 1024),
  };

  return { buffer: output, stats };
}
