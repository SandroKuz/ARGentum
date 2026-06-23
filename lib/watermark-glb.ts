/**
 * watermark-glb — добавляет в GLB небольшой текстурированный плейн с
 * логотипом «ARdesign» у основания модели. Видно и в AR (Scene Viewer / Quick
 * Look), и на любом скриншоте — защита бренда вирально-расшариваемых сцен.
 *
 * Дешёвый и безопасный подход: один plane-mesh (2 треугольника, 1 текстура),
 * добавляется отдельным узлом в существующую сцену GLB. Геометрию исходной
 * модели не трогаем — пользовательский UV/материал не пострадает.
 */
import { NodeIO, Accessor, Material } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { readFile } from "fs/promises";
import path from "path";

const WATERMARK_PATH = path.resolve("public/watermark.png");
// Размер плашки: ВНУТРИ нижней грани bounding-box модели (как «наклейка»
// у подножия — см. эскиз пользователя). НЕ выходит за пределы footprint'а,
// чтобы Scene Viewer не «поднимал» модель в воздух (раньше zOffset делал
// плашку дальше от модели → AR-движок считал bounding-box больше → модель
// парила над полом на 50см+).
const PLANE_W_FRAC = 0.6;     // 60% от меньшей стороны (W или D)
const PLANE_W_MIN_M = 0.04;
const PLANE_W_MAX_M = 0.30;
const PLANE_ASPECT  = 5;      // ширина : высота (узкий шильдик)
const TOP_OFFSET_M  = 0.0015; // 1.5 мм над минимальным Y (анти z-fighting)

let cachedWatermark: Buffer | null = null;
async function loadWatermark(): Promise<Buffer> {
  if (cachedWatermark) return cachedWatermark;
  cachedWatermark = await readFile(WATERMARK_PATH);
  return cachedWatermark;
}

/**
 * Добавляет водяной знак ARdesign к GLB-буферу. Возвращает изменённый буфер.
 * При любой ошибке (например, watermark.png не найден) — возвращает исходник:
 * watermark = nice-to-have, не должен ломать загрузку моделей.
 */
