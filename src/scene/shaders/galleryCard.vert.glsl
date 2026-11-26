precision highp float;

uniform float uVelocity;
uniform float uHover;
uniform float uFocus;
uniform float uTime;

varying vec2 vUv;
varying float vBend;

void main() {
  vUv = uv;
  vec3 pos = position;

  // 未处于全屏聚焦时，随滚动速度优雅弯曲（Awwwards 经典 WebGL 曲面流体手感）
  float bendStrength = (1.0 - uFocus) * clamp(uVelocity, -2.0, 2.0) * 0.16;
  float arc = sin(uv.y * 3.14159265) * bendStrength;
  float sideWave = sin(uv.x * 3.14159265) * bendStrength * 0.45;
  pos.z += arc + sideWave;

  // 悬停时极其细腻的浮起与呼吸
  pos.z += uHover * (1.0 - uFocus) * 0.18;
  pos.y += sin(uTime * 1.2 + position.x) * 0.015 * (1.0 - uFocus);

  vBend = abs(bendStrength);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
