import { createCanvas } from '@napi-rs/canvas';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

type Polygon = number[][][];
type LandGeometry = { type: 'Polygon'; coordinates: Polygon } | { type: 'MultiPolygon'; coordinates: Polygon[] };
const root = fileURLToPath(new URL('../', import.meta.url));
const source = JSON.parse(await readFile(resolve(root, 'scripts/data/ne_110m_land.geojson'), 'utf8')) as { features: { geometry: LandGeometry }[] };
const width = 2048, height = 1024;
const canvas = createCanvas(width, height);
const context = canvas.getContext('2d');
context.fillStyle = '#ffffff';
for (const feature of source.features) {
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  for (const polygon of polygons) {
    context.beginPath();
    for (const ring of polygon) {
      ring.forEach(([longitude, latitude], index) => {
        const x = (longitude + 180) / 360 * width;
        const y = (90 - latitude) / 180 * height;
        if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
      });
      context.closePath();
    }
    context.fill('evenodd');
  }
}
const mask = context.getImageData(0, 0, width, height).data;
let seed = 0x45415254;
const random = (): number => {
  seed |= 0; seed = seed + 0x6d2b79f5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const land: number[][] = [], ocean: number[][] = [];
const candidates = 280_000;
const golden = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < candidates; i++) {
  const y = 1 - (i + 0.5) / candidates * 2;
  const latitude = Math.asin(y);
  const longitude = ((i * golden) % (Math.PI * 2)) - Math.PI;
  const px = Math.min(width - 1, Math.floor((longitude / Math.PI / 2 + 0.5) * width));
  const py = Math.min(height - 1, Math.floor((0.5 - latitude / Math.PI) * height));
  const isLand = mask[(py * width + px) * 4 + 3] > 128;
  // Longitude zero faces the camera. Africa, Europe and Asia share the hero hemisphere.
  const r = isLand ? 2.159 : 2.151;
  const c = Math.cos(latitude);
  (isLand ? land : ocean).push([Math.sin(longitude) * c * r, y * r, Math.cos(longitude) * c * r]);
}
const shuffle = <T>(items: T[]): void => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
};
shuffle(land); shuffle(ocean);
const points = [...land.slice(0, 54_000), ...ocean.slice(0, 4500)];
for (let i = 0; i < 1500; i++) {
  const y = 1 - (i + 0.5) / 1500 * 2;
  const theta = i * golden, r = Math.sqrt(1 - y * y);
  points.push([Math.sin(theta) * r * 2.196, y * 2.196, Math.cos(theta) * r * 2.196]);
}
if (points.length !== 60_000) throw new Error(`Earth has only ${points.length} samples.`);
shuffle(points);
const target = new Float32Array(points.flat());
await writeFile(resolve(root, 'public/assets/earth-targets.bin'), Buffer.from(target.buffer));
await writeFile(resolve(root, 'public/assets/earth-land-mask.png'), canvas.toBuffer('image/png'));
console.log(`EARTH: ${points.length.toLocaleString()} targets; 90% land, 7.5% ocean, 2.5% atmospheric shell.`);
