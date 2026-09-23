export const clamp = (value: number, low = 0, high = 1): number => Math.max(low, Math.min(high, value));
export const smooth = (start: number, end: number, value: number): number => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
export const timeline = {
  earth: [0, 0.18], star: [0.22, 0.425],
  starFormation: [0.22, 0.27], starOrbit: [0.245, 0.325], starExit: [0.393, 0.425],
  galaxy: [0.41, 0.505], disperse: [0.53, 0.62],
  logo: [0.607, 0.705], crystals: [0.69, 0.727],
  crystalInteractive: [0.73, 0.905], crystalExit: [0.885, 0.94], footer: [0.89, 0.98],
} as const;
export const actAt = (p: number): number => p < 0.22 ? 1 : p < 0.42 ? 2 : p < 0.62 ? 3 : p < 0.88 ? 4 : 5;
export const actStops = [0.175, 0.35, 0.515, 0.80, 1] as const;
