import {
  AdditiveBlending,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  TorusGeometry,
} from 'three';
import { bell, smooth, smoother, timeline } from '../config/timeline';

const SPARK_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPARK_FRAG = /* glsl */ `
  precision highp float;
  uniform float uSpark;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float core = exp(-r * r * 62.0) * 1.45;
    float halo = exp(-r * 7.5) * 0.42;
    float rays = (exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 4.2) + exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 4.2)) * 0.62;
    float pulse = 0.90 + 0.10 * sin(uTime * 3.5);
    float a = (core + halo + rays) * uSpark * pulse;
    if (a < 0.01) discard;
    vec3 col = mix(vec3(1.08, 0.78, 0.36), vec3(1.42, 1.22, 0.86), clamp(core, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.96));
  }
`;

function createArcShape(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number): Shape {
  const s = new Shape();
  const a0 = (startDeg * Math.PI) / 180;
  const a1 = (endDeg * Math.PI) / 180;
  s.absarc(cx, cy, rOut, a0, a1, false);
  s.absarc(cx, cy, rIn, a1, a0, true);
  s.closePath();
  return s;
}

function createPolygonShape(pts: readonly [number, number][]): Shape {
  const s = new Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

/**
 * 1:1 严格依据最新 Axis Logo（Axis (2).png / axis-alt.png）纯数学构建的 3D 倒角金属圣环：
 * - Act I 随顶天立地胜利女神居中托举，开闸揭幕时由微缩旋转展开就位
 * - Morph 粒子形变瞬间外围双层天球仪金丝环加速掠旋呼应旋涡流向
 * - Act II 优雅隐退至后景（opacity ≈ 0.14），Act III 居中收束引爆日蚀
 */
export class AxisEmblem3D {
  readonly group = new Group();
  private readonly emblemCore = new Group();
  private readonly outerHairline: Mesh<TorusGeometry, MeshStandardMaterial>;
  private readonly tiltedOrbitRing: Mesh<TorusGeometry, MeshStandardMaterial>;
  private readonly sparkCore: Mesh<PlaneGeometry, ShaderMaterial>;

  private readonly arcMat: MeshStandardMaterial;
  private readonly bladeMat: MeshStandardMaterial;
  private readonly crestMat: MeshStandardMaterial;
  private readonly wireMat: MeshStandardMaterial;
  private readonly geometries: (ExtrudeGeometry | TorusGeometry | PlaneGeometry)[] = [];

  private readonly dayArcColor = new Color(0xe0a16c);
  private readonly dayBladeColor = new Color(0x88725a);
  private readonly dayCrestColor = new Color(0xcfb487);
  private readonly eclipseGold = new Color(0xe2ad54);
  private readonly zeroColor = new Color(0x000000);

  constructor() {
    const extrudeOpts = {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.011,
      bevelSegments: 3,
      curveSegments: 48,
    };

    this.arcMat = new MeshStandardMaterial({
      color: this.dayArcColor.clone(),
      metalness: 0.56,
      roughness: 0.36,
      transparent: true,
      opacity: 0.96,
      depthWrite: true,
      emissive: new Color(0x000000),
      emissiveIntensity: 0,
    });
    this.bladeMat = new MeshStandardMaterial({
      color: this.dayBladeColor.clone(),
      metalness: 0.52,
      roughness: 0.42,
      transparent: true,
      opacity: 0.94,
      depthWrite: true,
      emissive: new Color(0x000000),
      emissiveIntensity: 0,
    });
    this.crestMat = new MeshStandardMaterial({
      color: this.dayCrestColor.clone(),
      metalness: 0.62,
      roughness: 0.32,
      transparent: true,
      opacity: 0.96,
      depthWrite: true,
      emissive: new Color(0x000000),
      emissiveIntensity: 0,
    });
    this.wireMat = new MeshStandardMaterial({
      color: new Color(0xc79958),
      metalness: 0.78,
      roughness: 0.28,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      emissive: new Color(0x000000),
      emissiveIntensity: 0,
    });

    const arcSpecs: [number, number][] = [
      [102, 127],
      [53, 78],
      [149, 258],
      [-78, 31],
    ];
    for (const [startDeg, endDeg] of arcSpecs) {
      const geo = new ExtrudeGeometry(createArcShape(0, -0.02, 0.73, 0.85, startDeg, endDeg), extrudeOpts);
      geo.translate(0, 0, -0.024);
      this.geometries.push(geo);
      this.emblemCore.add(new Mesh(geo, this.arcMat));
    }

    const crestGeo = new ExtrudeGeometry(
      createPolygonShape([[0, 1.03], [0.165, 0.69], [0, 0.30], [-0.165, 0.69]]),
      extrudeOpts,
    );
    crestGeo.translate(0, 0, -0.024);
    this.geometries.push(crestGeo);
    this.emblemCore.add(new Mesh(crestGeo, this.crestMat));

    const leftWing = createPolygonShape([[-0.01, 0.14], [-0.24, 0.49], [-1.08, 1.03], [-0.39, 0.31]]);
    const rightWing = createPolygonShape([[0.01, 0.14], [0.39, 0.31], [1.08, 1.03], [0.24, 0.49]]);
    const bottomBlade = createPolygonShape([[0, 0.125], [0.17, -0.24], [0, -1.16], [-0.17, -0.24]]);

    for (const shape of [leftWing, rightWing, bottomBlade]) {
      const geo = new ExtrudeGeometry(shape, extrudeOpts);
      geo.translate(0, 0, -0.024);
      this.geometries.push(geo);
      this.emblemCore.add(new Mesh(geo, this.bladeMat));
    }

    const hairGeo = new TorusGeometry(1.06, 0.0045, 10, 128);
    this.geometries.push(hairGeo);
    this.outerHairline = new Mesh(hairGeo, this.wireMat);

    const orbitGeo = new TorusGeometry(1.18, 0.0032, 10, 128);
    this.geometries.push(orbitGeo);
    this.tiltedOrbitRing = new Mesh(orbitGeo, this.wireMat);
    this.tiltedOrbitRing.rotation.set(0.32, 0.24, 0);

    const sparkGeo = new PlaneGeometry(2.15, 2.15);
    this.geometries.push(sparkGeo);
    this.sparkCore = new Mesh(
      sparkGeo,
      new ShaderMaterial({
        vertexShader: SPARK_VERT,
        fragmentShader: SPARK_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
        uniforms: {
          uSpark: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    );
    this.sparkCore.position.set(0, 0.06, 0.22);
    this.sparkCore.renderOrder = 7;

    this.group.add(this.emblemCore, this.outerHairline, this.tiltedOrbitRing, this.sparkCore);
  }

  update(progress: number, time: number, reducedMotion: boolean, mobile: boolean, revealProgress = 1): void {
    const morphWave = bell(0.165, 0.218, 0.242, 0.285, progress);
    const act2David = bell(0.22, 0.28, 0.41, 0.47, progress);
    const toCenter = smoother(0.43, 0.50, progress);
    const eclipse = smoother(timeline.eclipse[0], timeline.eclipse[1], progress);
    const sparkPeak = bell(0.495, 0.542, 0.562, 0.62, progress);
    const exit = 1 - smooth(0.585, 0.635, progress);

    this.group.visible = exit > 0.005;
    if (!this.group.visible) return;

    const rev = reducedMotion ? 1 : smoother(0.0, 1.0, revealProgress);
    const revScale = 0.80 + rev * 0.20;

    // 居中微抬精准托举顶天立地胜利女神，留足底部字幕呼吸间距
    const xPos = (mobile ? 0 : 0.16) * act2David * (1 - toCenter);
    const yPos = (mobile ? 0.22 : 0.26) * (1 - toCenter) + 0.28 * toCenter + act2David * 0.04;
    const zPos = -1.65 * (1 - toCenter) - 0.85 * toCenter - act2David * 2.15;
    const warpExpand = smooth(0.555, 0.635, progress) * 2.4;
    const baseScale = ((mobile ? 1.38 : 1.68) * (1 - toCenter * 0.22) + act2David * 0.34 + warpExpand) * revScale;

    this.group.position.set(xPos, yPos, zPos);
    this.group.scale.setScalar(baseScale);

    const t = reducedMotion ? 0 : time;
    this.emblemCore.rotation.set(
      Math.sin(t * 0.28) * 0.04,
      Math.cos(t * 0.22) * 0.065 + (1 - rev) * 0.32,
      Math.sin(t * 0.18) * 0.02 + smooth(0.565, 0.635, progress) * 0.45,
    );
    // 粒子形变瞬间外围天球环加速旋舞呼应旋涡
    const morphSpin = morphWave * 0.85;
    this.outerHairline.rotation.z = t * 0.09 + progress * 1.4 + morphSpin;
    this.outerHairline.rotation.x = Math.sin(t * 0.25) * 0.10 + morphWave * 0.22;
    this.tiltedOrbitRing.rotation.z = -t * 0.07 - progress * 1.1 - morphSpin * 1.2;
    this.tiltedOrbitRing.rotation.y = 0.24 + Math.cos(t * 0.22) * 0.16 + morphWave * 0.35;

    const alpha = exit * (0.92 - act2David * 0.72 + sparkPeak * 0.06) * smooth(0.08, 0.65, rev);
    const writeDepth = alpha > 0.55 && eclipse < 0.4 && morphWave < 0.25;
    this.arcMat.opacity = Math.min(1, alpha);
    this.arcMat.depthWrite = writeDepth;
    this.bladeMat.opacity = Math.min(1, alpha * 0.94);
    this.bladeMat.depthWrite = writeDepth;
    this.crestMat.opacity = Math.min(1, alpha * 0.96);
    this.crestMat.depthWrite = writeDepth;
    this.wireMat.opacity = Math.min(0.92, exit * (0.76 - act2David * 0.46 + morphWave * 0.24 + sparkPeak * 0.16));

    // 在暗调佛罗伦萨博物馆环境中保留一丝鎏金余辉，令倒角金属圣环极具立体雕塑质感
    const baseSheen = 0.16 * (1 - act2David * 0.6);
    const glowAmt = Math.min(1.0, baseSheen + eclipse * 0.62 + sparkPeak * 0.42 + morphWave * 0.36);
    this.arcMat.emissive.copy(this.zeroColor).lerp(this.eclipseGold, glowAmt);
    this.arcMat.emissiveIntensity = glowAmt * 0.48;
    this.bladeMat.emissive.copy(this.zeroColor).lerp(this.eclipseGold, glowAmt * 0.62);
    this.bladeMat.emissiveIntensity = glowAmt * 0.28;
    this.crestMat.emissive.copy(this.zeroColor).lerp(this.eclipseGold, glowAmt);
    this.crestMat.emissiveIntensity = glowAmt * 0.52;
    this.wireMat.emissive.copy(this.zeroColor).lerp(this.eclipseGold, glowAmt);
    this.wireMat.emissiveIntensity = glowAmt * 0.72;

    this.sparkCore.visible = sparkPeak > 0.01;
    this.sparkCore.material.uniforms.uSpark.value = sparkPeak * 0.92;
    this.sparkCore.material.uniforms.uTime.value = t;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.arcMat.dispose();
    this.bladeMat.dispose();
    this.crestMat.dispose();
    this.wireMat.dispose();
    this.sparkCore.material.dispose();
  }
}
