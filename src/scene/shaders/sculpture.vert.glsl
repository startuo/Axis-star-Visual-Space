precision highp float;

uniform sampler2D uDepthMap;
uniform vec2 uPointer;
uniform float uDepthScale;
uniform float uBreath;

varying vec2 vUv;
varying float vDepth;

void main() {
  vUv = uv;
  float depth = texture2D(uDepthMap, uv).r;
  vDepth = depth;
  vec3 pos = position;
  // 极轻微的 2.5D 凸起与呼吸感，让雕塑在推进镜头时具备真实空间透视
  pos.z += (depth - 0.35) * uDepthScale;
  pos.y += sin(uBreath) * 0.018;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
