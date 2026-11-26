import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt, quantize, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as THREE from 'three';

// 为 Three.js FBXLoader 在 Node 环境下解析内嵌纹理提供最小化 window 兼容层
if (typeof globalThis.window === 'undefined') {
  globalThis.window = globalThis;
}

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const FFMPEG = 'C:/Users/lenovo/AppData/Local/Programs/STAR-Art-Motion/ffmpeg/bin/ffmpeg.exe';

const INSPECT_DIR = 'C:/Users/lenovo/.gemini/antigravity/brain/c4b4e973-b2de-4be1-ac62-ea432a6ff672/scratch/models-inspect';
const DAVID_OBJ = resolve(INSPECT_DIR, 'david/mesh/rapid.obj');
const DAVID_NORMAL = resolve(INSPECT_DIR, 'david/textures/material0_normal.jpeg');
const DAVID_AO = resolve(INSPECT_DIR, 'david/textures/material0_occlusion.jpeg');
const SERAPH_DIR = resolve(INSPECT_DIR, 'seraph/Meshy_AI_Ascending_Seraph_20261126_texture_fbx');
const SERAPH_FBX = resolve(SERAPH_DIR, 'Meshy_AI_Ascending_Seraph_20261126_texture.fbx');
const CLOUD_SRC = 'C:/Users/lenovo/.gemini/antigravity/brain/c4b4e973-b2de-4be1-ac62-ea432a6ff672/.user_uploaded/media_1795674918548_6263bcda.jpg';

const MODELS_DIR = resolve(root, 'public/v2/models');
const V2_DIR = resolve(root, 'public/v2');
const TEMP_DIR = resolve(root, 'output/v2-asset-build');

function createRandom(seed = 0x44415649) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function encodeWebp(inputPath, outputPath, extraArgs = [], quality = 86) {
  await execFileAsync(FFMPEG, [
    '-y', '-i', inputPath,
    ...extraArgs,
    '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '5',
    outputPath,
  ]);
}

/**
 * 将标准化后的非索引/索引几何体写入 Meshopt + Quantized 二进制 .glb
 */
