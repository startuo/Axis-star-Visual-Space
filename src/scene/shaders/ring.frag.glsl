precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform float uEclipse;
uniform float uSpark;

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float angle = atan(p.y, p.x);

  // 1. 主黄金同心圆环 + 细辅圆环（呼应古典分镜板与 AXIS 原型）
  float mainRing = exp(-pow((r - 0.68) * 34.0, 2.0));
  float innerRing = exp(-pow((r - 0.52) * 70.0, 2.0)) * 0.42;
  float outerHair = exp(-pow((r - 0.80) * 95.0, 2.0)) * 0.35;

  // 2. 古典几何菱形线框（|x| + |y| = d）
  float diamondDist = abs(p.x) + abs(p.y);
  float diamondOuter = exp(-pow((diamondDist - 0.96) * 58.0, 2.0)) * 0.55;
  float diamondInner = exp(-pow((diamondDist - 0.72) * 65.0, 2.0)) * 0.38;

  // 3. 顶部与底部 AXIS 坐标十字轴线
  float vAxis = exp(-abs(p.x) * 145.0) * smoothstep(0.98, 0.15, abs(p.y)) * 0.42;
  float hAxis = exp(-abs(p.y) * 145.0) * smoothstep(0.98, 0.15, abs(p.x)) * 0.24;

  // 4. 顶菱形神圣星标（对应 axis-alt.png 顶部菱形）
  vec2 topD = vec2(p.x * 1.75, (p.y - 0.68) * 0.92);
  float crest = 1.0 - smoothstep(0.11, 0.135, abs(topD.x) + abs(topD.y));
  float crestOutline = exp(-pow((abs(topD.x) + abs(topD.y) - 0.135) * 62.0, 2.0));

  // 旋转流光脉冲
  float shimmer = 0.78 + 0.22 * sin(angle * 3.0 - uTime * 0.9);
  float sparkPulse = exp(-pow((r - 0.68) * 12.0, 2.0)) * uSpark;

  float mask = clamp(mainRing * shimmer + innerRing + outerHair + diamondOuter + diamondInner + vAxis + hAxis + crest * 0.62 + crestOutline * 0.85, 0.0, 1.5);
  mask += sparkPulse * 1.45;

  // 白昼是低饱和氧化古金，日蚀爆发时点亮为炽热鎏金日冕（触发 Selective Bloom）
  vec3 antiqueGold = vec3(0.76, 0.60, 0.33);
  vec3 eclipseGold = vec3(1.38, 1.06, 0.56);
  vec3 col = mix(antiqueGold, eclipseGold, clamp(uEclipse * 0.85 + uSpark * 0.7, 0.0, 1.0));

  // 创世指尖中心临界火花（两手间 1mm 发光奇点）
  float coreSpark = exp(-r * r * 110.0) * uSpark * 2.2;
  col += vec3(1.5, 1.25, 0.78) * coreSpark;
  mask += coreSpark;

  float finalAlpha = clamp(mask * uOpacity, 0.0, 1.0);
  if (finalAlpha < 0.01) discard;
  gl_FragColor = vec4(col, finalAlpha);
}
