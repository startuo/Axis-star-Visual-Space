export const createRandom = (initialSeed: number): (() => number) => {
  let seed = initialSeed;
  return () => {
    seed |= 0; seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};

export function scatterTargets(count: number): Float32Array {
  const random = createRandom(0x41584953);
  const points = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = random() * Math.PI * 2;
    const radius = 4 + Math.pow(random(), 0.55) * 20;
    points[i * 3] = Math.cos(theta) * radius;
    points[i * 3 + 1] = Math.sin(theta) * radius * 0.63;
    points[i * 3 + 2] = 4 - random() * 36;
  }
  return points;
}