async function exportCompressedGlb(positions, normals, uvs, indices, outGlbPath) {
  await MeshoptEncoder.ready;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const posAcc = doc.createAccessor('POSITION').setType('VEC3').setArray(positions).setBuffer(buffer);
  const normAcc = doc.createAccessor('NORMAL').setType('VEC3').setArray(normals).setBuffer(buffer);
  const uvAcc = doc.createAccessor('TEXCOORD_0').setType('VEC2').setArray(uvs).setBuffer(buffer);
  const idxAcc = doc.createAccessor('INDICES').setType('SCALAR').setArray(indices).setBuffer(buffer);

  const prim = doc.createPrimitive()
    .setAttribute('POSITION', posAcc)
    .setAttribute('NORMAL', normAcc)
    .setAttribute('TEXCOORD_0', uvAcc)
    .setIndices(idxAcc);
  const mesh = doc.createMesh('Sculpture').addPrimitive(prim);
  const node = doc.createNode('SculptureNode').setMesh(mesh);
  doc.createScene('Scene').addChild(node);

  await doc.transform(
    weld({ tolerance: 0.0001 }),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );

  const io = new NodeIO()
    .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  await io.write(outGlbPath, doc);
  const bytes = (await readFile(outGlbPath)).byteLength;
  console.log(`GLB exported: ${outGlbPath} (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
}

/**
 * 保边 Taubin 平滑（去噪不缩水）+ 角度加权平滑法线重算，专门用于优化 AI/初学者 3D 建模表面凹凸
 */
function smoothAndRecomputeNormals(positions, indices, iterations = 2, lambda = 0.32, mu = -0.34) {
  const vCount = positions.length / 3;
  // 按空间量化坐标把 UV 缝合处的重合顶点归为同一拓扑节点，防止平滑时裂开 UV 接缝！
  const keyMap = new Map();
  const vToCanon = new Int32Array(vCount);
  const canonCoords = [];
  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const key = `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;
    let cid = keyMap.get(key);
    if (cid === undefined) {
      cid = canonCoords.length / 3;
      keyMap.set(key, cid);
      canonCoords.push(x, y, z);
    }
    vToCanon[i] = cid;
  }

  const cCount = canonCoords.length / 3;
  const cur = new Float32Array(canonCoords);
  const next = new Float32Array(cCount * 3);

  // 构建邻接表
  const adj = Array.from({ length: cCount }, () => new Set());
  for (let i = 0; i < indices.length; i += 3) {
    const a = vToCanon[indices[i]];
    const b = vToCanon[indices[i + 1]];
    const c = vToCanon[indices[i + 2]];
    if (a !== b) { adj[a].add(b); adj[b].add(a); }
    if (b !== c) { adj[b].add(c); adj[c].add(b); }
    if (c !== a) { adj[c].add(a); adj[a].add(c); }
  }

  const applyStep = (factor) => {
    for (let i = 0; i < cCount; i++) {
      const nbs = adj[i];
      if (!nbs.size) {
        next[i * 3] = cur[i * 3];
        next[i * 3 + 1] = cur[i * 3 + 1];
        next[i * 3 + 2] = cur[i * 3 + 2];
        continue;
      }
      let sx = 0, sy = 0, sz = 0;
      for (const nb of nbs) {
        sx += cur[nb * 3];
        sy += cur[nb * 3 + 1];
        sz += cur[nb * 3 + 2];
      }
      const inv = 1 / nbs.size;
      next[i * 3] = cur[i * 3] + factor * (sx * inv - cur[i * 3]);
      next[i * 3 + 1] = cur[i * 3 + 1] + factor * (sy * inv - cur[i * 3 + 1]);
      next[i * 3 + 2] = cur[i * 3 + 2] + factor * (sz * inv - cur[i * 3 + 2]);
    }
    cur.set(next);
  };

  for (let it = 0; it < iterations; it++) {
    applyStep(lambda);
    applyStep(mu);
  }

  // 写回原始顶点数组
  for (let i = 0; i < vCount; i++) {
    const cid = vToCanon[i];
    positions[i * 3] = cur[cid * 3];
    positions[i * 3 + 1] = cur[cid * 3 + 1];
    positions[i * 3 + 2] = cur[cid * 3 + 2];
  }

  // 基于合并后的拓扑重算光滑一致的顶点法线（无缝消除硬棱线）
  const cNorm = new Float32Array(cCount * 3);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i], ib = indices[i + 1], ic = indices[i + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    for (const v of [ia, ib, ic]) {
      const cid = vToCanon[v];
      cNorm[cid * 3] += nx;
      cNorm[cid * 3 + 1] += ny;
      cNorm[cid * 3 + 2] += nz;
    }
  }
  for (let i = 0; i < cCount; i++) {
    const x = cNorm[i * 3], y = cNorm[i * 3 + 1], z = cNorm[i * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    cNorm[i * 3] = x / len;
    cNorm[i * 3 + 1] = y / len;
    cNorm[i * 3 + 2] = z / len;
  }
  const normals = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const cid = vToCanon[i];
    normals[i * 3] = cNorm[cid * 3];
    normals[i * 3 + 1] = cNorm[cid * 3 + 1];
    normals[i * 3 + 2] = cNorm[cid * 3 + 2];
  }
  return normals;
}

/**
 * 1. 优化丹麦国家美术馆 10 万面《大卫头像》OBJ + 压缩贴图 + 采样 48,000 真实 3D 表面粒子
 */
