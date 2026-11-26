precision highp float;

varying vec3 vColor;
varying float vAlpha;
varying float vBokeh;
varying float vStarClass;

void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p);
  if (r > 0.5) discard;

  // 焦点内星尘锐利明亮，景深外呈现柔软光学散景圆斑
  float sharpCore = 1.0 - smoothstep(0.05, 0.34, r);
  float softBokeh = (1.0 - smoothstep(0.18, 0.50, r)) * 0.58;
  float shape = mix(sharpCore, softBokeh, vBokeh * 0.72);

  // 高星等主星附带极细微的十字星芒辉光
  float halo = exp(-r * r * 14.0) * (0.28 + vStarClass * 0.52);
  float crossSpike = (exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 5.0)) * vStarClass * 0.24;

  float alpha = (shape + halo + crossSpike) * vAlpha;
  if (alpha < 0.008) discard;

  // 高星等微过曝，触发后期 Selective Bloom 形成自然电影星辉
  vec3 finalCol = vColor * (1.0 + vStarClass * 0.45);
  gl_FragColor = vec4(finalCol, alpha);
}
