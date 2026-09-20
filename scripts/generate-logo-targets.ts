import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const count = 60_000;
let seed = 0x41584953;
const random = (): number => {
  seed |= 0; seed = seed + 0x6d2b79f5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const source = await loadImage(resolve(root, 'public/assets/axis-primary.png'));
const canvas = createCanvas(source.width, source.height);
const context = canvas.getContext('2d');
context.drawImage(source, 0, 0);
const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
const valid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < canvas.width && y < canvas.height && pixels[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] > 140;
let filled = 0;
for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 140) filled++;
if (filled < 100 || filled > canvas.width * canvas.height * 0.9) throw new Error('Primary logo must contain a real, nonempty alpha silhouette.');

// One jittered sample per spatial cell avoids the clumps of independent pixel sampling.
const spacing = Math.sqrt(filled / count) * 0.83;
const points: number[][] = [];
for (let y = 0; y < canvas.height; y += spacing) {
  for (let x = 0; x < canvas.width; x += spacing) {
    const sx = x + random() * spacing;
    const sy = y + random() * spacing;
    if (valid(sx, sy)) points.push([sx, sy]);
  }
}
if (points.length < count) throw new Error('Not enough stratified logo samples.');
for (let i = points.length - 1; i > 0; i--) {
  const j = Math.floor(random() * (i + 1));
  [points[i], points[j]] = [points[j], points[i]];
}
const target = new Float32Array(count * 3);
const height = 4.45;
for (let i = 0; i < count; i++) {
  target[i * 3] = (points[i][0] / canvas.height - canvas.width / canvas.height / 2) * height;
  target[i * 3 + 1] = (0.5 - points[i][1] / canvas.height) * height;
  target[i * 3 + 2] = (random() - 0.5) * 0.045;
}
await mkdir(resolve(root, 'public/assets'), { recursive: true });
await writeFile(resolve(root, 'public/assets/logo-targets.bin'), Buffer.from(target.buffer));
await writeFile(resolve(root, 'public/assets/logo-targets.json'), JSON.stringify({ count, width: height * canvas.width / canvas.height, height, source: 'axis-primary.png', method: 'Alpha threshold 140; seeded stratified jitter; spatially shuffled' }, null, 2));
console.log(`AXIS: ${count.toLocaleString()} exact-alpha particle targets (${canvas.width} × ${canvas.height}).`);