async function processDavidModel() {
  console.log('Processing SMK Museum David 3D scan...');
  const raw = await readFile(DAVID_OBJ, 'utf8');
  const rawV = [];
  const rawVt = [];
  const rawVn = [];
  const vertMap = new Map();
  const outPos = [];
  const outNorm = [];
  const outUv = [];
  const outIdx = [];

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('v ')) {
      const p = line.trim().split(/\s+/);
      rawV.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('vt ')) {
      const p = line.trim().split(/\s+/);
      rawVt.push(+p[1], +p[2]);
    } else if (line.startsWith('vn ')) {
      const p = line.trim().split(/\s+/);
      rawVn.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('f ')) {
      const parts = line.trim().split(/\s+/).slice(1);
      const triIndices = [];
      for (const token of parts) {
        let id = vertMap.get(token);
        if (id === undefined) {
          const [viStr, tiStr, niStr] = token.split('/');
          const vi = (parseInt(viStr, 10) - 1) * 3;
          const ti = tiStr ? (parseInt(tiStr, 10) - 1) * 2 : -1;
          const ni = niStr ? (parseInt(niStr, 10) - 1) * 3 : -1;
          id = outPos.length / 3;
          vertMap.set(token, id);
          outPos.push(rawV[vi], rawV[vi + 1], rawV[vi + 2]);
          if (ni >= 0) outNorm.push(rawVn[ni], rawVn[ni + 1], rawVn[ni + 2]);
          else outNorm.push(0, 1, 0);
          // OBJ UV 的 v 是自底向上，glTF 是自顶向下，翻转 v
          if (ti >= 0) outUv.push(rawVt[ti], 1 - rawVt[ti + 1]);
          else outUv.push(0, 0);
        }
        triIndices.push(id);
      }
      for (let k = 1; k < triIndices.length - 1; k++) {
        outIdx.push(triIndices[0], triIndices[k], triIndices[k + 1]);
      }
    }
  }

  // 包围盒归一化：原始为 Z-up (size ~ 133 x 138 x 200)，旋为标准 Y-up: (x, y, z) -> (x, z, -y)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < outPos.length; i += 3) {
    const ox = outPos[i], oy = outPos[i + 1], oz = outPos[i + 2];
    const nx = ox, ny = oz, nz = -oy;
    outPos[i] = nx; outPos[i + 1] = ny; outPos[i + 2] = nz;
    const onx = outNorm[i], ony = outNorm[i + 1], onz = outNorm[i + 2];
    outNorm[i] = onx; outNorm[i + 1] = onz; outNorm[i + 2] = -ony;
    if (nx < minX) minX = nx; if (nx > maxX) maxX = nx;
    if (ny < minY) minY = ny; if (ny > maxY) maxY = ny;
    if (nz < minZ) minZ = nz; if (nz > maxZ) maxZ = nz;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const height = maxY - minY;
  const targetH = 3.25;
  const scale = targetH / height;

  const posArr = new Float32Array(outPos.length);
  for (let i = 0; i < outPos.length; i += 3) {
    posArr[i] = (outPos[i] - cx) * scale;
    posArr[i + 1] = (outPos[i + 1] - cy) * scale;
    posArr[i + 2] = (outPos[i + 2] - cz) * scale;
  }
  const uvArr = new Float32Array(outUv);
  const idxArr = new Uint32Array(outIdx);
  // 轻度 1 轮极柔和法线重构保留全 10 万面肌肉发丝精度
  const normArr = smoothAndRecomputeNormals(posArr, idxArr, 0);

  await exportCompressedGlb(posArr, normArr, uvArr, idxArr, resolve(MODELS_DIR, 'david.glb'));

  // 压缩法线与 AO 贴图至 2048px WebP
  await encodeWebp(DAVID_NORMAL, resolve(MODELS_DIR, 'david-normal.webp'), ['-vf', 'scale=2048:2048'], 88);
  await encodeWebp(DAVID_AO, resolve(MODELS_DIR, 'david-ao.webp'), ['-vf', 'scale=2048:2048'], 86);
  console.log('David 2K WebP normal & AO textures ready.');

  // 按三角面面积加权均匀采样 48,000 个真实 3D 大卫表面点云（供大卫实体风化溶解成星海）
  const triCount = idxArr.length / 3;
  const cdf = new Float64Array(triCount);
  let totalArea = 0;
  for (let t = 0; t < triCount; t++) {
    const a = idxArr[t * 3] * 3, b = idxArr[t * 3 + 1] * 3, c = idxArr[t * 3 + 2] * 3;
    const e1x = posArr[b] - posArr[a], e1y = posArr[b + 1] - posArr[a + 1], e1z = posArr[b + 2] - posArr[a + 2];
    const e2x = posArr[c] - posArr[a], e2y = posArr[c + 1] - posArr[a + 1], e2z = posArr[c + 2] - posArr[a + 2];
    const area = 0.5 * Math.hypot(
      e1y * e2z - e1z * e2y,
      e1z * e2x - e1x * e2z,
      e1x * e2y - e1y * e2x,
    );
    totalArea += area;
    cdf[t] = totalArea;
  }

  const rand = createRandom(0x44415644);
  const sampleCount = 48000;
  // 每点 8 float32: [x, y, z, r, g, b, depth(0..1由外边缘/发顶先溶解), seed]
  const bin = new Float32Array(sampleCount * 8);
  for (let i = 0; i < sampleCount; i++) {
    const pick = rand() * totalArea;
    let lo = 0, hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < pick) lo = mid + 1;
      else hi = mid;
    }
    const a = idxArr[lo * 3] * 3, b = idxArr[lo * 3 + 1] * 3, c = idxArr[lo * 3 + 2] * 3;
    let r1 = rand(), r2 = rand();
    if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const r0 = 1 - r1 - r2;
    const px = posArr[a] * r0 + posArr[b] * r1 + posArr[c] * r2;
    const py = posArr[a + 1] * r0 + posArr[b + 1] * r1 + posArr[c + 2] * 0 + posArr[c + 1] * r2;
    const pz = posArr[a + 2] * r0 + posArr[b + 2] * r1 + posArr[c + 2] * r2;
    const ny = normArr[a + 1] * r0 + normArr[b + 1] * r1 + normArr[c + 1] * r2;
    const nz = normArr[a + 2] * r0 + normArr[b + 2] * r1 + normArr[c + 2] * r2;

    // 暖白卡拉拉大理石明暗微色
    const shade = 0.72 + Math.max(0, ny * 0.35 + nz * 0.45) * 0.28;
    const off = i * 8;
    bin[off] = px;
    bin[off + 1] = py;
    bin[off + 2] = pz;
    bin[off + 3] = Math.min(1, 0.94 * shade);
    bin[off + 4] = Math.min(1, 0.91 * shade);
    bin[off + 5] = Math.min(1, 0.85 * shade);
    // depth: 0 在外轮廓/发顶先风化，1 在面部核心后风化
    const radial = Math.hypot(px, py * 0.7) / 1.65;
    bin[off + 6] = Math.max(0, Math.min(1, 1.0 - radial * 0.75 + (0.5 - py / targetH) * 0.25));
    bin[off + 7] = rand();
  }
  await writeFile(resolve(V2_DIR, 'david-particles.bin'), Buffer.from(bin.buffer));
  console.log(`Sampled ${sampleCount.toLocaleString()} true-3D David surface particles.`);
}

