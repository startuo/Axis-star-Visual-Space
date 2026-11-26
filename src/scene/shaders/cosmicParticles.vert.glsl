precision highp float;

attribute vec3 aSeraphPos;
attribute vec3 aSculpturePos;
attribute vec3 aSculptureColor;
attribute vec3 aHandPos;
attribute vec3 aHandColor;
attribute vec3 aCosmosPos;
attribute float aDepth;
attribute float aSeed;
attribute float aSize;

uniform float uTime;
uniform float uDpr;
uniform float uMobile;
uniform float uReduced;
uniform float uMorphProgress; // 0 = 胜利女神 3D 表面 -> 1 = 大卫 3D 表面
uniform float uMorphSwirl;    // Act I -> Act II 粒子旋涡显隐钟形曲线 (0..1)
uniform float uDavidOffsetX;  // 大卫实时世界 X 偏移，实现毫米级结晶重合
uniform float uDissolve;      // 第二幕末大卫二次剥离为星流 (0..1)
uniform float uHandsBurst;    // 第三幕双手在日蚀爆发刹那化为星尘 (0..1)
uniform float uCosmos;        // 展开为深空星海隧道 (0..1)
uniform float uConstellation; // 终章星海微聚 (0..1)
uniform float uEclipse;       // 昼夜色温切换 (0..1)
uniform float uScrollVel;

// 黑洞指针局部引力场
uniform vec3 uPointerWorld;
uniform float uPointerStrength;
uniform float uPointerRadius;
uniform vec2 uPointerVelocity;

varying vec3 vColor;
varying float vAlpha;
varying float vBokeh;
varying float vStarClass;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

vec3 curlFlow(vec3 p, float t) {
  return vec3(
    sin(p.y * 1.35 + t * 0.7) * cos(p.z * 0.9 - t * 0.5),
    cos(p.x * 1.25 - t * 0.6) * sin(p.z * 0.8 + t * 0.4) + 0.42,
    sin(p.x * 1.1 + p.y * 1.2 + t * 0.5)
  );
}

