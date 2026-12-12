import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  PointLight,
  Points,
  ShaderMaterial,
  Shape,
} from 'three';
import { AXIS_WORDMARK_CONTOURS } from '../config/axisWordmarkPaths';
import { clamp, smoother, timeline } from '../config/timeline';

const SPARK_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  uniform float uDpr;
  uniform float uOpacity;
  uniform float uSweep;
  uniform float uTime;
  varying float vIntensity;
  varying float vWarm;

  void main() {
    // 沿 x 延伸出的标志性星轨弧线扫过流星尾巴，终点处常驻微呼吸北极星芒
    float tail = exp(-pow((aPhase - uSweep) * 6.5, 2.0)) * smoothstep(0.0, 0.14, uSweep) * (1.0 - smoothstep(0.86, 1.0, uSweep) * 0.55);
    float tipStar = smoothstep(0.92, 1.0, aPhase) * smoothstep(0.72, 1.0, uSweep) * (0.72 + 0.28 * sin(uTime * 2.4));
    float ember = smoothstep(0.0, 0.08, uSweep - aPhase) * 0.16 * (0.65 + 0.35 * sin(uTime * 1.9 + aPhase * 18.0));
    vIntensity = (tail * 1.15 + tipStar * 1.35 + ember) * uOpacity;
    vWarm = clamp(tail + tipStar * 0.65, 0.0, 1.0);

    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float baseSz = aSize * (1.0 + tail * 1.9 + tipStar * 2.4) * uDpr;
    gl_PointSize = clamp(baseSz * (8.5 / max(1.5, -mv.z)), 1.5, 48.0 * uDpr);
  }
`;

const SPARK_FRAG = /* glsl */ `
  precision highp float;
  varying float vIntensity;
  varying float vWarm;

  void main() {
    if (vIntensity < 0.01) discard;
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p);
    if (r > 0.5) discard;
    float core = 1.0 - smoothstep(0.02, 0.17, r);
    float halo = exp(-r * r * 16.0) * 0.52;
    float spike = (exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 5.0)) * 0.68 * vWarm;
    vec3 col = mix(vec3(0.92, 0.94, 1.0), vec3(1.42, 1.08, 0.52), vWarm);
    float a = (core + halo + spike) * vIntensity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;

/**
 * 终章 Act V：真 3D 倒角金属 Axis Wordmark 雕塑 + 星轨弧线流星扫光
 * - 与 Act I 3D 金属 Axis 圣环首尾呼应：锻面铂金正面 + 暖香槟金倒角侧棱
 * - 自带深空局部雕塑三点补光，无惧日蚀后全局主光衰减，随鼠标微倾掠过金属高光
 */
export class AxisWordmark3D {
  readonly group = new Group();
  private readonly sculpturePivot = new Group();
  private readonly meshes: Mesh[] = [];
  private readonly faceMat: MeshStandardMaterial;
  private readonly bevelMat: MeshStandardMaterial;
  private readonly sparkPoints: Points<BufferGeometry, ShaderMaterial>;
  private readonly keyGlint: PointLight;
  private readonly rimGlint: PointLight;
  private readonly goldFill: PointLight;
  private hoverBiasX = 0;
  private hoverBiasY = 0;
  private hoverBoost = 0;
  private curRotX = 0;
  private curRotY = 0;

  constructor() {
    // 1. 锻面铂金正面（高可读星光金属） + 暖香槟金 3D 倒角侧棱（与首屏圣环同源材质）
    this.faceMat = new MeshStandardMaterial({
      color: 0xebe6dc,
      metalness: 0.72,
      roughness: 0.24,
      emissive: 0x241f1a,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0,
    });

    this.bevelMat = new MeshStandardMaterial({
      color: 0xe2b462,
      metalness: 0.92,
      roughness: 0.19,
      emissive: 0x5c3a0d,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0,
    });

    // 2. 精准矢量轮廓挤压真 3D 倒角实体（ExtrudeGeometry 材质组 0=正背面, 1=侧棱倒角）
    const extrudeOpts = {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.010,
      bevelSize: 0.0055,
      bevelSegments: 4,
      curveSegments: 16,
    };

    for (const contour of AXIS_WORDMARK_CONTOURS) {
      if (contour.outer.length < 3) continue;
      const shape = new Shape();
      contour.outer.forEach(([x, y], i) => {
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      shape.closePath();

      for (const holePts of contour.holes) {
        if (holePts.length < 3) continue;
        const hole = new Path();
        holePts.forEach(([x, y], i) => {
          if (i === 0) hole.moveTo(x, y);
          else hole.lineTo(x, y);
        });
        hole.closePath();
        shape.holes.push(hole);
      }

      const geo = new ExtrudeGeometry(shape, extrudeOpts);
      geo.translate(0, 0, -0.024);
      geo.computeVertexNormals();
      const mesh = new Mesh(geo, [this.faceMat, this.bevelMat]);
      mesh.renderOrder = 10;
      this.meshes.push(mesh);
      this.sculpturePivot.add(mesh);
    }

    // 3. 沿 x 标志性星轨弧线铺设 44 颗流星微光粒子（进终章时划弧点亮并在弧尖常驻北极星芒）
    const count = 44;
    const sparkPos = new Float32Array(count * 3);
    const sparkPhase = new Float32Array(count);
    const sparkSize = new Float32Array(count);
    // 二次贝塞尔曲线紧密贴合 Axis 字标上沿星轨弧线，终点精准锁定弧尖 (0.492, 0.138)
    const p0: [number, number] = [-0.145, -0.035];
    const p1: [number, number] = [0.135, 0.172];
    const p2: [number, number] = [0.492, 0.138];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const mt = 1 - t;
      sparkPos[i * 3] = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
      sparkPos[i * 3 + 1] = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
      sparkPos[i * 3 + 2] = 0.042;
      sparkPhase[i] = t;
      sparkSize[i] = i === count - 1 ? 19.0 : 5.5 + t * 5.0;
    }
    const sparkGeo = new BufferGeometry();
    sparkGeo.setAttribute('position', new BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute('aPhase', new BufferAttribute(sparkPhase, 1));
    sparkGeo.setAttribute('aSize', new BufferAttribute(sparkSize, 1));

    const sparkMat = new ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uDpr: { value: 1 },
        uOpacity: { value: 0 },
        uSweep: { value: 0 },
        uTime: { value: 0 },
      },
    });
    this.sparkPoints = new Points(sparkGeo, sparkMat);
    this.sparkPoints.renderOrder = 11;
    this.sculpturePivot.add(this.sparkPoints);