export async function watermarkGlb(inputBuffer: Uint8Array | Buffer): Promise<Uint8Array> {
  try {
    // Регистрируем ВСЕ известные расширения (KHR_*, EXT_texture_webp,
    // EXT_meshopt_compression и т.д.). Иначе reader падает с
    // «Missing required extension EXT_texture_webp» на современных GLB.
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
    const doc = await io.readBinary(inputBuffer instanceof Buffer ? new Uint8Array(inputBuffer) : inputBuffer);
    const root = doc.getRoot();
    const scene = root.listScenes()[0] ?? doc.createScene();

    // Считаем bounding-box, чтобы поставить плашку у основания модели.
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute("POSITION");
        if (!pos) continue;
        const arr = pos.getArray() as Float32Array | undefined;
        if (!arr) continue;
        for (let i = 0; i < arr.length; i += 3) {
          if (arr[i]     < minX) minX = arr[i];     if (arr[i]     > maxX) maxX = arr[i];
          if (arr[i + 1] < minY) minY = arr[i + 1]; if (arr[i + 1] > maxY) maxY = arr[i + 1];
          if (arr[i + 2] < minZ) minZ = arr[i + 2]; if (arr[i + 2] > maxZ) maxZ = arr[i + 2];
        }
      }
    }
    if (!Number.isFinite(minY)) return inputBuffer; // пустая модель — выходим

    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    const modelWidthM  = maxX - minX;
    const modelDepthM  = maxZ - minZ;
    const modelHeightM = maxY - minY;
    // Плашка ВПИСАНА в footprint модели (60% от МЕНЬШЕЙ из W/D), без z-offset.
    // Раньше z-offset = depth*0.55 — для дверей (где Z часто = высота, а не
    // глубина) плашка улетала на метр от модели → Scene Viewer считал bbox
    // больше → дверь висела над полом (см. скрин пользователя). Теперь плашка
    // ВНУТРИ нижней грани bbox: AR-движок не «расширяет» модель, она стоит
    // ровно на полу, шильдик у основания.
    const footprintMin = Math.min(modelWidthM, modelDepthM);
    const planeW = Math.min(PLANE_W_MAX_M, Math.max(PLANE_W_MIN_M, footprintMin * PLANE_W_FRAC));
    const planeH = planeW / PLANE_ASPECT;
    const y = minY + TOP_OFFSET_M;

    // 4 вершины плашки (XZ-плоскость, лежит горизонтально, в центре footprint'а).
    const hw = planeW / 2, hh = planeH / 2;
    const positions = new Float32Array([
      centerX - hw, y, centerZ + hh,  // bl
      centerX + hw, y, centerZ + hh,  // br
      centerX + hw, y, centerZ - hh,  // tr
      centerX - hw, y, centerZ - hh,  // tl
    ]);
    const indices  = new Uint16Array([0, 1, 2, 0, 2, 3]);
    const uvs      = new Float32Array([0, 1,  1, 1,  1, 0,  0, 0]);
    const normals  = new Float32Array([0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0]);
    void modelHeightM; // зарезервировано для future per-model dim-watermark

    const posAccessor = doc.createAccessor()
      .setType(Accessor.Type.VEC3).setArray(positions);
    const uvAccessor  = doc.createAccessor()
      .setType(Accessor.Type.VEC2).setArray(uvs);
    const normAccessor = doc.createAccessor()
      .setType(Accessor.Type.VEC3).setArray(normals);
    const idxAccessor = doc.createAccessor()
      .setType(Accessor.Type.SCALAR).setArray(indices);

    const watermarkPng = await loadWatermark();
    const texture = doc.createTexture("ardesign-watermark")
      .setImage(new Uint8Array(watermarkPng))
      .setMimeType("image/png");

    const material = doc.createMaterial("ardesign-watermark-mat")
      .setBaseColorTexture(texture)
      .setAlphaMode("BLEND")
      .setDoubleSided(true)
      .setRoughnessFactor(1)
      .setMetallicFactor(0);

    const prim = doc.createPrimitive()
      .setAttribute("POSITION", posAccessor)
      .setAttribute("TEXCOORD_0", uvAccessor)
      .setAttribute("NORMAL", normAccessor)
      .setIndices(idxAccessor)
      .setMaterial(material as Material);

    const mesh = doc.createMesh("ardesign-watermark").addPrimitive(prim);
    const node = doc.createNode("ardesign-watermark-node").setMesh(mesh);
    scene.addChild(node);

    const output = await io.writeBinary(doc);

    // ВАЛИДАЦИЯ: пытаемся прочитать получившийся GLB обратно. У сложных
    // моделей (диваны/кресла с rigging'ом / morph-targets / KTX2-текстурами)
    // gltf-transform может молча сгенерировать GLB, который Scene Viewer
    // не открывает (белый экран в AR). Если re-read падает — возвращаем
    // ОРИГИНАЛ. Лучше товар без логотипа, чем нерабочий AR.
    try {
      const verifyIO = new NodeIO().registerExtensions(ALL_EXTENSIONS);
      const reread = await verifyIO.readBinary(output);
      if (reread.getRoot().listMeshes().length === 0) {
        throw new Error("re-read produced 0 meshes");
      }
    } catch (verr) {
      console.error(`[watermark-glb] output failed validation, reverting to original: ${(verr as Error).message}`);
      return inputBuffer instanceof Buffer ? new Uint8Array(inputBuffer) : inputBuffer;
    }

    return output;
  } catch (err) {
    console.error("[watermark-glb] skip due to error:", (err as Error).message);
    return inputBuffer instanceof Buffer ? new Uint8Array(inputBuffer) : inputBuffer;
  }
}
