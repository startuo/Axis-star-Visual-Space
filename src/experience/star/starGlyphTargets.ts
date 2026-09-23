import { site } from '../../config/site';
import { createRandom } from '../particles/targets';

export interface StarGlyphTargets { position: Float32Array; letter: Float32Array; random: Float32Array; phase: Float32Array; size: Float32Array; }

/** Canvas is only a one-time mask sampler; no canvas texture reaches WebGL. */
export function starGlyphTargets(perLetter = 3500): StarGlyphTargets {
  const random = createRandom(0x50415254);
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 640;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('A 2D canvas is required to sample STAR glyph masks.');
  context.font = `${site.fonts.displayWeight} 480px ${site.fonts.display}`;
  context.textAlign = 'center'; context.textBaseline = 'alphabetic';
  const metrics = context.measureText(site.personalName);
  const top = 510 - metrics.actualBoundingBoxAscent;
  const bottom = 510 + metrics.actualBoundingBoxDescent;
  const centerY = (top + bottom) * 0.5;
  const scale = 1.46 / Math.max(1, bottom - top);
  const masks: number[][][] = [];
  for (const character of site.personalName) {
    context.clearRect(0, 0, 640, 640);
    context.fillStyle = '#ffffff'; context.fillText(character, 320, 510);
    const data = context.getImageData(0, 0, 640, 640).data;
    const points: number[][] = [];
    // Stratified jitter avoids visible rows without changing the glyph silhouette.
    for (let y = 0; y < 640; y += 2.4) {
      for (let x = 0; x < 640; x += 2.4) {
        const px = Math.min(639, x + random() * 2.4);
        const py = Math.min(639, y + random() * 2.4);
        if (data[(Math.floor(py) * 640 + Math.floor(px)) * 4 + 3] > 160) points.push([(px - 320) * scale, (centerY - py) * scale]);
      }
    }
    if (points.length < perLetter) throw new Error(`The configured display font produced too few ${character} glyph samples.`);
    for (let i = points.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    masks.push(points);
  }
  const count = perLetter * masks.length;
  const targets: StarGlyphTargets = {
    position: new Float32Array(count * 3), letter: new Float32Array(count),
    random: new Float32Array(count), phase: new Float32Array(count), size: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const letter = i % masks.length;
    const point = masks[letter][Math.floor(i / masks.length)];
    targets.position[i * 3] = point[0];
    targets.position[i * 3 + 1] = point[1];
    targets.position[i * 3 + 2] = (random() - 0.5) * 0.10;
    targets.letter[i] = letter;
    targets.random[i] = random();
    targets.phase[i] = random() * Math.PI * 2;
    targets.size[i] = 0.17 + random() * 0.14;
  }
  canvas.width = 0; canvas.height = 0;
  return targets;
}