void main() {
  // 分类：0..0.68 双雕塑本体粒子；0.68..0.88 双手创世粒子；0.88..1.0 常驻环境微尘
  bool isHandGroup = aSeed >= 0.68 && aSeed < 0.88;
  bool isAmbient = aSeed >= 0.88;

  // 1. 胜利女神 <-> 大卫真 3D 表面坐标（按桌面/移动端与实体网格 1:1 对齐）
  float seraphScale = mix(1.66, 1.24, uMobile);
  float seraphY = mix(0.18, 0.08, uMobile);
  vec3 srWorld = aSeraphPos * seraphScale + vec3(0.0, seraphY, 0.0);

  float davidScale = mix(1.06, 0.86, uMobile);
  vec3 dvWorld = aSculpturePos * davidScale + vec3(uDavidOffsetX, -0.06, 0.0);

  // Act I -> Act II 粒子旋涡形变：按外廓先后错峰从女神羽翼起飞 -> 黄金螺旋穿云 -> 磁吸结晶落到大卫表面
  float stagger = aSeed * 0.28 + (1.0 - aDepth) * 0.14;
  float localMorph = smoothstep(stagger * 0.55, 0.58 + stagger * 0.42, uMorphProgress);
  float flightArc = sin(localMorph * 3.14159265);
  vec3 morphPos = mix(srWorld, dvWorld, localMorph);
  if (uReduced < 0.5 && uMorphSwirl > 0.001) {
    vec3 swirlDir = curlFlow(morphPos * 0.85 + aSeed * 4.0, uTime * 0.85);
    float spiralAngle = flightArc * (1.25 + aSeed * 0.95);
    morphPos.xz = rot2(spiralAngle) * (morphPos.xz - vec2(uDavidOffsetX * localMorph, 0.0)) + vec2(uDavidOffsetX * localMorph, 0.0);
    morphPos += swirlDir * flightArc * (0.72 + aSeed * 0.68);
    morphPos.y += flightArc * (0.28 + (aSeed - 0.35) * 0.45);
  }

  // Act II -> Act III 大卫二次风化溶解为星流
  float localDissolve = smoothstep(aDepth * 0.52, aDepth * 0.52 + 0.48, uDissolve);
  vec3 scPos = dvWorld;
  if (uReduced < 0.5) {
    vec3 drift = curlFlow(scPos + aSeed * 5.0, uTime) * localDissolve;
    scPos += drift * (0.95 + aSeed * 1.15);
    scPos.y += localDissolve * (0.45 + aSeed * 1.2);
    scPos.z -= localDissolve * (1.2 + aSeed * 3.8);
    scPos.xy = rot2(localDissolve * (0.55 + (1.0 - aDepth) * 0.45)) * scPos.xy;
  }

  // 2. 双手创世火花粒子（在日蚀临界炸裂并汇入宇宙）
  float localBurst = smoothstep((1.0 - aDepth) * 0.25, (1.0 - aDepth) * 0.25 + 0.75, uHandsBurst);
  vec3 hdPos = aHandPos;
  if (uReduced < 0.5) {
    vec3 radial = normalize(hdPos + vec3(0.001, 0.002, 0.01));
    hdPos += radial * localBurst * (1.8 + aSeed * 2.8);
    hdPos += curlFlow(hdPos * 1.6, uTime * 1.2) * localBurst * 0.9;
    hdPos.z -= localBurst * (2.5 + aSeed * 6.5);
  }

  // 3. 深空宇宙星海目标
  vec3 cosPos = aCosmosPos;
  if (uReduced < 0.5) {
    float slowDrift = uTime * (0.045 + aSeed * 0.04);
    cosPos.x += sin(slowDrift + aSeed * 19.0) * 0.14;
    cosPos.y += cos(slowDrift * 0.85 + aSeed * 13.0) * 0.14;
  }

  vec3 endPos = cosPos;
  if (uConstellation > 0.001) {
    float ringAngle = aSeed * 6.2831853 * 13.0 + uTime * 0.035;
    float ringR = 2.6 + fract(aSeed * 37.3) * 6.8;
    vec3 axisHalo = vec3(cos(ringAngle) * ringR, sin(ringAngle) * ringR * 0.58, -36.5 + (aDepth - 0.5) * 9.0);
    float pull = step(0.42, fract(aSeed * 19.7)) * uConstellation * 0.65;
    endPos = mix(cosPos, axisHalo, pull);
  }

  vec3 worldPos;
  vec3 srcColor;
  float alpha = 0.0;
  float morphSizeBoost = 0.0;

  if (isAmbient) {
    float rx = fract(sin(aSeed * 1273.7 + aDepth * 31.1) * 43758.5453) * 2.0 - 1.0;
    float ry = fract(sin(aSeed * 2691.3 + aDepth * 17.7) * 24634.6345) * 2.0 - 1.0;
    float rz = fract(sin(aSeed * 4193.1 + aDepth * 53.3) * 19283.1234) * 2.0 - 1.0;
    vec3 dayDust = vec3(rx * 5.8, ry * 3.6, rz * 2.4);
    if (uReduced < 0.5) {
      dayDust.y = mod(dayDust.y + uTime * 0.065 + 3.6, 7.2) - 3.6;
      dayDust.x += sin(uTime * 0.22 + aSeed * 62.0) * 0.18;
    }
    worldPos = mix(dayDust, endPos, smoothstep(0.0, 1.0, uCosmos));
    srcColor = mix(vec3(0.84, 0.64, 0.32), vec3(0.88, 0.92, 1.0), uEclipse);
    alpha = mix(0.18 + uMorphSwirl * 0.22, 0.78, uEclipse);
  } else if (isHandGroup) {
    worldPos = mix(hdPos, endPos, smoothstep(0.18, 1.0, uCosmos));
    srcColor = aHandColor;
    float appear = smoothstep(0.02, 0.25, uHandsBurst);
    alpha = mix(appear * 0.92, 0.72, uCosmos);
  } else {
    // 雕塑主粒子群：在 Act I->II 负责胜利女神->大卫形变，在 Act II->III 负责大卫风化升维星海
    float morphActive = step(0.002, uMorphSwirl) * (1.0 - step(0.01, uDissolve));
    vec3 baseSculptPos = mix(scPos, morphPos, morphActive);
    worldPos = mix(baseSculptPos, endPos, smoothstep(0.15, 1.0, uCosmos));
    // 形变过程呈现耀眼熔金-暖香槟粒子流，确保在黄金时刻暮光神殿背景下清晰夺目
    vec3 morphGold = mix(vec3(1.25, 0.88, 0.36), vec3(1.48, 1.24, 0.72), fract(aSeed * 11.7));
    srcColor = mix(aSculptureColor, morphGold, uMorphSwirl * 0.92);

    float morphVis = uMorphSwirl * (0.28 + 0.72 * flightArc);
    float born = smoothstep(0.02, 0.24, localDissolve);
    alpha = max(morphVis * 0.96, mix(born * 0.95, 0.78, uCosmos));
    morphSizeBoost = uMorphSwirl * (0.45 + 0.55 * flightArc);
  }

  float goldenPeak = sin(clamp(uEclipse, 0.0, 1.0) * 3.14159265) * 0.75;
  vec3 goldTint = vec3(1.08, 0.84, 0.48);
  vec3 starColor = aSeed < 0.35
    ? vec3(0.82, 0.89, 1.0)
    : aSeed < 0.76
      ? vec3(0.95, 0.95, 0.97)
      : vec3(1.0, 0.88, 0.66);
  vec3 col = mix(srcColor, goldTint, goldenPeak);
  col = mix(col, starColor, smoothstep(0.25, 0.95, uCosmos));

  float twinkle = uReduced > 0.5 ? 1.0 : 0.84 + 0.16 * sin(uTime * (1.2 + aSeed * 2.4) + aSeed * 62.8);
  alpha *= twinkle * (0.55 + 0.45 * fract(aSeed * 17.3));

  vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);

  if (uPointerStrength > 0.001 && uReduced < 0.5 && uMobile < 0.5 && mvPosition.z < -0.5) {
    vec3 center = (viewMatrix * vec4(uPointerWorld, 1.0)).xyz;
    float pScale = clamp(mvPosition.z / min(-0.5, center.z), 0.35, 3.2);
    vec2 delta = mvPosition.xy - center.xy * pScale;
    float radius = max(0.35, uPointerRadius * pScale);
    float nd = length(delta) / radius;
    if (nd < 1.0) {
      float falloff = 1.0 - smoothstep(0.14, 1.0, nd);
      float influence = uPointerStrength * falloff;
      float speed = min(length(uPointerVelocity), 3.5);
      vec2 dir = delta / max(length(delta), radius * 0.02);
      float corePush = 1.0 - smoothstep(0.06, 0.25, nd);
      float pullRing = smoothstep(0.16, 0.42, nd);
      float swirlAngle = influence * (0.42 + speed * 0.09);
      vec2 swirled = rot2(swirlAngle) * delta;
      vec2 disp = (swirled - delta) + dir * (corePush * 0.22 - pullRing * 0.11) * radius * influence;
      float limit = radius * 0.32 * uPointerStrength;
      disp *= min(1.0, limit / max(0.0001, length(disp)));
      mvPosition.xy += disp;

      float darkCore = 1.0 - smoothstep(0.04, 0.22, nd);
      float accretionRing = exp(-pow((nd - 0.28) * 9.5, 2.0));
      alpha *= (1.0 - darkCore * uPointerStrength * 0.72) * (1.0 + accretionRing * uPointerStrength * 0.85);
      col = mix(col, vec3(1.15, 0.88, 0.50), accretionRing * uPointerStrength * 0.65);
    }
  }

  float camDist = max(1.0, -mvPosition.z);
  float dofBlur = clamp(abs(camDist - 11.5) / 18.0, 0.0, 1.0);
  vBokeh = dofBlur * (1.0 - uMorphSwirl * 0.75);
  vStarClass = step(0.92, fract(aSeed * 29.1));
  vColor = col;
  float nearFade = smoothstep(0.7, 2.6, camDist);
  vAlpha = alpha * nearFade;

  gl_Position = projectionMatrix * mvPosition;
  float basePt = aSize * uDpr * mix(46.0, 68.0, uMobile) * (1.0 + dofBlur * 0.48 + morphSizeBoost + abs(uScrollVel) * 0.08);
  gl_PointSize = clamp(basePt / camDist, 0.9, 9.5 * uDpr);
}
