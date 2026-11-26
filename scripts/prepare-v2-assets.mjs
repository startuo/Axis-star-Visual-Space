import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const FFMPEG = 'C:/Users/lenovo/AppData/Local/Programs/STAR-Art-Motion/ffmpeg/bin/ffmpeg.exe';
const INSPIRATION_DIR = 'F:/一些乱起八糟的AI开发/设计灵感/素材/visual-assets/final';
const ADAM_SRC = 'C:/Users/lenovo/.gemini/antigravity/brain/c4b4e973-b2de-4be1-ac62-ea432a6ff672/scratch/adam-sources/creation-detail-1400.jpg';
const V2_DIR = resolve(root, 'public/v2');
const GALLERY_DIR = resolve(root, 'public/gallery');
const TEMP_DIR = resolve(root, 'output/v2-asset-build');

function createRandom(seed = 0x41584953) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function encodeWebp(inputPngPath, outputWebpPath, extraArgs = []) {
  await execFileAsync(FFMPEG, [
    '-y', '-i', inputPngPath,
    ...extraArgs,
    '-c:v', 'libwebp', '-quality', '88', '-compression_level', '5',
    outputWebpPath,
  ]);
}

async function decodeToPng(inputPath, outputPngPath) {
  await execFileAsync(FFMPEG, ['-y', '-i', inputPath, outputPngPath]);
}

/**
 * 为透明前景雕塑生成平滑的 2.5D 深度图：
 * 融合 Alpha 轮廓距（提供宏观三维体积弧度）与高通大理石明暗（提供羽毛、面部与衣褶微雕凹凸）
 */
