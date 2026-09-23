export const clamp = (value: number, low = 0, high = 1): number => Math.max(low, Math.min(high, value));
export const smooth = (start: number, end: number, value: number): number => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
export const timeline = {
  earth: [0.015, 0.18], star: [0.19, 0.397],
  starFormation: [0.192, 0.252], starOrbit: [0.217, 0.322], starExit: [0.354, 0.397],
  galaxy: [0.375, 0.485], disperse: [0.505, 0.58],
  logo: [0.567, 0.685], crystals: [0.676, 0.727],
  crystalInteractive: [0.73, 0.905], crystalExit: [0.885, 0.94], footer: [0.89, 0.98],
} as const;
export const actAt = (p: number): number => p < 0.19 ? 1 : p < 0.39 ? 2 : p < 0.58 ? 3 : p < 0.88 ? 4 : 5;
export const actStops = [0.175, 0.325, 0.495, 0.80, 1] as const;
