export const EARTH_RADIUS = 2.15;
/** Kept identical in the Earth mesh and particle shader so typography is truly occluded. */
export const earthRotation = (progress: number, time: number, reducedMotion: boolean): number =>
  reducedMotion ? -0.24 : -0.3 + progress * 0.38 + time * 0.006;
