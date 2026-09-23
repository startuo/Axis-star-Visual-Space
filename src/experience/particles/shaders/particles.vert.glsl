attribute vec3 aScatter;
attribute vec3 aEarth;
attribute vec3 aGalaxy;
attribute vec3 aLogo;
attribute float aRandom;
attribute float aSize;
attribute float aPhase;
attribute float aDepthSeed;

uniform float uEarth;
uniform float uGalaxy;
uniform float uDisperse;
uniform float uLogo;
uniform float uFooter;
uniform float uStarHero;
uniform float uTime;
uniform float uRotation;
uniform float uReduced;
uniform float uShimmer;
uniform float uDpr;
uniform float uDensity;
uniform float uMobile;
uniform vec3 uHover;
uniform float uHoverStrength;
uniform mat4 uCrystals[7];
uniform float uCrystalStrength;
uniform float uContentScale;
uniform float uCrystalGlow[7];

varying float vAlpha;
varying float vHero;

#include <axis_pointer>

mat2 rotate(float angle) { float c = cos(angle), s = sin(angle); return mat2(c, -s, s, c); }

void main() {
  float e = smoothstep(aRandom * 0.14, 0.86 + aRandom * 0.14, uEarth);
  float g = smoothstep(aRandom * 0.08, 0.92 + aRandom * 0.08, uGalaxy);
  float l = smoothstep(aRandom * 0.2, 0.8 + aRandom * 0.2, uLogo);
  vec3 earth = aEarth;
  earth.xz = rotate(uRotation) * earth.xz;
  earth.xy = rotate(-0.08) * earth.xy;

  vec3 scatter = aScatter;
  scatter.xy = rotate(e * 1.05) * scatter.xy;
  vec3 p = mix(scatter, earth, e);
  float approach = sin(e * 3.14159265);
  p += vec3(sin(aPhase + e * 4.0), cos(aPhase + e * 3.0), sin(aPhase * 1.7)) * approach * (0.3 + aDepthSeed * 0.65);

  vec3 galaxy = aGalaxy;
  galaxy.xy = rotate(-0.22) * galaxy.xy;
  if (uReduced < 0.5 && uShimmer > 0.5) galaxy.xz = rotate(uTime * 0.003) * galaxy.xz;
  galaxy *= mix(1.0, 0.73, uMobile);
  p = mix(p, galaxy, g);
  float loosen = sin(g * 3.14159265);
  p.xz = rotate(loosen * (0.32 + aDepthSeed * 0.15)) * p.xz;
  p.y += sin(aPhase + g * 4.0) * loosen * 0.26;

  // Open the core before attraction begins; the original population stays continuous.
  vec3 dispersed = galaxy * (1.0 + uDisperse * (0.5 + aDepthSeed * 0.9));
  dispersed.z += (aDepthSeed - 0.5) * uDisperse * 7.0;
  dispersed.xy = rotate(uDisperse * 0.33) * dispersed.xy;
  // Pull the nucleus outward too: dispersion gains a real pocket of negative space.
  dispersed.xy += galaxy.xy / max(0.025, length(galaxy.xy)) * uDisperse * (0.75 + aDepthSeed * 0.8);
  p = mix(p, dispersed, uDisperse * g);
  p = mix(p, aLogo, l);
  p.xy += vec2(sin(aPhase + l * 6.0), cos(aPhase + l * 5.0)) * sin(l * 3.14159265) * 0.28;

  float earthState = e * (1.0 - g);
  float galaxyState = g * (1.0 - l);
  float ocean = 1.0 - smoothstep(2.153, 2.157, length(aEarth));
  float shell = smoothstep(2.18, 2.19, length(aEarth));
  float earthLight = mix(1.40, 0.16, ocean) * mix(1.0, 0.35, shell);
  float depthLight = mix(0.43, 1.04, smoothstep(-1.1, 1.9, earth.z));
  vAlpha = mix(0.58, earthLight * depthLight, earthState);
  vAlpha *= 1.0 + approach * 1.8;
  // Keep the foreground glyphs readable where their strokes cross bright continents.
  vAlpha *= 1.0 - earthState * uStarHero * 0.52;
  vAlpha *= mix(1.0, 1.4 + .7 * exp(-length(aGalaxy) * .65), galaxyState);
  vAlpha *= 0.76 + 0.24 * aRandom;

  if (uReduced < 0.5 && uShimmer > 0.5) {
    vAlpha *= 0.94 + 0.06 * sin(uTime * 0.6 + aPhase);
    p += vec3(sin(aPhase + uTime * 0.24), cos(aPhase + uTime * 0.21), 0.0) * 0.008 * (1.0 - earthState);
  }
  vec3 delta = p - uHover;
  float distanceToHover = length(delta);
  p -= delta / max(distanceToHover, 0.1) * exp(-distanceToHover * 2.0) * uHoverStrength * 0.065 * l;

  // Reduced motion uses fixed compositions with opacity crossfades, never long travel.
  if (uReduced > 0.5) {
    float fade = 1.0;
    if (uLogo > 0.0) {
      p = uLogo < 0.5 ? galaxy : aLogo;
      fade = abs(uLogo - 0.5) * 2.0;
    } else if (uGalaxy > 0.0) {
      p = uGalaxy < 0.5 ? earth : galaxy;
      fade = abs(uGalaxy - 0.5) * 2.0;
    } else { p = earth; fade = 0.15 + uEarth * 0.85; }
    vAlpha *= fade;
  }

  // A small part of the same population becomes inclusions inside the seven crystals.
  if (aRandom > .983 && uCrystalStrength > 0.) {
    int crystalIndex = int(floor(fract(aRandom * 941.) * 7.));
    vec3 inside = vec3(sin(aPhase) * .22, cos(aPhase * 1.7) * .65, sin(aPhase * 2.1) * .18);
    vec3 crystalTarget = (uCrystals[crystalIndex] * vec4(inside, 1.)).xyz / uContentScale;
    p = uReduced > .5 ? crystalTarget : mix(p, crystalTarget, uCrystalStrength);
    vAlpha *= uReduced > .5 ? uCrystalStrength * .38 : mix(1., .38, uCrystalStrength);
    vAlpha *= 1.0 + uCrystalGlow[crystalIndex] * 1.6;
  }
  float survivor = step(0.994, aRandom);
  vec3 resting = vec3(aScatter.xy * 0.46, -7.0 - aDepthSeed * 8.0);
  p = uReduced > 0.5 ? p : mix(p, resting, uFooter);
  vAlpha *= mix(1.0, survivor * 0.24, uFooter);
  vAlpha *= uDensity;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  applyPointerField(mvPosition, vAlpha);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aSize * uDpr * 62.0 * (1.0 + approach * .65 + 0.13 * earthState) * mix(1.0, 1.4, galaxyState) * mix(1.0, 1.6, uMobile) / max(1.0, -mvPosition.z), 0.65, 5.5 * uDpr);
  vHero = step(0.95, aRandom);
}