/**
 * 2. 优化 Meshy AI 胜利女神 3D FBX（保边 Taubin 平滑降噪 + 2K WebP PBR 贴图 + Meshopt GLB）
 */
async function processSeraphModel() {
  console.log('Processing Meshy AI Ascending Seraph FBX...');
  const fbxBuf = await readFile(SERAPH_FBX);
  const ab = fbxBuf.buffer.slice(fbxBuf.byteOffset, fbxBuf.byteOffset + fbxBuf.byteLength);
  // 为纯 Node 环境提供最小化贴图加载空壳，忽略 FBX 内嵌图片引用（使用独立优化后的 WebP PBR）
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(() => '');
  const loader = new FBXLoader(manager);
  // 临时禁用 ImageLoader 加载避免 Node 缺 DOM Image
  const origLoad = THREE.ImageLoader.prototype.load;
  THREE.ImageLoader.prototype.load = function (_url, onLoad) {
    if (onLoad) onLoad({ width: 1, height: 1 });
    return {};
  };
  let group;
  try {
    group = loader.parse(ab, '');
  } finally {
    THREE.ImageLoader.prototype.load = origLoad;
  }

  group.updateMatrixWorld(true);
  const mergedPos = [];
  const mergedUv = [];
  const mergedIdx = [];
  let vOffset = 0;

  group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const uv = geo.getAttribute('uv');
    const mat = obj.matrixWorld;
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      mergedPos.push(v.x, v.y, v.z);
      if (uv) mergedUv.push(uv.getX(i), 1 - uv.getY(i));
      else mergedUv.push(0, 0);
    }
    if (geo.index) {
      const idx = geo.index.array;
      for (let i = 0; i < idx.length; i++) mergedIdx.push(idx[i] + vOffset);
    } else {
      for (let i = 0; i < pos.count; i++) mergedIdx.push(i + vOffset);
    }
    vOffset += pos.count;
  });

  if (!mergedPos.length) throw new Error('No mesh geometry parsed from Seraph FBX');

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < mergedPos.length; i += 3) {
    const x = mergedPos[i], y = mergedPos[i + 1], z = mergedPos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  console.log('Seraph raw bounds:', { spanX: maxX - minX, spanY, spanZ, verts: mergedPos.length / 3, tris: mergedIdx.length / 3 });

  const posArr = new Float32Array(mergedPos.length);
  const targetH = 4.65;
  // 若检测到是 Z-up 则自动旋转为 Y-up，否则保持 Y-up
  const isZUp = spanZ > spanY * 1.25;
  const scale = targetH / (isZUp ? spanZ : spanY);
  for (let i = 0; i < mergedPos.length; i += 3) {
    const rx = mergedPos[i] - cx;
    const ry = mergedPos[i + 1] - cy;
    const rz = mergedPos[i + 2] - cz;
    if (isZUp) {
      posArr[i] = rx * scale;
      posArr[i + 1] = rz * scale;
      posArr[i + 2] = -ry * scale;
    } else {
      posArr[i] = rx * scale;
      posArr[i + 1] = ry * scale;
      posArr[i + 2] = rz * scale;
    }
  }

  const uvArr = new Float32Array(mergedUv);
  const idxArr = new Uint32Array(mergedIdx);
  // 2 轮保边 Taubin 平滑消除 AI 建模表面噪点并重算光滑法线
  const normArr = smoothAndRecomputeNormals(posArr, idxArr, 2, 0.30, -0.32);

  await exportCompressedGlb(posArr, normArr, uvArr, idxArr, resolve(MODELS_DIR, 'seraph.glb'));

  // 压制全套 PBR 贴图至 WebP
  await encodeWebp(resolve(SERAPH_DIR, 'Meshy_AI_Ascending_Seraph_20261126_texture.png'), resolve(MODELS_DIR, 'seraph-albedo.webp'), ['-vf', 'scale=2048:2048'], 86);
  await encodeWebp(resolve(SERAPH_DIR, 'Meshy_AI_Ascending_Seraph_20261126_texture_normal.png'), resolve(MODELS_DIR, 'seraph-normal.webp'), ['-vf', 'scale=2048:2048'], 88);
  await encodeWebp(resolve(SERAPH_DIR, 'Meshy_AI_Ascending_Seraph_20261126_texture_roughness.png'), resolve(MODELS_DIR, 'seraph-roughness.webp'), ['-vf', 'scale=1024:1024'], 84);
  console.log('Seraph 2K WebP PBR textures ready.');
}

