uniform vec3 uPointer;
uniform float uPointerStrength;
uniform float uPointerRadius;
uniform vec2 uPointerVelocity;

// The owner supplies world coordinates. Depth compensation keeps the view-space
// lens under the cursor even when the affected points lie in front of the plane.
void applyPointerField(inout vec4 viewPosition, inout float alpha) {
  if (uPointerStrength < 0.001 || uReduced > 0.5 || uMobile > 0.5) return;
  vec3 center = (viewMatrix * vec4(uPointer, 1.0)).xyz;
  float perspectiveScale = clamp(viewPosition.z / min(-0.1, center.z), 0.2, 4.0);
  vec2 delta = viewPosition.xy - center.xy * perspectiveScale;
  float radius = max(0.08, uPointerRadius * perspectiveScale);
  float normalizedDistance = length(delta) / radius;
  if (normalizedDistance >= 1.0) return;
  // Compact field: zero displacement outside the radius; no glyph-wide vortex.
  float falloff = 1.0 - smoothstep(0.18, 1.0, normalizedDistance);
  float speed = min(length(uPointerVelocity), 3.0);
  float influence = clamp(uPointerStrength, 0.0, 1.0) * falloff;
  float core = 1.0 - smoothstep(0.08, 0.28, normalizedDistance);
  float attraction = smoothstep(0.16, 0.38, normalizedDistance);
  vec2 direction = delta / max(length(delta), radius * 0.015);
  float radial = core * 0.12 - attraction * 0.075;
  float angle = influence * (0.24 + speed * 0.045 + sin(uTime * 0.8 + normalizedDistance * 4.0) * 0.025);
  float c = cos(angle), s = sin(angle);
  vec2 curved = mat2(c, -s, s, c) * delta;
  vec2 displacement = curved - delta + direction * radial * radius * influence;
  displacement += uPointerVelocity / max(1.0, length(uPointerVelocity)) * influence * radius * 0.04;
  // Hard local bound also applies to high pointer speed and foreground glyphs.
  float limit = radius * 0.20 * clamp(uPointerStrength, 0.0, 1.0);
  displacement *= min(1.0, limit / max(0.00001, length(displacement)));
  viewPosition.xy += displacement;
  float centerShade = 1.0 - smoothstep(0.03, 0.20, normalizedDistance);
  float ring = exp(-pow((normalizedDistance - 0.30) * 10.0, 2.0));
  alpha *= 1.0 - centerShade * uPointerStrength * 0.24;
  alpha *= 1.0 + ring * uPointerStrength * 0.32;
}