async function generateDepthMap(inputWebpPath, outDepthWebpPath, sampleOutBinPath = null, sampleCount = 48000) {
  const tmpPng = resolve(TEMP_DIR, `in-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
  await decodeToPng(inputWebpPath, tmpPng);
  const img = await loadImage(tmpPng);
  const w = img.width;
  const h = img.height;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  // 在 1/2 降采样网格上快速计算欧氏近似距离场
  const dw = Math.max(64, Math.round(w / 2));
  const dh = Math.max(64, Math.round(h / 2));
  const mask = new Uint8Array(dw * dh);
  const lum = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(h - 1, Math.floor((y / dh) * h));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(w - 1, Math.floor((x / dw) * w));
      const idx = (sy * w + sx) * 4;
      const a = rgba[idx + 3];
      mask[y * dw + x] = a > 35 ? 1 : 0;
      lum[y * dw + x] = (rgba[idx] * 0.299 + rgba[idx + 1] * 0.587 + rgba[idx + 2] * 0.114) / 255;
    }
  }

  // 两遍 Chamfer 距离变换，算出每像素到透明边缘的距离
  const INF = 1e6;
  const dist = new Float32Array(dw * dh);
  for (let i = 0; i < dw * dh; i++) dist[i] = mask[i] ? INF : 0;
  for (let y = 1; y < dh - 1; y++) {
    for (let x = 1; x < dw - 1; x++) {
      const i = y * dw + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      d = Math.min(d, dist[i - 1] + 1, dist[i - dw] + 1, dist[i - dw - 1] + 1.414, dist[i - dw + 1] + 1.414);
      dist[i] = d;
    }
  }
  let maxDist = 1;
  for (let y = dh - 2; y >= 1; y--) {
    for (let x = dw - 2; x >= 1; x--) {
      const i = y * dw + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      d = Math.min(d, dist[i + 1] + 1, dist[i + dw] + 1, dist[i + dw - 1] + 1.414, dist[i + dw + 1] + 1.414);
      dist[i] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  // 对距离场做可分离盒模糊 3 次以消除脊线生硬感
  let smooth = new Float32Array(dw * dh);
  for (let i = 0; i < dw * dh; i++) {
    const normD = Math.pow(Math.min(1, dist[i] / (maxDist * 0.72)), 0.62);
    // 叠加中心垂直轴加权（头部与躯干更靠前，双翼略退后）
    const xNorm = ((i % dw) / dw - 0.5) * 2;
    const centerBias = Math.exp(-xNorm * xNorm * 1.4) * 0.25;
    smooth[i] = mask[i] ? Math.min(1, normD * 0.66 + lum[i] * 0.26 + centerBias) : 0;
  }
  const tmpBuf = new Float32Array(dw * dh);
  const radius = 5;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < dh; y++) {
      for (let x = 0; x < dw; x++) {
        let sum = 0, cnt = 0;
        for (let k = -radius; k <= radius; k++) {
          const nx = Math.max(0, Math.min(dw - 1, x + k));
          sum += smooth[y * dw + nx];
          cnt++;
        }
        tmpBuf[y * dw + x] = sum / cnt;
      }
    }
    for (let y = 0; y < dh; y++) {
      for (let x = 0; x < dw; x++) {
        let sum = 0, cnt = 0;
        for (let k = -radius; k <= radius; k++) {
          const ny = Math.max(0, Math.min(dh - 1, y + k));
          sum += tmpBuf[ny * dw + x];
          cnt++;
        }
        smooth[y * dw + x] = mask[y * dw + x] ? sum / cnt : 0;
      }
    }
  }

  // 写出深度图 PNG -> WebP
  const dCanvas = createCanvas(dw, dh);
  const dCtx = dCanvas.getContext('2d');
  const dImg = dCtx.createImageData(dw, dh);
  for (let i = 0; i < dw * dh; i++) {
    const v = Math.round(Math.max(0, Math.min(1, smooth[i])) * 255);
    dImg.data[i * 4] = v;
    dImg.data[i * 4 + 1] = v;
    dImg.data[i * 4 + 2] = v;
    dImg.data[i * 4 + 3] = 255;
  }
  dCtx.putImageData(dImg, 0, 0);
  const tmpDepthPng = resolve(TEMP_DIR, `depth-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
  await writeFile(tmpDepthPng, dCanvas.toBuffer('image/png'));
  await encodeWebp(tmpDepthPng, outDepthWebpPath);

  // 可选：按雕塑前景分层采样带真实原色与深度的粒子点云二进制
  if (sampleOutBinPath) {
    const rand = createRandom(0x56494354);
    const candidates = [];
    const stride = 2;
    for (let y = 0; y < h; y += stride) {
      for (let x = 0; x < w; x += stride) {
        const idx = (y * w + x) * 4;
        const a = rgba[idx + 3];
        if (a < 130) continue;
        // 避开 1px 边缘白边：检查周围alpha
        const dy = Math.min(dh - 1, Math.floor((y / h) * dh));
        const dx = Math.min(dw - 1, Math.floor((x / w) * dw));
        const dVal = smooth[dy * dw + dx];
        candidates.push([x, y, rgba[idx] / 255, rgba[idx + 1] / 255, rgba[idx + 2] / 255, dVal]);
      }
    }
    // Fisher-Yates 洗牌确保 drawRange 降质时整尊雕塑仍均匀分布
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = t;
    }
    const aspect = w / h;
    // 每点 8 float32: [x, y, z, r, g, b, depth, seed]
    const out = new Float32Array(sampleCount * 8);
    for (let i = 0; i < sampleCount; i++) {
      const c = candidates[i % candidates.length];
      const u = (c[0] + (rand() - 0.5) * stride) / w;
      const v = (c[1] + (rand() - 0.5) * stride) / h;
      const off = i * 8;
      out[off] = (u - 0.5) * aspect;     // 标准化到高度=1 的世界坐标，渲染时按雕塑高度缩放
      out[off + 1] = 0.5 - v;
      out[off + 2] = (c[5] - 0.5) * 0.24 + (rand() - 0.5) * 0.015;
      out[off + 3] = c[2];
      out[off + 4] = c[3];
      out[off + 5] = c[4];
      out[off + 6] = c[5];
      out[off + 7] = rand();
    }
    await writeFile(sampleOutBinPath, Buffer.from(out.buffer));
    console.log(`Sampled ${sampleCount.toLocaleString()} sculpture particles -> ${sampleOutBinPath}`);
  }
  console.log(`Depth map generated (${dw}x${dh}) -> ${outDepthWebpPath}`);
}

