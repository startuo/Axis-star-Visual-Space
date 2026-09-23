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
  float falloff = (1.0 - normalizedDistance) * (1.0 - normalizedDistance);
  float speed = min(length(uPointerVelocity), 3.0);
  float influence = clamp(uPointerStrength, 0.0, 1.0) * falloff;
  float angle = influence * (1.6 + speed * 0.12 + sin(uTime * 0.4 + normalizedDistance * 3.0) * 0.12);
  float c = cos(angle), s = sin(angle);
  vec2 curved = mat2(c, -s, s, c) * delta;
  curved *= 1.0 - influence * 0.44;
  viewPosition.xy += curved - delta;
  viewPosition.xy += uPointerVelocity / max(1.0, speed) * influence * radius * 0.025;
  float centerShade = 1.0 - smoothstep(0.03, 0.20, normalizedDistance);
  float ring = exp(-pow((normalizedDistance - 0.30) * 10.0, 2.0));
  alpha *= 1.0 - centerShade * uPointerStrength * 0.82;
  alpha *= 1.0 + ring * uPointerStrength * 0.8;
}