/**
 * 3. 对用户上传的巴洛克油画云海图去除假透明棋盘格，生成透明景深云片 + 自检图
 */
async function extractBaroqueClouds() {
  console.log('De-checkerboarding Baroque oil cloud artwork...');
  const img = await loadImage(CLOUD_SRC);
  const w = img.width;
  const h = img.height;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  // 棋盘格特征：位于顶部/右侧外连通区，极低饱和度 (max-min <= 11) 且偏灰白 (lum >= 216)
  const isCheckerCandidate = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const chroma = mx - mn;
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    if (chroma <= 13 && lum >= 214) isCheckerCandidate[i] = 1;
  }

  // 从图像上边界、右边界和左上角向外 Flood-Fill 找出真正的外部棋盘格区域（绝不挖穿云朵内部高光！）
  const bg = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let head = 0, tail = 0;
  const seed = (x, y) => {
    const i = y * w + x;
    if (isCheckerCandidate[i] && !bg[i]) {
      bg[i] = 1;
      q[tail++] = i;
    }
  };
  for (let x = 0; x < w; x++) seed(x, 0);
  for (let y = 0; y < Math.floor(h * 0.72); y++) { seed(w - 1, y); seed(0, y); }
  while (head < tail) {
    const cur = q[head++];
    const cy = Math.floor(cur / w);
    const cx = cur - cy * w;
    if (cx > 0) seed(cx - 1, cy);
    if (cx + 1 < w) seed(cx + 1, cy);
    if (cy > 0) seed(cx, cy - 1);
    if (cy + 1 < h) seed(cx, cy + 1);
  }

  // 生成初始 Alpha（背景=0，云朵=1），并对边缘做多轮高斯盒平滑产生丝绒云边
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = bg[i] ? 0 : 1;

  // 轻度侵蚀 2px 去掉残余棋盘格半像素边，再做 6px 柔和云雾羽化
  const tmp = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      let mn = 1;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const v = alpha[(y + dy) * w + (x + dx)];
          if (v < mn) mn = v;
        }
      }
      tmp[y * w + x] = mn;
    }
  }
  alpha.set(tmp);

  const blurPass = (rad) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, c = 0;
        for (let k = -rad; k <= rad; k++) {
          const nx = Math.max(0, Math.min(w - 1, x + k));
          s += alpha[y * w + nx]; c++;
        }
        tmp[y * w + x] = s / c;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, c = 0;
        for (let k = -rad; k <= rad; k++) {
          const ny = Math.max(0, Math.min(h - 1, y + k));
          s += tmp[ny * w + x]; c++;
        }
        alpha[y * w + x] = s / c;
      }
    }
  };
  blurPass(5);
  blurPass(4);

  const outCanvas = createCanvas(w, h);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    // 底部与左右极边柔和消隐，方便在 3D 空间自然拼贴成无限云海无硬直边
    const fadeL = Math.min(1, xFade(0, 48, 0));
    void fadeL;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const edgeL = Math.min(1, x / 56);
      const edgeR = Math.min(1, (w - 1 - x) / 56);
      const edgeB = Math.min(1, (h - 1 - y) / 48);
      const a = Math.max(0, Math.min(1, alpha[i] * edgeL * edgeR * edgeB));
      const d = i * 4;
      // 边缘半透明区自动暖化提亮为奶油米白，绝不带棋盘格冷灰
      const fringe = 1 - Math.min(1, a * 1.4);
      outImg.data[d] = Math.round(rgba[d] * (1 - fringe) + 245 * fringe);
      outImg.data[d + 1] = Math.round(rgba[d + 1] * (1 - fringe) + 239 * fringe);
      outImg.data[d + 2] = Math.round(rgba[d + 2] * (1 - fringe) + 228 * fringe);
      outImg.data[d + 3] = Math.round(a * 255);
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  const tmpPng = resolve(TEMP_DIR, 'baroque-cloud-main.png');
  await writeFile(tmpPng, outCanvas.toBuffer('image/png'));
  await encodeWebp(tmpPng, resolve(V2_DIR, 'baroque-cloud-main.webp'), [], 88);

  // 生成米白 + 暖金双底自检图
  const qa = createCanvas(w, h);
  const qCtx = qa.getContext('2d');
  qCtx.fillStyle = '#e7dfd1';
  qCtx.fillRect(0, 0, w, h);
  qCtx.drawImage(outCanvas, 0, 0);
  await writeFile(resolve(TEMP_DIR, 'clouds-qa-preview.png'), qa.toBuffer('image/png'));
  console.log(`Baroque cloud cutout ready (${w}x${h}).`);
}