/**
 * 基于米开朗基罗 1512 真迹特写，高精度分离左臂(亚当)与右臂(神之手)，
 * 去除湿壁画灰墙与左下角膝盖/草坡干扰，校准为与大理石雕塑统一的暖石膏质感
 */
async function segmentCreationHands() {
  if (!existsSync(ADAM_SRC)) throw new Error(`Missing downloaded Creation of Adam source: ${ADAM_SRC}`);
  const img = await loadImage(ADAM_SRC);
  const w = img.width;
  const h = img.height;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  // 对每个像素计算相对于上方/下方湿壁画石灰墙的颜色偏离度（皮肤更暖、更饱和或更深）
  // 采样每列顶部(y=10..80)和底部安全区的中位背景色作为自适应墙面基线
  const wallR = new Float32Array(w);
  const wallG = new Float32Array(w);
  const wallB = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let y = 12; y < 120; y += 4) {
      const idx = (y * w + x) * 4;
      sr += rgba[idx]; sg += rgba[idx + 1]; sb += rgba[idx + 2]; cnt++;
    }
    wallR[x] = sr / cnt;
    wallG[x] = sg / cnt;
    wallB[x] = sb / cnt;
  }

  // 构建整幅的前景概率图（专抓手臂与手指，剔除背景裂纹与左下角膝盖山坡）
  const alphaMap = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const idx = (y * w + x) * 4;
      const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];

      // 屏蔽纯背景顶部、最底部、左下角膝盖+草地、最右侧红袍边
      if (ny < 0.18 || ny > 0.595) continue;
      if (nx < 0.12 && ny > 0.55) continue;
      if (nx > 0.945) continue;
      // 左手和右手之间干净空隙 (x: 47.0%..48.2%) 强制切开，绝对不交叉污染
      if (nx > 0.470 && nx < 0.482) continue;

      const dr = r - wallR[x];
      const dg = g - wallG[x];
      const db = b - wallB[x];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const wallLum = wallR[x] * 0.299 + wallG[x] * 0.587 + wallB[x] * 0.114;
      const lumDiff = wallLum - lum;
      const warmChroma = (r - b) - (wallR[x] - wallB[x]);
      const redGreen = (r - g) - (wallR[x] - wallG[x]);
      const colorDist = Math.sqrt(dr * dr * 0.5 + dg * dg + db * db * 1.3);

      // 墙面亮部在指缝里呈高明度+极低暖偏：显著压制高明度低暖色块避免粘连指缝
      const score = lumDiff * 0.88 + Math.max(0, warmChroma) * 1.55 + Math.max(0, redGreen) * 1.85 + colorDist * 0.18;
      let a = Math.max(0, Math.min(1, (score - 34) / 22));
      // 亚当手指缝下方区域高亮度浅灰墙严格清零
      if (nx > 0.30 && nx < 0.47 && ny > 0.34 && lum > wallLum - 22 && warmChroma < 16) a = 0;
      // 右手手背顶部极亮高光区（防切口）放宽门槛确保手背轮廓完整连贯
      if (nx > 0.66 && nx < 0.77 && ny > 0.27 && ny < 0.36 && warmChroma > 4) a = Math.max(a, 0.92);
      alphaMap[y * w + x] = a;
    }
  }

  // 轻度形态学清洗（半径=1，绝不跨越窄指缝！）+ 连通域筛选 + 内部孔洞 Flood-Fill 填实
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) bin[i] = alphaMap[i] > 0.48 ? 1 : 0;

  const dilate = (src, rad) => {
    const out = new Uint8Array(w * h);
    for (let y = rad; y < h - rad; y++) {
      for (let x = rad; x < w - rad; x++) {
        let hit = 0;
        for (let dy = -rad; dy <= rad && !hit; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (src[(y + dy) * w + (x + dx)]) { hit = 1; break; }
          }
        }
        out[y * w + x] = hit;
      }
    }
    return out;
  };
  const erode = (src, rad) => {
    const out = new Uint8Array(w * h);
    for (let y = rad; y < h - rad; y++) {
      for (let x = rad; x < w - rad; x++) {
        let all = 1;
        for (let dy = -rad; dy <= rad && all; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (!src[(y + dy) * w + (x + dx)]) { all = 0; break; }
          }
        }
        out[y * w + x] = all;
      }
    }
    return out;
  };

  let clean = dilate(erode(bin, 1), 1);
  // 内部孔洞填实：从边界向外 Flood-Fill 外部背景，凡无法到达边界的内部小洞（如手背高光斑）全部归为前景
  const fillInternalHoles = (src) => {
    const outside = new Uint8Array(w * h);
    const q = new Int32Array(w * h);
    let head = 0, tail = 0;
    const pushIfBg = (x, y) => {
      const i = y * w + x;
      if (!src[i] && !outside[i]) { outside[i] = 1; q[tail++] = i; }
    };
    for (let x = 0; x < w; x++) { pushIfBg(x, 0); pushIfBg(x, h - 1); }
    for (let y = 0; y < h; y++) { pushIfBg(0, y); pushIfBg(w - 1, y); }
    while (head < tail) {
      const cur = q[head++];
      const cy = Math.floor(cur / w);
      const cx = cur - cy * w;
      if (cx > 0) pushIfBg(cx - 1, cy);
      if (cx + 1 < w) pushIfBg(cx + 1, cy);
      if (cy > 0) pushIfBg(cx, cy - 1);
      if (cy + 1 < h) pushIfBg(cx, cy + 1);
    }
    const filled = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) filled[i] = outside[i] ? 0 : 1;
    return filled;
  };
  clean = fillInternalHoles(clean);

  // 对左半区 (x < 0.475*w) 和右半区 (x >= 0.475*w) 分别取最大连通域
  const splitX = Math.floor(w * 0.475);
  const keepLargestInRegion = (xMin, xMax) => {
    const visited = new Uint8Array(w * h);
    const keep = new Uint8Array(w * h);
    let bestPixels = [];
    const queue = new Int32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = xMin; x < xMax; x++) {
        const start = y * w + x;
        if (!clean[start] || visited[start]) continue;
        let head = 0, tail = 0;
        queue[tail++] = start;
        visited[start] = 1;
        const comp = [];
        while (head < tail) {
          const cur = queue[head++];
          comp.push(cur);
          const cy = Math.floor(cur / w);
          const cx = cur - cy * w;
          const neighbors = [
            cx > xMin ? cur - 1 : -1,
            cx + 1 < xMax ? cur + 1 : -1,
            cy > 0 ? cur - w : -1,
            cy + 1 < h ? cur + w : -1,
          ];
          for (const n of neighbors) {
            if (n >= 0 && clean[n] && !visited[n]) {
              visited[n] = 1;
              queue[tail++] = n;
            }
          }
        }
        if (comp.length > bestPixels.length) bestPixels = comp;
      }
    }
    for (const p of bestPixels) keep[p] = 1;
    // 略微外扩 2px 允许半透明羽化边缘
    const soft = new Float32Array(w * h);
    const expanded = dilate(keep, 2);
    for (let i = 0; i < w * h; i++) {
      if (keep[i]) soft[i] = Math.max(0.88, alphaMap[i]);
      else if (expanded[i]) soft[i] = alphaMap[i] * 0.85;
    }
    // 对 soft mask 做轻柔 2px 抗锯齿羽化
    const blurred = new Float32Array(w * h);
    for (let y = 2; y < h - 2; y++) {
      for (let x = Math.max(2, xMin); x < Math.min(w - 2, xMax); x++) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            s += soft[(y + dy) * w + (x + dx)];
          }
        }
        blurred[y * w + x] = s / 9;
      }
    }
    return blurred;
  };

  const leftMask = keepLargestInRegion(0, splitX);
  const rightMask = keepLargestInRegion(splitX, w);

  const exportHand = async (mask, xStart, xEnd, outWebpPath, previewTag) => {
    let minX = xEnd, maxX = xStart, minY = h, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = xStart; x < xEnd; x++) {
        if (mask[y * w + x] > 0.08) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const pad = 16;
    minX = Math.max(xStart, minX - pad);
    maxX = Math.min(xEnd - 1, maxX + pad);
    minY = Math.max(0, minY - pad);
    maxY = Math.min(h - 1, maxY + pad);
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;

    const outCanvas = createCanvas(cw, ch);
    const outCtx = outCanvas.getContext('2d');
    const outImg = outCtx.createImageData(cw, ch);
    const points = [];

    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const sx = minX + x;
        const sy = minY + y;
        const a = Math.max(0, Math.min(1, mask[sy * w + sx]));
        const sIdx = (sy * w + sx) * 4;
        const dIdx = (y * cw + x) * 4;
        if (a < 0.02) {
          outImg.data[dIdx + 3] = 0;
          continue;
        }
        // 校准为古典暖石膏 / 柔和古铜大理石色调，与胜利女神无缝统一
        const r = rgba[sIdx] / 255;
        const g = rgba[sIdx + 1] / 255;
        const b = rgba[sIdx + 2] / 255;
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        // 轻度提升中间调明度 + 降低过高橙红饱和度 -> 温润雕塑石膏肌理
        const lifted = Math.pow(Math.min(1, lum * 1.12), 0.92);
        const mr = lifted * 0.97 + 0.02;
        const mg = lifted * 0.94 + 0.015;
        const mb = lifted * 0.89;
        // 混合 42% 原湿壁画暖肤肌理 + 58% 暖大理石雕塑调
        const fr = Math.min(1, r * 0.42 + mr * 0.58);
        const fg = Math.min(1, g * 0.42 + mg * 0.58);
        const fb = Math.min(1, b * 0.42 + mb * 0.58);
        // 靠边缘的根部柔和淡入（左侧手臂贴左边、右侧手臂贴右边不显硬切）
        let edgeFade = 1;
        if (previewTag === 'left' && x < 42) edgeFade = x / 42;
        if (previewTag === 'right' && x > cw - 43) edgeFade = (cw - 1 - x) / 42;
        const finalA = a * Math.max(0, Math.min(1, edgeFade));

        outImg.data[dIdx] = Math.round(fr * 255);
        outImg.data[dIdx + 1] = Math.round(fg * 255);
        outImg.data[dIdx + 2] = Math.round(fb * 255);
        outImg.data[dIdx + 3] = Math.round(finalA * 255);

        if (finalA > 0.5 && (x % 2 === 0) && (y % 2 === 0)) {
          points.push([(x / cw) - 0.5, 0.5 - (y / ch), fr, fg, fb, lum]);
        }
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    const tmpPng = resolve(TEMP_DIR, `adam-${previewTag}.png`);
    await writeFile(tmpPng, outCanvas.toBuffer('image/png'));
    await encodeWebp(tmpPng, outWebpPath);
    console.log(`Hand cutout ready: adam-${previewTag}.webp (${cw}x${ch})`);
    return { cw, ch, points };
  };

  const left = await exportHand(leftMask, 0, splitX, resolve(V2_DIR, 'adam-left.webp'), 'left');
  const right = await exportHand(rightMask, splitX, w, resolve(V2_DIR, 'adam-right.webp'), 'right');

  // 生成一张暗底+米白底双联自检图供肉眼验收抠图精度
  const checkCanvas = createCanvas(1280, 520);
  const cCtx = checkCanvas.getContext('2d');
  cCtx.fillStyle = '#f4efe6';
  cCtx.fillRect(0, 0, 1280, 260);
  cCtx.fillStyle = '#07080d';
  cCtx.fillRect(0, 260, 1280, 260);
  const lImg = await loadImage(resolve(TEMP_DIR, 'adam-left.png'));
  const rImg = await loadImage(resolve(TEMP_DIR, 'adam-right.png'));
  cCtx.drawImage(lImg, 40, 25, 560, Math.round(560 * lImg.height / lImg.width));
  cCtx.drawImage(rImg, 675, 25, 560, Math.round(560 * rImg.height / rImg.width));
  cCtx.drawImage(lImg, 40, 285, 560, Math.round(560 * lImg.height / lImg.width));
  cCtx.drawImage(rImg, 675, 285, 560, Math.round(560 * rImg.height / rImg.width));
  await writeFile(resolve(TEMP_DIR, 'hands-qa-preview.png'), checkCanvas.toBuffer('image/png'));

  // 采样 18,000 双手合并粒子目标供日蚀爆发瞬间直接风化
  const rand = createRandom(0x4144414d);
  const combined = [
    ...left.points.map(p => [p[0] * 1.18 - 0.66, p[1] * (left.ch / left.cw) * 1.18 + 0.04, p[2], p[3], p[4], p[5]]),
    ...right.points.map(p => [p[0] * 1.18 + 0.66, p[1] * (right.ch / right.cw) * 1.18 + 0.02, p[2], p[3], p[4], p[5]]),
  ];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  const count = 18000;
  const handsBin = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    const p = combined[i % combined.length];
    const off = i * 8;
    handsBin[off] = p[0];
    handsBin[off + 1] = p[1];
    handsBin[off + 2] = (p[5] - 0.5) * 0.14;
    handsBin[off + 3] = p[2];
    handsBin[off + 4] = p[3];
    handsBin[off + 5] = p[4];
    handsBin[off + 6] = p[5];
    handsBin[off + 7] = rand();
  }
  await writeFile(resolve(V2_DIR, 'hands-particles.bin'), Buffer.from(handsBin.buffer));
}

