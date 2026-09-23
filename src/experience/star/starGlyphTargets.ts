import { site } from '../../config/site';
import { createRandom } from '../particles/targets';

/** Both languages are sampled once; no texture or canvas survives initialization. */
export function starGlyphTargets(count = 14000) {
  const random = createRandom(0x47524545);
  const canvas = document.createElement('canvas');
  canvas.width = 2400; canvas.height = 400;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Greeting glyph sampling needs a 2D canvas.');
  const masks = [site.greeting.english, site.greeting.chinese].map(text => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${site.fonts.displayWeight} 200px ${site.fonts.display}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
    const metrics = ctx.measureText(text);
    ctx.fillText(text, 1200, 280);
    const pixels = ctx.getImageData(0, 0, 2400, 400).data;
    const centerY = 280 + (metrics.actualBoundingBoxDescent - metrics.actualBoundingBoxAscent) / 2;
    const samples: [number, number][] = [];
    for (let y = 0; y < 400; y += 1.6) for (let x = 0; x < 2400; x += 1.6) {
      const px = Math.min(2399, x + random() * 1.6), py = Math.min(399, y + random() * 1.6);
      if (pixels[(Math.floor(py) * 2400 + Math.floor(px)) * 4 + 3] > 150) samples.push([(px - 1200) / (metrics.width * .5), (centerY - py) / metrics.width]);
    }
    if (samples.length < count) throw new Error('The greeting font mask is incomplete.');
    samples.sort((a, b) => a[0] - b[0]);
    return samples;
  });
  const position = new Float32Array(count * 3), chinese = new Float32Array(count * 3);
  const seed = new Float32Array(count), phase = new Float32Array(count), size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // A low-discrepancy ordering keeps the whole phrase present at lower draw counts.
    let n = i + 1, rank = 0, factor = .5;
    while (n > 0) { rank += (n % 2) * factor; n = Math.floor(n / 2); factor *= .5; }
    for (let language = 0; language < 2; language++) {
      const sample = masks[language][Math.floor(rank * masks[language].length)];
      const target = language ? chinese : position;
      target[i * 3] = sample[0]; target[i * 3 + 1] = sample[1]; target[i * 3 + 2] = (random() - .5) * .025;
    }
    seed[i] = random(); phase[i] = random() * Math.PI * 2; size[i] = .19 + random() * .15;
  }
  canvas.width = canvas.height = 0;
  return { position, chinese, random: seed, phase, size };
}