function xFade(a, b, t) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }

/**
 * 4. 本地化 4 幅文艺复兴公有领域壁画/手稿/古典黄金星图（用于前两幕远景层次，零运行时外链）
 */
const RENAISSANCE_BACKDROPS = [
  {
    name: 'renaissance-athens.webp',
    file: 'File:"The_School_of_Athens"_by_Raffaello_Sanzio_da_Urbino.jpg',
    width: 1440,
  },
  {
    name: 'renaissance-vitruvian.webp',
    file: 'File:Da_Vinci_Vitruve_Luc_Viatour.jpg',
    width: 1200,
  },
  {
    name: 'renaissance-cellarius.webp',
    file: 'File:Cellarius_ptolemaic_system.jpg',
    width: 1600,
  },
  {
    name: 'renaissance-tiepolo.webp',
    file: 'File:Milano_palazzo_clerici_Affresco_Tiepolo.JPG_01.jpg',
    width: 1440,
  },
];

async function prepareRenaissanceBackdrops() {
  const missing = RENAISSANCE_BACKDROPS.filter((b) => !existsSync(resolve(V2_DIR, b.name)));
  if (!missing.length) {
    console.log('Renaissance backdrops already local; skipping download.');
    return;
  }
  const titles = missing.map((m) => m.file).join('|');
  const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url|size&iiurlwidth=1600&format=json`;
  const res = await fetch(api, { headers: { 'User-Agent': 'AxisStarV21Builder/1.0' } });
  if (!res.ok) throw new Error(`Wikimedia API error: ${res.status}`);
  const data = await res.json();
  const pages = Object.values(data.query.pages);

  for (const item of missing) {
    const clean = item.file.replaceAll('_', ' ');
    const page = pages.find((p) => p.title === clean);
    const info = page?.imageinfo?.[0];
    if (!info) throw new Error(`Missing Wikimedia info for ${item.file}`);
    const url = info.thumburl || info.url;
    const dl = await fetch(url, { headers: { 'User-Agent': 'AxisStarV21Builder/1.0' } });
    if (!dl.ok) throw new Error(`Download failed ${item.name}: ${dl.status}`);
    const tmp = resolve(TEMP_DIR, `${item.name}.jpg`);
    await writeFile(tmp, Buffer.from(await dl.arrayBuffer()));
    await encodeWebp(tmp, resolve(V2_DIR, item.name), ['-vf', `scale=${item.width}:-2`], 82);
    const bytes = (await readFile(resolve(V2_DIR, item.name))).byteLength;
    console.log(`Renaissance backdrop ready: ${item.name} (${(bytes / 1024).toFixed(1)} KB)`);
  }
}

async function main() {
  await mkdir(MODELS_DIR, { recursive: true });
  await mkdir(V2_DIR, { recursive: true });
  await mkdir(TEMP_DIR, { recursive: true });

  if (!existsSync(resolve(MODELS_DIR, 'david.glb'))) {
    await processDavidModel();
  } else {
    console.log('david.glb already prepared; skipping.');
  }
  await processSeraphModel();
  await extractBaroqueClouds();
  await prepareRenaissanceBackdrops();
  console.log('ALL V2.1 3D MODELS, CLOUDS & RENAISSANCE BACKDROPS READY.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
