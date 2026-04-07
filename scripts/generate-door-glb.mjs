// Generate a box-door GLB mesh for AR testing (Node.js compatible)
// Writes raw GLB binary — no browser APIs needed

import { writeFileSync } from 'fs';

// Door dimensions in meters (real scale for AR)
const W = 0.9, H = 2.05, D = 0.04;

function buildBoxVertices(w, h, d, ox = 0, oy = 0, oz = 0) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  // 6 faces × 4 verts = 24 vertices (with normals)
  const positions = [];
  const normals = [];
  const indices = [];
  const base = 0;

  const faces = [
    // [axis, sign, u, v, w]
    { n: [0, 0, 1],  verts: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]] },     // front
    { n: [0, 0, -1], verts: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]] },  // back
    { n: [0, 1, 0],  verts: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]] },      // top
    { n: [0, -1, 0], verts: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]] },  // bottom
    { n: [1, 0, 0],  verts: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]] },      // right
    { n: [-1, 0, 0], verts: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] },  // left
  ];

  faces.forEach((face, fi) => {
    const bi = fi * 4;
    face.verts.forEach(v => {
      positions.push(v[0] + ox, v[1] + oy, v[2] + oz);
      normals.push(...face.n);
    });
    indices.push(bi, bi + 1, bi + 2, bi, bi + 2, bi + 3);
  });

  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices) };
}

function mergeMeshes(meshes) {
  let totalPos = 0, totalIdx = 0;
  meshes.forEach(m => { totalPos += m.positions.length; totalIdx += m.indices.length; });

  const positions = new Float32Array(totalPos);
  const normals = new Float32Array(totalPos);
  const indices = new Uint16Array(totalIdx);

  let posOff = 0, idxOff = 0, vertOff = 0;
  meshes.forEach(m => {
    positions.set(m.positions, posOff);
    normals.set(m.normals, posOff);
    const shifted = new Uint16Array(m.indices.length);
    for (let i = 0; i < m.indices.length; i++) shifted[i] = m.indices[i] + vertOff;
    indices.set(shifted, idxOff);
    posOff += m.positions.length;
    idxOff += m.indices.length;
    vertOff += m.positions.length / 3;
  });

  return { positions, normals, indices };
}

// Build door parts
const FRAME = 0.06;
const panel = buildBoxVertices(W, H, D, 0, H / 2, 0);
const frameL = buildBoxVertices(FRAME, H + FRAME, D + 0.02, -W / 2 - FRAME / 2, H / 2, 0);
const frameR = buildBoxVertices(FRAME, H + FRAME, D + 0.02, W / 2 + FRAME / 2, H / 2, 0);
const frameT = buildBoxVertices(W + FRAME * 2, FRAME, D + 0.02, 0, H + FRAME / 2, 0);
const handle = buildBoxVertices(0.03, 0.12, 0.03, W / 2 - 0.08, H / 2, D / 2 + 0.02);

const mesh = mergeMeshes([panel, frameL, frameR, frameT, handle]);

// Compute bounding box
let minX = Infinity, minY = Infinity, minZ = Infinity;
let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
for (let i = 0; i < mesh.positions.length; i += 3) {
  minX = Math.min(minX, mesh.positions[i]);
  minY = Math.min(minY, mesh.positions[i + 1]);
  minZ = Math.min(minZ, mesh.positions[i + 2]);
  maxX = Math.max(maxX, mesh.positions[i]);
  maxY = Math.max(maxY, mesh.positions[i + 1]);
  maxZ = Math.max(maxZ, mesh.positions[i + 2]);
}

// Build GLB
const posBytes = Buffer.from(mesh.positions.buffer);
const normBytes = Buffer.from(mesh.normals.buffer);
const idxBytes = Buffer.from(mesh.indices.buffer);

const vertCount = mesh.positions.length / 3;
const idxCount = mesh.indices.length;

// Align buffers to 4 bytes
const binData = Buffer.concat([idxBytes, posBytes, normBytes]);
const padLen = (4 - (binData.length % 4)) % 4;
const binPadded = Buffer.concat([binData, Buffer.alloc(padLen)]);

const idxByteOff = 0;
const posByteOff = idxBytes.length;
const normByteOff = idxBytes.length + posBytes.length;

const gltf = {
  asset: { version: '2.0', generator: 'DesignAR door generator' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'Door' }],
  meshes: [{
    primitives: [{
      attributes: { POSITION: 1, NORMAL: 2 },
      indices: 0,
      material: 0,
    }],
  }],
  materials: [{
    name: 'DoorWood',
    pbrMetallicRoughness: {
      baseColorFactor: [0.55, 0.44, 0.28, 1.0],
      metallicFactor: 0.0,
      roughnessFactor: 0.7,
    },
  }],
  accessors: [
    { bufferView: 0, componentType: 5123, count: idxCount, type: 'SCALAR', max: [vertCount - 1], min: [0] },
    { bufferView: 1, componentType: 5126, count: vertCount, type: 'VEC3', max: [maxX, maxY, maxZ], min: [minX, minY, minZ] },
    { bufferView: 2, componentType: 5126, count: vertCount, type: 'VEC3', max: [1, 1, 1], min: [-1, -1, -1] },
  ],
  bufferViews: [
    { buffer: 0, byteOffset: idxByteOff, byteLength: idxBytes.length, target: 34963 },
    { buffer: 0, byteOffset: posByteOff, byteLength: posBytes.length, target: 34962 },
    { buffer: 0, byteOffset: normByteOff, byteLength: normBytes.length, target: 34962 },
  ],
  buffers: [{ byteLength: binPadded.length }],
};

const jsonStr = JSON.stringify(gltf);
const jsonPadLen = (4 - (jsonStr.length % 4)) % 4;
const jsonPadded = jsonStr + ' '.repeat(jsonPadLen);
const jsonBuf = Buffer.from(jsonPadded, 'utf8');

// GLB header: magic + version + total length
// JSON chunk: length + type(JSON) + data
// BIN chunk: length + type(BIN) + data
const totalLen = 12 + 8 + jsonBuf.length + 8 + binPadded.length;
const glb = Buffer.alloc(totalLen);

let off = 0;
glb.writeUInt32LE(0x46546C67, off); off += 4; // magic 'glTF'
glb.writeUInt32LE(2, off);          off += 4; // version
glb.writeUInt32LE(totalLen, off);   off += 4; // total

glb.writeUInt32LE(jsonBuf.length, off); off += 4; // json chunk length
glb.writeUInt32LE(0x4E4F534A, off);    off += 4; // type 'JSON'
jsonBuf.copy(glb, off);                off += jsonBuf.length;

glb.writeUInt32LE(binPadded.length, off); off += 4; // bin chunk length
glb.writeUInt32LE(0x004E4942, off);       off += 4; // type 'BIN\0'
binPadded.copy(glb, off);

writeFileSync('public/models/box-door.glb', glb);
console.log(`Created box-door.glb (${glb.length} bytes, ${vertCount} verts, ${idxCount / 3} tris)`);
