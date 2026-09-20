/** The source buffer is built from the authoritative PNG alpha, never a traced approximation. */
export function validateLogoTargets(targets: Float32Array): Float32Array {
  if (targets.length < 3 || targets.length % 3 !== 0) throw new Error('Invalid AXIS target buffer.');
  return targets;
}