const GALLERY_SOURCES = [
  {
    id: '01',
    file: 'File:Winged_Victory_of_Samothrace_(2).jpg',
    title: 'The Winged Form',
    credit: 'Winged Victory of Samothrace · Louvre · Public Domain / CC',
  },
  {
    id: '02',
    file: 'File:Pantheon_oculus.jpg',
    title: 'The Oculus',
    credit: 'Pantheon Dome Oculus, Rome · Wikimedia Commons',
  },
  {
    id: '03',
    file: 'File:Armillary_sphere,_1600.jpg',
    title: 'The Armillary',
    credit: 'Armillary Sphere (1600) · Wikimedia Commons',
  },
  {
    id: '04',
    file: 'File:Pillars_of_creation_2014_HST_WFC3-UVIS_full-res.jpg',
    title: 'Pillars of Creation',
    credit: 'Eagle Nebula · NASA / ESA Hubble · Public Domain',
  },
  {
    id: '05',
    file: 'File:NASA\u2019s_Webb_Reveals_Cosmic_Cliffs,_Glittering_Landscape_of_Star_Birth.jpg',
    title: 'Cosmic Cliffs',
    credit: 'Carina Nebula NGC 3324 · NASA / ESA / CSA / STScI · Public Domain',
  },
  {
    id: '06',
    file: "File:Webb's_First_Deep_Field.jpg",
    title: 'Deep Field',
    credit: 'SMACS 0723 · NASA / ESA / CSA / STScI · Public Domain',
  },
];