    // 4. 终章专属深空局部金属三点光（distance=14，仅雕琢 z=-35.8 的 3D Axis，零污染前几幕）
    this.keyGlint = new PointLight(0xffebc2, 0, 14, 1.4);
    this.keyGlint.position.set(1.4, 1.6, 2.8);
    this.rimGlint = new PointLight(0x9ab8ff, 0, 14, 1.4);
    this.rimGlint.position.set(-2.6, -1.2, 2.0);
    this.goldFill = new PointLight(0xf0b858, 0, 12, 1.5);
    this.goldFill.position.set(0.2, -1.5, 1.8);

    this.group.add(this.sculpturePivot, this.keyGlint, this.rimGlint, this.goldFill);
    this.group.position.set(0, 0.22, -35.8);
    this.group.visible = false;
  }

  setStarFocus(biasX: number, biasY: number, active: boolean): void {
    this.hoverBiasX = biasX;
    this.hoverBiasY = biasY;
    this.hoverBoost = active ? 1 : 0;
  }

  update(
    progress: number,
    time: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    dpr: number,
    mobile: boolean,
    reducedMotion: boolean,
  ): void {
    const enter = smoother(timeline.constellationEnter[0] + 0.015, 0.965, progress);
    this.group.visible = enter > 0.005;
    if (!this.group.visible) return;

    const scale = (mobile ? 1.82 : 3.22) * (0.86 + 0.14 * enter);
    const baseY = mobile ? 1.38 : 0.20;
    const floatY = reducedMotion ? 0 : Math.sin(time * 0.72) * 0.035;
    this.group.position.set(0, baseY + floatY, -35.8);
    this.sculpturePivot.scale.setScalar(scale);

    // 金属随指针与悬停恒星轻倾，掠过香槟金倒角高光
    const targetRotY = reducedMotion
      ? 0
      : clamp((mobile ? 0 : pointerX * 0.17) + this.hoverBiasX * 0.12 + Math.sin(time * 0.35) * 0.035, -0.26, 0.26);
    const targetRotX = reducedMotion
      ? 0
      : clamp((mobile ? 0 : -pointerY * 0.08) - this.hoverBiasY * 0.06 + (1 - enter) * 0.22, -0.18, 0.28);
    const damp = 1 - Math.exp(-6.5 * Math.min(Math.max(dt, 0.001), 0.1));
    this.curRotX += (targetRotX - this.curRotX) * damp;
    this.curRotY += (targetRotY - this.curRotY) * damp;
    this.sculpturePivot.rotation.set(this.curRotX, this.curRotY, 0);

    this.faceMat.opacity = enter;
    this.bevelMat.opacity = enter;
    this.faceMat.emissiveIntensity = 0.52 + this.hoverBoost * 0.16;
    this.bevelMat.emissiveIntensity = 0.85 + this.hoverBoost * 0.35;

    // 主光随指针/时间横扫字标表面，产生高级手表表盘般的流光扫掠
    const sweepLightX = reducedMotion ? 1.2 : Math.sin(time * 0.55) * 2.2 + (mobile ? 0 : pointerX * 2.4);
    this.keyGlint.position.set(sweepLightX, 1.45 + (mobile ? 0 : pointerY * 0.9), 2.9);
    this.keyGlint.intensity = enter * (5.2 + this.hoverBoost * 1.8);
    this.rimGlint.intensity = enter * 3.1;
    this.goldFill.intensity = enter * (2.4 + this.hoverBoost * 1.1);

    // 星轨弧线流星扫光：随入场进度划过并停驻在弧尖呼吸
    const su = this.sparkPoints.material.uniforms;
    su.uDpr.value = dpr;
    su.uOpacity.value = enter;
    su.uSweep.value = smoother(0.90, 0.985, progress);
    su.uTime.value = reducedMotion ? 0 : time;
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
    this.faceMat.dispose();
    this.bevelMat.dispose();
    this.sparkPoints.geometry.dispose();
    this.sparkPoints.material.dispose();
  }
}
