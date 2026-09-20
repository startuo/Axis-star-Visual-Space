precision highp float;
varying float vAlpha;
varying float vHero;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float radius = length(p);
  if (radius > 0.5) discard;
  float core = 1.0 - smoothstep(0.08, 0.48, radius);
  float halo = exp(-radius * radius * 18.0) * 0.25 * vHero;
  float alpha = (core + halo) * vAlpha;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(vec3(0.94, 0.955, 0.97), alpha);
}
