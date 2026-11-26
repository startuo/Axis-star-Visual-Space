precision highp float;

uniform sampler2D uPaper;
uniform sampler2D uPiranesi;
uniform sampler2D uLouvre;
uniform sampler2D uPantheon;
uniform sampler2D uCellarius;
uniform float uTime;
uniform float uEclipse;
uniform float uDavidBlend;
uniform float uMorphAmber;
uniform float uLinearize;
uniform float uAspect;
uniform vec2 uPointer;
uniform float uCloudSteps;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    if (float(i) >= uCloudSteps) break;
    value += amp * noise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return value;
}

vec2 coverUv(vec2 uv, float screenAspect, float imgAspect) {
  vec2 outUv = uv;
  if (screenAspect > imgAspect) {
    float scale = imgAspect / screenAspect;
    outUv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = screenAspect / imgAspect;
    outUv.x = (uv.x - 0.5) * scale + 0.5;
  }
  return outUv;
}

void main() {
  vec2 uv = vUv;
  vec2 centered = (uv - 0.5) * vec2(uAspect, 1.0);
  float dist = length(centered);

  // 1. 古典油画帆布微纹基底（深邃佛罗伦萨暗褐棕 / 乌菲齐博物馆明暗氛围）
  vec2 paperUv = uv * vec2(uAspect * 1.15, 1.15);
  float paperGrain = dot(texture2D(uPaper, paperUv).rgb, vec3(0.333));
  vec3 umberDark = vec3(0.068, 0.052, 0.040);
  vec3 bronzeMid = vec3(0.285, 0.220, 0.158);
  vec3 giltLight = vec3(0.620, 0.500, 0.355);

  vec2 drift = -uPointer * 0.020;

  // 2. Act I 建筑圣殿层：皮拉内西《万神殿内景》巨柱穹顶铜版画 + 休伯特·罗伯特《卢浮宫大画廊》油画包浆
  vec2 pirUv = clamp(coverUv(uv + drift, uAspect, 2.15), 0.01, 0.99);
  vec2 louUv = clamp(coverUv(uv + drift * 1.35, uAspect, 1.27), 0.01, 0.99);

  float pirLum = dot(texture2D(uPiranesi, pirUv).rgb, vec3(0.299, 0.587, 0.114));
  // 将黑白铜版雕刻线重着色为暗调古铜棕 + 烛光暖金高光石柱
  vec3 pirColor = mix(umberDark, mix(bronzeMid, giltLight, smoothstep(0.45, 0.92, pirLum)), smoothstep(0.08, 0.85, pirLum));

  vec3 louRaw = texture2D(uLouvre, louUv).rgb;
  float louLum = dot(louRaw, vec3(0.299, 0.587, 0.114));
  vec3 louGraded = mix(vec3(0.085, 0.065, 0.048), louRaw * vec3(0.56, 0.48, 0.38), smoothstep(0.05, 0.95, louLum));

  vec3 act1Vault = mix(pirColor, louGraded, 0.34);

  // 3. Act II 穹顶星图融合层：帕尼尼《万神殿藻井穹顶》油画 + 1660 Cellarius《和谐大宇宙》鎏金星图
  vec2 panUv = clamp(coverUv(uv + drift * 1.15, uAspect, 1.20), 0.01, 0.99);
  vec2 celUv = clamp(coverUv(uv + drift * 0.90, uAspect, 1.20), 0.01, 0.99);

  vec3 panRaw = texture2D(uPantheon, panUv).rgb;
  float panLum = dot(panRaw, vec3(0.299, 0.587, 0.114));
  // 去掉冷蓝天窗色，统一为古朴温暖的威尼斯暗棕石材 + 穹顶天窗琥珀光
  vec3 panWarm = mix(vec3(0.072, 0.056, 0.042), mix(vec3(0.32, 0.25, 0.18), vec3(0.66, 0.54, 0.37), smoothstep(0.52, 0.96, panLum)), smoothstep(0.08, 0.88, panLum));

  vec3 celRaw = texture2D(uCellarius, celUv).rgb;
  float celLum = dot(celRaw, vec3(0.299, 0.587, 0.114));
  // 反相提取古典星图的精密铜版刻度线，化作深棕穹顶上微光浮现的古金天体经纬！
  float celLine = smoothstep(0.78, 0.22, celLum);
  vec3 act2Vault = panWarm * 0.86 + vec3(0.46, 0.35, 0.19) * celLine * (0.28 + 0.38 * smoothstep(0.14, 0.78, dist));

  vec3 classicalCol = mix(act1Vault, act2Vault, uDavidBlend);

  // 叠加极克制的油画帆布颗粒与温暖的博物馆穹顶天窗圣光（中央柔亮衬托白色大理石雕塑，四周沉入深棕暗角）
  classicalCol *= 0.92 + 0.14 * paperGrain;
  vec2 cloudUv = centered * 1.45 + vec2(uTime * 0.010, -uTime * 0.005) - uPointer * 0.025;
  float c1 = fbm(cloudUv);
  float c2 = fbm(cloudUv * 1.85 + vec2(c1 * 0.75, -c1 * 0.42));

  // 中央偏上暖琥珀天窗散射光晕（如万神殿天窗倾泻的金色圣光）
  float oculusGlow = exp(-length(centered - vec2(0.02, 0.24)) * 1.55);
  float centerMist = smoothstep(0.28, 0.85, c2) * oculusGlow;
  classicalCol += vec3(0.185, 0.135, 0.075) * oculusGlow * (1.0 - uEclipse);
  classicalCol = mix(classicalCol, vec3(0.42, 0.33, 0.22), centerMist * 0.28);

  // Act I -> Act II 粒子形变瞬间轻微加深暖琥珀暗度，令 40,800 熔金粒子流如烈日金雨划破古殿！
  classicalCol *= 1.0 - uMorphAmber * 0.28;
  // 电影级古画暗角（四周沉入深胡桃棕，视觉焦点自然锁死雕塑与黄金轴心）
  classicalCol *= 1.0 - smoothstep(0.42, 1.32, dist) * (0.56 + uMorphAmber * 0.14);

  // 桌面端启用线性浮点 PostPipeline 时，将 sRGB 调色后的暗调古典色精准转入线性空间，彻底根治灰雾提亮！
  classicalCol = mix(classicalCol, pow(max(classicalCol, vec3(0.0)), vec3(2.2)), uLinearize);

  // 4. 深空冷调黑曜石星夜基底（与前面温暖深沉的人文暗棕形成强烈冷暖色温反差！）
  vec3 nightDeep = vec3(0.006, 0.008, 0.015);
  vec3 nightNebula = vec3(0.020, 0.027, 0.052);
  vec3 nightGoldDust = vec3(0.082, 0.058, 0.028);
  float nCloud = fbm(centered * 2.1 + vec2(-uTime * 0.008, uTime * 0.005));
  vec3 nightCol = mix(nightDeep, nightNebula, smoothstep(0.42, 0.86, nCloud) * 0.48);
  nightCol += nightGoldDust * pow(max(0.0, nCloud - 0.56), 2.4) * exp(-dist * 1.2) * 0.52;

  // 5. 径向日蚀过桥（暖古铜人文殿堂 -> 炙烈熔金日冕环 -> 深冷黑曜石星海）
  float edgeNoise = (c2 - 0.5) * 0.16;
  float eclipseRadius = mix(-0.18, 1.65, smoothstep(0.0, 1.0, uEclipse));
  float signedDist = dist - eclipseRadius + edgeNoise * sin(uEclipse * 3.14159265);
  float nightMask = 1.0 - smoothstep(-0.075, 0.085, signedDist);

  float transitionActive = sin(clamp(uEclipse, 0.0, 1.0) * 3.14159265);
  float coronaNarrow = exp(-abs(signedDist) * 26.0) * transitionActive;
  float coronaWide = exp(-abs(signedDist) * 7.5) * transitionActive;
  vec3 goldCore = vec3(1.22, 0.90, 0.44);
  vec3 amberHalo = vec3(0.68, 0.42, 0.14);

  vec3 col = mix(classicalCol, nightCol, nightMask);
  col += amberHalo * coronaWide * 0.78 + goldCore * coronaNarrow * 1.12;

  gl_FragColor = vec4(col, 1.0);
}
