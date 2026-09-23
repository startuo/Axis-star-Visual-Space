attribute float aLetter;
attribute float aRandom;
attribute float aPhase;
attribute float aSize;
uniform float uFormation;
uniform float uOrbit;
uniform float uExit;
uniform float uOpacity;
uniform float uTime;
uniform float uReduced;
uniform float uMobile;
uniform float uDpr;
uniform float uDensity;
uniform float uShimmer;
varying float vAlpha;
varying float vHero;

#include <axis_pointer>

void main() {
  float side = aLetter - 1.5;
  float outer = step(1.0, abs(side));
  float scale = mix(1.0, 0.76, uMobile);
  float spacing = mix(1.78, 1.13, uMobile);
  float z = mix(mix(2.68, -0.12, outer), mix(2.65, 2.3, outer), uMobile);
  vec3 center = vec3(side * spacing, 0.13, z);
  float orbitAngle = uReduced > 0.5 ? 0.0 : (1.0 - uOrbit) * -1.35 + uExit * 0.25;
  float c = cos(orbitAngle), s = sin(orbitAngle);
  center.xz = mat2(c, -s, s, c) * center.xz;
  vec3 target = center + position * scale;
  float formation = smoothstep(aRandom * 0.14, 0.86 + aRandom * 0.14, uFormation);
  float radius = 2.55 + aRandom * 1.65;
  vec3 scattered = vec3(cos(aPhase) * radius, sin(aPhase) * radius * 0.78, sin(aPhase * 1.7) * 2.9);
  vec3 p = mix(scattered, target, formation);
  p.xy += vec2(sin(aPhase + formation * 4.0), cos(aPhase + formation * 3.0)) * sin(formation * 3.14159265) * 0.25;
  if (uReduced > 0.5) p = target;
  vAlpha = uOpacity * (0.83 + aRandom * 0.17) * uDensity;
  if (uShimmer > 0.5 && uReduced < 0.5) {
    vAlpha *= 0.96 + 0.04 * sin(uTime * 0.7 + aPhase);
    p.z += sin(uTime * 0.35 + aPhase) * 0.007;
  }
  vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
  applyPointerField(viewPosition, vAlpha);
  gl_Position = projectionMatrix * viewPosition;
  gl_PointSize = clamp(aSize * uDpr * 70.0 * mix(1.0, 1.65, uMobile) / max(1.0, -viewPosition.z), 0.8, 4.0 * uDpr);
  vHero = step(0.96, aRandom);
}
