export const clamp = (value: number, low = 0, high = 1): number => Math.max(low, Math.min(high, value));
export const smooth = (start: number, end: number, value: number): number => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
export const timeline = {
  earth: [0.015, 0.19], star: [0.205, 0.39],
  galaxy: [0.37, 0.52], disperse: [0.53, 0.63],
  logo: [0.62, 0.765], crystals: [0.755, 0.815], footer: [0.865, 0.965],
} as const;
export const actAt = (p: number): number => p < 0.2 ? 1 : p < 0.39 ? 2 : p < 0.62 ? 3 : p < 0.86 ? 4 : 5;
export const actStops = [0.175, 0.295, 0.515, 0.825, 1] as const;
