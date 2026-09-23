import { createRandom } from '../particles/targets';

export function galaxyTargets(count: number): Float32Array {
  const random = createRandom(0x47414c41);
  const points = new Float32Array(count * 3);
  const tilt = 0.51;
  for (let i = 0; i < count; i++) {
    const population = random();
    const core = population < .22;
    const interarmDust = population >= .22 && population < .34;
    const radius = core ? Math.pow(random(), .68) * 1.1 : .35 + Math.pow(random(), .8) * 4.5;
    const branch = i % 4;
    const spread = (random() + random() + random() - 1.5) * (0.10 + radius * 0.055);
    const angle = core || interarmDust ? random() * Math.PI * 2 : branch * Math.PI / 2 + radius * 1.08 + spread;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const thickness = (random() + random() - 1) * (0.09 + 0.30 * Math.exp(-radius));
    points[i * 3] = x;
    points[i * 3 + 1] = z * Math.sin(tilt) + thickness * Math.cos(tilt);
    points[i * 3 + 2] = z * Math.cos(tilt) - thickness * Math.sin(tilt);
  }
  return points;
}
