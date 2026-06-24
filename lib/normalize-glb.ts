/**
 * normalize-glb — приводит GLB-файлы продавцов к формату, который открывает
 * Google Scene Viewer (Android) и Apple Quick Look (iOS).
 *
 * Проблема (подтверждена на реальных моделях ardesign.by): продавцы грузят
 * модели из Blender/Sketchfab/Meshy с расширениями, которые Scene Viewer НЕ
 * рендерит → белый экран в AR. Диагностика показала на «Кресле»:
 *   extensionsUsed: EXT_texture_webp, KHR_materials_sheen,
 *                   KHR_materials_variants, KHR_mesh_quantization,
 *                   KHR_texture_transform
 *   8 текстур в формате image/webp
 * А рабочая дверь — обычный PNG, без расширений.
 *
 * Главные «убийцы» AR:
 *   1. EXT_texture_webp — Scene Viewer не декодирует webp-текстуры → белый
 *      экран. Конвертируем все текстуры в PNG через sharp.
 *   2. KHR_mesh_quantization (required) — упакованные атрибуты; часть старых
 *      Scene Viewer спотыкается. dequantize() распаковывает обратно в float.
 *   3. KHR_draco_mesh_compression / EXT_meshopt_compression — geometry
 *      compression, Scene Viewer не поддерживает с 2023. Декодеры читают,
 *      затем убираем расширение → uncompressed.
 *
 * Всё через @gltf-transform + sharp (оба уже в зависимостях). Fault-tolerant:
 * при любой ошибке возвращает оригинал, чтобы не блокировать загрузку.
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { textureCompress, dequantize } from "@gltf-transform/functions";
// sharp ships .d.ts за package.json "exports" — резолвится по-разному
// local/CI под bundler moduleResolution. @ts-ignore как в lib/og-card.ts.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — sharp types behind exports map
import sharpDefault from "sharp";

const sharp = sharpDefault as unknown as Parameters<typeof textureCompress>[0]["encoder"];

interface NormalizeResult {
  buffer: Uint8Array;
  changed: boolean;
  /** Что именно поправили (для лога). */
  fixed: string[];
  originalSize: number;
  finalSize: number;
}

// Расширения, из-за которых Scene Viewer показывает белый экран.
const AR_BREAKERS = [
  "EXT_texture_webp",
  "KHR_mesh_quantization",
  "KHR_draco_mesh_compression",
  "EXT_meshopt_compression",
];

let cachedIO: NodeIO | null = null;

async function getIO(): Promise<NodeIO> {
  if (cachedIO) return cachedIO;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  try {
    // @ts-expect-error — draco3dgltf без встроенных типов
    const draco3d = await import("draco3dgltf");
    io.registerDependencies({ "draco3d.decoder": await draco3d.createDecoderModule() });
  } catch (e) {
    console.warn("[normalize-glb] draco decoder skip:", (e as Error).message);
  }
  try {
    const { MeshoptDecoder } = await import("meshoptimizer") as unknown as {
      MeshoptDecoder: { ready: Promise<unknown> };
    };
    await MeshoptDecoder.ready;
    io.registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  } catch (e) {
    console.warn("[normalize-glb] meshopt decoder skip:", (e as Error).message);
  }
  cachedIO = io;
  return io;
}

/**
 * Прочитать GLB, привести к Scene-Viewer-совместимому виду:
 *   - webp/ktx2 текстуры → PNG (через sharp)
 *   - снять mesh-quantization
 *   - снять draco/meshopt-компрессию
 * Если ничего из перечисленного нет — возвращает оригинал без перезаписи.
 */
