/**
 * normalize-glb — приводит GLB-файлы продавцов к формату, который открывает
 * Scene Viewer (Android) и Quick Look (iOS).
 *
 * Проблема: продавцы загружают модели из Blender/Sketchfab/Meshy с сжатием
 * KHR_draco_mesh_compression / EXT_meshopt_compression / KHR_texture_basisu
 * (KTX2). Scene Viewer ЭТИ расширения НЕ поддерживает с 2023 — белый экран
 * в AR при попытке открыть. Дверь 20КБ или диван 500КБ — почти наверняка
 * DRACO-сжатие (без него геометрия была бы 200КБ–5МБ).
 *
 * Решение: на сервере декодируем DRACO/meshopt через @gltf-transform с
 * официальными decoder'ами (draco3dgltf, meshoptimizer), затем пишем GLB
 * БЕЗ компрессии. Размер растёт в 3-8 раз, но это в пределах допустимого:
 * Scene Viewer лимит 50МБ, типичный «расжатый» товар 1-5МБ.
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRDracoMeshCompression, EXTMeshoptCompression } from "@gltf-transform/extensions";

interface NormalizeResult {
  buffer: Uint8Array;
  changed: boolean;
  decoded: string[];
  originalSize: number;
  finalSize: number;
}

let cachedIO: NodeIO | null = null;

async function getIO(): Promise<NodeIO> {
  if (cachedIO) return cachedIO;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  // DRACO decoder — официальный от Khronos, чистый JS (WASM внутри но без
  // нативной сборки). Загружаем лениво один раз на процесс.
  try {
    // draco3dgltf не имеет .d.ts типов — eval-import чтобы tsc не ругался;
    // на runtime это обычный dynamic import. Альтернатива — глобальный
    // .d.ts shim, но это перебор ради одного места.
    // @ts-expect-error — нет встроенных типов
    const draco3d = await import("draco3dgltf");
    const decoder = await draco3d.createDecoderModule();
    io.registerDependencies({ "draco3d.decoder": decoder });
  } catch (e) {
    console.warn("[normalize-glb] draco decoder не загружен:", (e as Error).message);
  }
  // Meshopt decoder — встроен в meshoptimizer (уже в зависимостях).
  try {
    const { MeshoptDecoder } = await import("meshoptimizer") as unknown as {
      MeshoptDecoder: { ready: Promise<unknown> };
    };
    await MeshoptDecoder.ready;
    io.registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  } catch (e) {
    console.warn("[normalize-glb] meshopt decoder не загружен:", (e as Error).message);
  }
  cachedIO = io;
  return io;
}

/**
 * Прочитать GLB, распаковать DRACO/meshopt-меши, удалить расширения из
 * extensionsRequired, перезаписать обычным GLB. Если расширений нет —
 * возвращает оригинал без перезаписи (быстро).
 *
 * При любой ошибке — возвращает оригинальный буфер (не блокируем загрузку).
 */
export async function normalizeGlb(input: Uint8Array | Buffer): Promise<NormalizeResult> {
  const buf = input instanceof Buffer ? new Uint8Array(input) : input;
  const result: NormalizeResult = {
    buffer: buf,
    changed: false,
    decoded: [],
    originalSize: buf.length,
    finalSize: buf.length,
  };

  // Быстрая проверка: парсим JSON-чанк GLB и смотрим extensionsRequired/Used.
  // Если нет проблемных — пропускаем дорогой decode-encode цикл.
  try {
    const jsonChunkLen = new DataView(buf.buffer, buf.byteOffset).getUint32(12, true);
    const json = JSON.parse(Buffer.from(buf.buffer, buf.byteOffset + 20, jsonChunkLen).toString("utf-8")) as {
      extensionsUsed?: string[]; extensionsRequired?: string[];
    };
    const exts = new Set([...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])]);
    const PROBLEMATIC = ["KHR_draco_mesh_compression", "EXT_meshopt_compression"];
    const needsDecode = PROBLEMATIC.some(e => exts.has(e));
    if (!needsDecode) return result;
  } catch { /* битый header — пусть NodeIO решает */ }

  try {
    const io = await getIO();
    const doc = await io.readBinary(buf);

    // Найти и удалить компрессионные расширения. После прочтения через
    // правильные decoder'ы геометрия УЖЕ распакована в Accessor'ах документа.
    // Нужно только убрать использование расширений, чтобы writeBinary не
    // пытался их применить заново.
    const root = doc.getRoot();
    const extensions = root.listExtensionsUsed();
    for (const ext of extensions) {
      const name = ext.extensionName;
      if (name === "KHR_draco_mesh_compression" || name === "EXT_meshopt_compression") {
        result.decoded.push(name);
        ext.dispose();
      }
    }

    // writeBinary без compression-extensions = обычный uncompressed GLB.
    // Scene Viewer и Quick Look такой открывают.
    const out = await io.writeBinary(doc);
    result.buffer = out;
    result.changed = true;
    result.finalSize = out.length;
    console.log(`[normalize-glb] decoded ${result.decoded.join(",")} (${result.originalSize}b → ${result.finalSize}b)`);
    return result;
  } catch (e) {
    console.error(`[normalize-glb] decode failed, returning original: ${(e as Error).message}`);
    return result;
  }
}

// Suppress unused-export warning during incremental adoption
void KHRDracoMeshCompression;
void EXTMeshoptCompression;
