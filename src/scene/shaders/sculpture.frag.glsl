precision highp float;

uniform sampler2D uMap;
uniform sampler2D uDepthMap;
uniform vec2 uTexelSize;
uniform vec2 uPointer;
uniform float uParallaxStrength;
uniform float uOpacity;
uniform float uEclipse;
uniform float uDissolve;
uniform float uTime;
uniform float uRimBoost;
uniform float uIsHand;
uniform float uArmSide;

varying vec2 vUv;
varying float vDepth;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.05 + vec2(3.1, 1.9);
    a *= 0.5;
  }
  return v;
}

void main() {
  // 1. 2.5D 视差 UV 偏移（限制边缘避免拉伸穿透透明区）
  float baseDepth = texture2D(uDepthMap, vUv).r;
  vec2 parallax = uPointer * (baseDepth - 0.35) * uParallaxStrength;
  vec2 uv = clamp(vUv - parallax, vec2(0.002), vec2(0.998));

  vec4 tex = texture2D(uMap, uv);
  if (tex.a < 0.015) discard;

  // 2. 边缘白边去溢色（柔和保留抗锯齿轮廓同时杜绝暗底 1px 亮灰边）
  float cleanAlpha = smoothstep(0.04, 0.55, tex.a);
  if (cleanAlpha < 0.01) discard;
  vec3 baseColor = tex.rgb;
  // 半透明边缘略微压暗暖化，绝不泛冷白
  float edgeRegion = 1.0 - smoothstep(0.35, 0.92, tex.a);
  baseColor = mix(baseColor, baseColor * vec3(0.76, 0.72, 0.66), edgeRegion * (0.45 + uEclipse * 0.55));

  // 3. 从深度图有限差分估算真实 2.5D 表面法线 -> 博物馆雕塑打光
  float dL = texture2D(uDepthMap, uv - vec2(uTexelSize.x * 2.0, 0.0)).r;
  float dR = texture2D(uDepthMap, uv + vec2(uTexelSize.x * 2.0, 0.0)).r;
  float dD = texture2D(uDepthMap, uv - vec2(0.0, uTexelSize.y * 2.0)).r;
  float dU = texture2D(uDepthMap, uv + vec2(0.0, uTexelSize.y * 2.0)).r;
  vec3 normal = normalize(vec3((dL - dR) * 3.8, (dD - dU) * 3.8, 1.0));

  // 随鼠标缓缓扫过的暖金侧光
  vec3 keyDir = normalize(vec3(0.45 + uPointer.x * 0.65, 0.52 + uPointer.y * 0.45, 0.95));
  float diff = max(0.0, dot(normal, keyDir));
  float spec = pow(max(0.0, dot(reflect(-keyDir, normal), vec3(0.0, 0.0, 1.0))), 20.0);

  // 暗调人文古典雕塑着色（西斯廷湿壁画在暗殿烛光中的温润金边浮雕感）
  float rimFromDepth = pow(clamp(1.0 - baseDepth * 1.15, 0.0, 1.0), 1.9);
  float rimFromNormal = pow(clamp(1.0 - normal.z, 0.0, 1.0), 1.5);
  float rim = clamp(rimFromDepth * 0.72 + rimFromNormal * 0.68 + edgeRegion * 0.35, 0.0, 1.25);

  vec3 dayLit = baseColor * vec3(0.94, 0.88, 0.78) * (0.78 + diff * 0.28)
    + vec3(0.98, 0.86, 0.64) * spec * 0.09
    + vec3(0.96, 0.74, 0.38) * rim * 0.22;

  // 日蚀夜色雕塑着色（高贵深沉黑曜石大理石 + 极致鎏金边缘逆光 Rim Light）
  vec3 nightMarble = baseColor * vec3(0.24, 0.22, 0.25) * (0.65 + diff * 0.55);
  vec3 goldRim = vec3(1.18, 0.88, 0.44) * rim * (0.68 + uRimBoost * 0.55);
  vec3 nightLit = nightMarble + goldRim;

  vec3 col = mix(dayLit, nightLit, smoothstep(0.0, 1.0, uEclipse));

  // 4. 按 2.5D 深度从羽翼/指尖边缘向核心逐层粒子风化溶解
  float dissolveAlpha = 1.0;
  if (uDissolve > 0.001) {
    float n = fbm(uv * (uIsHand > 0.5 ? 11.0 : 9.0) + vec2(0.0, -uTime * 0.12));
    // 边缘低深度区域最先风化，中心高深度最后消散
    float field = baseDepth * 0.55 + n * 0.45;
    float threshold = uDissolve * 1.18;
    dissolveAlpha = smoothstep(threshold - 0.14, threshold + 0.06, field);
    // 风化前缘燃起细腻的鎏金微粒边光，与同一刻诞生的 3D 粒子无缝接力
    float burnEdge = exp(-pow((field - threshold) * 14.0, 2.0)) * smoothstep(0.0, 0.15, uDissolve) * (1.0 - smoothstep(0.88, 1.0, uDissolve));
    col += vec3(1.35, 1.02, 0.52) * burnEdge * 1.35;
  }

  // 5. 超宽屏外臂端柔和雾化消融（在 cleanAlpha 之后执行，确保 21:9/32:9 也永不出现硬垂直切线）
  float armOuterFade = 1.0;
  if (uArmSide < -0.5) {
    armOuterFade = smoothstep(0.0, 0.12, vUv.x);
  } else if (uArmSide > 0.5) {
    armOuterFade = smoothstep(0.0, 0.12, 1.0 - vUv.x);
  }

  float finalAlpha = cleanAlpha * uOpacity * dissolveAlpha * armOuterFade;
  if (finalAlpha < 0.01) discard;
  gl_FragColor = vec4(col, finalAlpha);
}