export async function normalizeGlb(input: Uint8Array | Buffer): Promise<NormalizeResult> {
  const buf = input instanceof Buffer ? new Uint8Array(input) : input;
  const result: NormalizeResult = {
    buffer: buf, changed: false, fixed: [],
    originalSize: buf.length, finalSize: buf.length,
  };

  // Быстрая проверка JSON-чанка: есть ли проблемные расширения?
  // Дополнительно: большой файл (>8МБ) тоже обрабатываем — сжимаем текстуры,
  // иначе Scene Viewer/model-viewer не вытягивают 29МБ → «ошибка загрузки
  // объекта» (фидбек: кресло 29МБ). Авто-уменьшение размера, как просили.
  const LARGE_BYTES = 8 * 1024 * 1024;
  const isLarge = buf.length > LARGE_BYTES;
  let hasBreaker = false;
  try {
    const jsonChunkLen = new DataView(buf.buffer, buf.byteOffset).getUint32(12, true);
    const json = JSON.parse(Buffer.from(buf.buffer, buf.byteOffset + 20, jsonChunkLen).toString("utf-8")) as {
      extensionsUsed?: string[]; extensionsRequired?: string[];
    };
    const exts = new Set([...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])]);
    hasBreaker = AR_BREAKERS.some(e => exts.has(e));
    if (!hasBreaker && !isLarge) return result; // чистый и лёгкий GLB — пропускаем
  } catch { /* битый header — пусть NodeIO решает */ }

  try {
    const io = await getIO();
    const doc = await io.readBinary(buf);
    const root = doc.getRoot();

    // Считаем геометрию ДО обработки — для гарда (если transform потеряет
    // вершины/примитивы, откатимся на оригинал, чтобы не отдать «модель из
    // одной тени» в AR).
    const geomBefore = countGeometry(root);

    // 1) Текстуры: webp/ktx2 → PNG И/ИЛИ ресайз до 2048 для тяжёлых моделей.
    //    textureCompress с resize режет 4К-текстуры (главная причина 20-30МБ)
    //    до 2048 → размер падает в 3-8 раз. JPEG для не-alpha экономит ещё.
    //    Всё это Scene-Viewer-совместимо (png/jpeg, не webp/ktx2).
    const usedBefore = root.listExtensionsUsed().map(e => e.extensionName);
    const hasWebp = usedBefore.includes("EXT_texture_webp") || usedBefore.includes("KHR_texture_basisu");
    if (hasWebp || isLarge) {
      await doc.transform(textureCompress({
        encoder: sharp,
        targetFormat: "png",            // Scene Viewer ест png; webp/ktx2 уходят
        resize: [2048, 2048],           // даунскейл (НЕ апскейлит мелкие)
      }));
      result.fixed.push(hasWebp ? "webp→png+resize2k" : "resize2k");
    }

    // 2) Снять mesh-quantization (распаковать атрибуты в float32).
    if (usedBefore.includes("KHR_mesh_quantization")) {
      await doc.transform(dequantize());
      result.fixed.push("dequantize");
    }

    // 3) Снять geometry-компрессию (геометрия уже декодирована при readBinary,
    //    нужно лишь убрать использование расширения перед записью).
    for (const ext of root.listExtensionsUsed()) {
      const name = ext.extensionName;
      if (name === "KHR_draco_mesh_compression" || name === "EXT_meshopt_compression") {
        ext.dispose();
        result.fixed.push(name === "KHR_draco_mesh_compression" ? "draco-decode" : "meshopt-decode");
      }
    }

    if (result.fixed.length === 0) return result; // нечего было править

    // ГАРД ГЕОМЕТРИИ: если после обработки вершин/примитивов стало меньше —
    // что-то пошло не так, отдаём ОРИГИНАЛ (лучше webp-модель, которая хотя
    // бы корректна, чем «модель из тени»). Покрывает неизвестные edge-cases
    // на сложных моделях (sheen/variants/...).
    const geomAfter = countGeometry(root);
    if (geomAfter.vertices < geomBefore.vertices || geomAfter.primitives < geomBefore.primitives) {
      console.error(`[normalize-glb] ГАРД: геометрия потеряна (${geomBefore.vertices}→${geomAfter.vertices} верш, ${geomBefore.primitives}→${geomAfter.primitives} прим) — откат на оригинал`);
      return { ...result, buffer: buf, changed: false, fixed: [], finalSize: buf.length };
    }

    const out = await io.writeBinary(doc);
    result.buffer = out;
    result.changed = true;
    result.finalSize = out.length;
    console.log(`[normalize-glb] fixed [${result.fixed.join(", ")}] (${result.originalSize}b → ${result.finalSize}b, верш ${geomBefore.vertices}→${geomAfter.vertices})`);
    return result;
  } catch (e) {
    console.error(`[normalize-glb] failed, returning original: ${(e as Error).message}`);
    return result;
  }
}

/** Суммарное число вершин и примитивов во всех мешах — для гарда геометрии. */
function countGeometry(root: import("@gltf-transform/core").Root): { vertices: number; primitives: number } {
  let vertices = 0, primitives = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      primitives++;
      vertices += prim.getAttribute("POSITION")?.getCount() ?? 0;
    }
  }
  return { vertices, primitives };
}
