/**
 * «Фасад → 3D»: GLB плоского товара (дверь, зеркало, панель, картина, ворота)
 * из ОДНОГО фото фасада + реальных Ш×В×Г. Без Meshy и внешних сервисов.
 *
 * Геометрия — параллелепипед в метрах (glTF), низ на полу (y = 0), центр по X/Z:
 *   фасад (+Z)  — фото;
 *   тыл  (−Z)   — то же фото, физически зеркально (ручка остаётся с той же стороны);
 *   торцы       — средний цвет изделия, слегка темнее.
 *
 * Безопасность / приватность:
 *   - фото декодирует sharp с лимитом пикселей (защита от «decompression bomb»);
 *   - на выходе только перекодированный JPEG: EXIF (в т.ч. GPS мастерской
 *     продавца) и любые «полиглот»-хвосты исходного файла не сохраняются.
 */
import { Document, NodeIO } from "@gltf-transform/core";
import sharp from "sharp";

export interface FlatDims { width_mm: number; height_mm: number; depth_mm: number }

export interface FlatResult {
  glb: Uint8Array;
  /** Очищенное фото (обрезан фон, без EXIF) — годится как обложка карточки. */
  photo: Buffer;
  trimmed: boolean;
  /** Ширина/высота очищенного фото — для проверки «размеры vs снимок». */
  aspect: number;
}

const MAX_INPUT_PIXELS = 40_000_000; // ~40 Мп: любая камера телефона, но не «бомба»
const TEXTURE_MAX = 2048;            // Scene Viewer / Quick Look дружат с ≤2K

/** sRGB 0–255 → линейное 0–1 (glTF baseColorFactor — линейный). */
const toLinear = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export async function prepareFacadePhoto(input: Buffer, opts: { trim?: boolean } = {}): Promise<{ photo: Buffer; trimmed: boolean; avg: [number, number, number] }> {
  // rotate() без аргументов применяет EXIF-ориентацию (фото с телефона «на боку»).
  const base = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  const upright = await base.flatten({ background: "#ffffff" }).toBuffer();

  // Однотонный фон вокруг товара (стена, белый лист) — срезаем. Если срезать
  // нечего или срезано подозрительно много (>70% площади) — оставляем как есть.
  let img = upright;
  let trimmed = false;
  if (opts.trim !== false) try {
    const before = await sharp(upright).metadata();
    const cut = await sharp(upright).trim({ threshold: 18 }).toBuffer({ resolveWithObject: true });
    const areaBefore = (before.width ?? 1) * (before.height ?? 1);
    const areaAfter = cut.info.width * cut.info.height;
    if (areaAfter < areaBefore && areaAfter > areaBefore * 0.3) { img = cut.data; trimmed = true; }
  } catch { /* однотонное фото — trim бросает, работаем с оригиналом */ }

  const photo = await sharp(img)
    .resize(TEXTURE_MAX, TEXTURE_MAX, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();

  const { data } = await sharp(photo).resize(1, 1, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  return { photo, trimmed, avg: [data[0], data[1], data[2]] };
}

type V3 = [number, number, number];

export async function buildFlatGlb(input: Buffer, dims: FlatDims): Promise<FlatResult> {
  const { photo, trimmed, avg } = await prepareFacadePhoto(input, { trim: true });

  const w = dims.width_mm / 1000, h = dims.height_mm / 1000, d = dims.depth_mm / 1000;
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;

  const doc = new Document();
  const buffer = doc.createBuffer();
  const texture = doc.createTexture("facade").setImage(new Uint8Array(photo)).setMimeType("image/jpeg");
  const facade = doc.createMaterial("facade")
    .setBaseColorTexture(texture)
    .setRoughnessFactor(0.55).setMetallicFactor(0);
  const edge = doc.createMaterial("edge")
    .setBaseColorFactor([toLinear(avg[0] * 0.82), toLinear(avg[1] * 0.82), toLinear(avg[2] * 0.82), 1])
    .setRoughnessFactor(0.7).setMetallicFactor(0);

  // Квад → два треугольника; порядок обхода выбираем по нормали (CCW снаружи).
  const quad = (p: [V3, V3, V3, V3], n: V3, uv: [number, number][], material: typeof facade) => {
    const [a, b, c] = p;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ccw = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] > 0;
    const idx = ccw ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const prim = doc.createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(p.flat())).setBuffer(buffer))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array([...n, ...n, ...n, ...n])).setBuffer(buffer))
      .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uv.flat())).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(idx)).setBuffer(buffer))
      .setMaterial(material);
    return prim;
  };

  const zeroUv: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const mesh = doc.createMesh("product");
  // glTF UV: v = 0 — верх картинки.
  mesh.addPrimitive(quad([[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], [0, 0, 1], [[0, 1], [1, 1], [1, 0], [0, 0]], facade));
  mesh.addPrimitive(quad([[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], [0, 0, -1], [[0, 1], [1, 1], [1, 0], [0, 0]], facade));
  mesh.addPrimitive(quad([[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]], [1, 0, 0], zeroUv, edge));
  mesh.addPrimitive(quad([[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], [-1, 0, 0], zeroUv, edge));
  mesh.addPrimitive(quad([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, 1, 0], zeroUv, edge));
  mesh.addPrimitive(quad([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [0, -1, 0], zeroUv, edge));

  const node = doc.createNode("product").setMesh(mesh);
  doc.createScene("scene").addChild(node);
  doc.getRoot().getAsset().generator = "ARdesign facade-3d";

  const glb = await new NodeIO().writeBinary(doc);
  const m = await sharp(photo).metadata();
  return { glb, photo, trimmed, aspect: (m.width ?? 1) / (m.height ?? 1) };
}
