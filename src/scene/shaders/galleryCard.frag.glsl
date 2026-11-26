precision highp float;

uniform sampler2D uMap;
uniform float uOpacity;
uniform float uHover;
uniform float uFocus;
uniform float uVelocity;
uniform float uTime;

varying vec2 vUv;
varying float vBend;

void main() {
  // 悬停时画面内部轻微放大（Ken Burns 质感，不裁切画框本身）
  vec2 centered = vUv - 0.5;
  float zoom = 1.0 - uHover * 0.045 * (1.0 - uFocus);
  vec2 uv = centered * zoom + 0.5;

  // 速度驱动极克制的 RGB 横向色散
  float shift = clamp(abs(uVelocity), 0.0, 2.0) * 0.0045 * (1.0 - uFocus);
  float r = texture2D(uMap, uv + vec2(shift, 0.0)).r;
  float g = texture2D(uMap, uv).g;
  float b = texture2D(uMap, uv - vec2(shift, 0.0)).b;
  vec3 col = vec3(r, g, b);

  // 未悬停时微压明度融入深空；悬停/聚焦时恢复璀璨博物馆打光
  float lift = mix(0.84, 1.04, max(uHover, uFocus));
  col *= lift;

  // 极轻微的斜向玻璃扫光（悬停交互反馈）
  float sheenPos = fract(uTime * 0.22);
  float sheen = exp(-pow((vUv.x + vUv.y * 0.55 - sheenPos * 2.2) * 8.0, 2.0)) * uHover * (1.0 - uFocus) * 0.16;
  col += vec3(0.95, 0.88, 0.72) * sheen;

  // 1px 精密鎏金发丝边框
  vec2 borderDist = min(vUv, 1.0 - vUv);
  float edge = 1.0 - smoothstep(0.0025, 0.0075, min(borderDist.x, borderDist.y));
  vec3 frameGold = mix(vec3(0.55, 0.48, 0.36), vec3(1.05, 0.86, 0.52), max(uHover, uFocus));
  col = mix(col, frameGold, edge * (0.48 + max(uHover, uFocus) * 0.45));

  // 边缘极柔暗角
  float vig = smoothstep(0.86, 0.25, length(centered));
  col *= mix(0.88, 1.0, vig);

  if (uOpacity < 0.01) discard;
  gl_FragColor = vec4(col, uOpacity);
}
