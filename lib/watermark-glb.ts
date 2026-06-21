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
// Размер плашки берётся как доля от ширины модели (адаптивно), но в пределах
// от 8 до 40 см — чтобы и на маленьком декоре, и на большой двери смотрелось
// уместно.
const PLANE_W_RATIO = 0.35;  // 35% ширины bounding box
const PLANE_W_MIN_M = 0.08;
const PLANE_W_MAX_M = 0.40;
const PLANE_ASPECT  = 5;     // ширина : высота
const TOP_OFFSET_M  = 0.003; // микро-смещение НАД моделью, чтобы не z-fight'илось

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
    // Плашка ВНУТРИ нижней грани bounding box модели (на 5% выше пола модели),
    // адаптивная по размеру. Раньше была НИЖЕ minY → в AR висела «в воздухе»
    // под моделью (фидбек). Теперь лежит на основании модели (на полу комнаты
    // под товаром, если модель поставлена на пол — корректно «на полу»).
    const modelWidthM  = maxX - minX;
    const modelDepthM  = maxZ - minZ;
    const modelHeightM = maxY - minY;
    const planeW = Math.min(PLANE_W_MAX_M, Math.max(PLANE_W_MIN_M, modelWidthM * PLANE_W_RATIO));
    const planeH = planeW / PLANE_ASPECT;
    const y = minY + TOP_OFFSET_M;  // НА основании модели (НЕ под полом)
    // Z-смещение: чуть «вперёд» от центра, чтобы плашка торчала из-под товара
    // и читалась с обычного ракурса (не пряталась за моделью).
    const zOffset = modelDepthM * 0.55;

    // 4 вершины плашки (XZ-плоскость, лежит горизонтально).
    const hw = planeW / 2, hh = planeH / 2;
    const cz = centerZ + zOffset;
    const positions = new Float32Array([
      centerX - hw, y, cz + hh,  // bl
      centerX + hw, y, cz + hh,  // br
      centerX + hw, y, cz - hh,  // tr
      centerX - hw, y, cz - hh,  // tl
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

    return await io.writeBinary(doc);
  } catch (err) {
    console.error("[watermark-glb] skip due to error:", (err as Error).message);
    return inputBuffer instanceof Buffer ? new Uint8Array(inputBuffer) : inputBuffer;
  }
}