async function prepareGalleryImages() {
  await mkdir(GALLERY_DIR, { recursive: true });
  const titles = GALLERY_SOURCES.map(g => g.file).join('|');
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url|size&iiurlwidth=1600&format=json`;
  const res = await fetch(apiUrl, { headers: { 'User-Agent': 'AxisStarV2Builder/1.0' } });
  if (!res.ok) throw new Error(`Wikimedia API failed: ${res.status}`);
  const data = await res.json();
  const pages = Object.values(data.query.pages);
  const manifest = [];

  for (const item of GALLERY_SOURCES) {
    const cleanTitle = item.file.replaceAll('_', ' ');
    const page = pages.find(p => p.title === cleanTitle);
    if (!page || !page.imageinfo?.[0]) throw new Error(`Missing Wikimedia metadata for ${item.file}`);
    const info = page.imageinfo[0];
    const dlUrl = info.thumburl || info.url;
    const tmpImg = resolve(TEMP_DIR, `gallery-${item.id}.jpg`);
    const outWebp = resolve(GALLERY_DIR, `${item.id}.webp`);

    const imgRes = await fetch(dlUrl, { headers: { 'User-Agent': 'AxisStarV2Builder/1.0' } });
    if (!imgRes.ok) throw new Error(`Download failed for ${item.id}: ${imgRes.status}`);
    await writeFile(tmpImg, Buffer.from(await imgRes.arrayBuffer()));

    // 统一裁切并缩放为 4:5 (960x1200) 或 16:11 协调馆藏画幅；统一用 4:5 竖版高雅馆藏比例 (960x1200)
    await encodeWebp(tmpImg, outWebp, [
      '-vf', 'scale=960:1200:force_original_aspect_ratio=increase,crop=960:1200',
    ]);
    const stats = (await readFile(outWebp)).byteLength;
    console.log(`Gallery ${item.id}.webp ready (${(stats / 1024).toFixed(1)} KB) — ${item.title}`);
    manifest.push({ ...item, width: 960, height: 1200, bytes: stats, source: info.descriptionurl || dlUrl });
  }
  await writeFile(resolve(GALLERY_DIR, 'manifest.json'), JSON.stringify({ generatedAt: new Date().toISOString(), items: manifest }, null, 2));
}

async function main() {
  await mkdir(V2_DIR, { recursive: true });
  await mkdir(GALLERY_DIR, { recursive: true });
  await mkdir(TEMP_DIR, { recursive: true });

  // 1. 只读复制古典设计资产至 public/v2/
  const copies = [
    ['paper-microtexture.webp', 'paper-microtexture.webp'],
    ['sculpture-victory-full.webp', 'victory-full.webp'],
    ['sculpture-victory-face-closeup.webp', 'victory-face.webp'],
    ['geometry-gold-rings-diamond.svg', 'geometry-gold-rings-diamond.svg'],
  ];
  for (const [srcName, dstName] of copies) {
    await copyFile(resolve(INSPIRATION_DIR, srcName), resolve(V2_DIR, dstName));
  }
  console.log('Copied classical base assets into public/v2/');

  // 2. 生成胜利女神全身/面部 2.5D 深度图 + 真实原色粒子二进制点云
  await generateDepthMap(
    resolve(V2_DIR, 'victory-full.webp'),
    resolve(V2_DIR, 'victory-full-depth.webp'),
    resolve(V2_DIR, 'sculpture-particles.bin'),
    48000,
  );
  await generateDepthMap(
    resolve(V2_DIR, 'victory-face.webp'),
    resolve(V2_DIR, 'victory-face-depth.webp'),
  );

  // 3. 高精度分割《创造亚当》1512 真迹左右手
  await segmentCreationHands();

  // 4. 下载并压缩第三幕 6 张公有领域馆藏/JWST 画廊影像（已存在时跳过重复下载）
  if (!existsSync(resolve(GALLERY_DIR, '06.webp'))) {
    await prepareGalleryImages();
  } else {
    console.log('Gallery 01..06.webp already present; skipping re-download.');
  }

  console.log('ALL V2 VISUAL ASSETS PREPARED SUCCESSFULLY.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
