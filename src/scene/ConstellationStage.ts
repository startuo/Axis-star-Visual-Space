import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Points,
  ShaderMaterial,
  Vector3,
  type Camera,
} from 'three';
import { smoother, timeline } from '../config/timeline';

export interface ProjectedStar {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * 终章七重坐标星辰与天球星轨（环绕中央 3D Axis Wordmark 呈无遮挡天文星图排布）
 * 位于 z = -36.6..-37.2 深空舞台，实时投影至屏幕坐标驱动无框星标与金色引力光束。
 */
export const STAR_NODES: readonly [number, number, number][] = [
  [-2.42,  1.52, -36.8], // 01 OVERSEAS BLOG  (左上 -> 向左外展)
  [ 0.00,  1.66, -37.0], // 02 CHINA BLOG     (天顶正中 -> 向上外展)
  [ 2.42,  1.52, -36.8], // 03 Axis lexis-menu (右上 -> 向右外展)
  [-2.78, -0.68, -37.0], // 04 X              (左翼 -> 向左外展)
  [-1.48, -1.78, -36.6], // 05 GitHub         (左下 -> 向左外展)
  [ 1.48, -1.78, -36.6], // 06 Douyin         (右下 -> 向右外展)
  [ 2.78, -0.68, -37.0], // 07 Discord        (右翼 -> 向右外展)
];

const STAR_VERT = /* glsl */ `
  attribute float aIndex;
  uniform float uTime;
  uniform float uDpr;
  uniform float uOpacity;
  uniform float uActive[7];
  varying float vGlow;
  varying float vOpacity;

  void main() {
    int idx = int(aIndex + 0.5);
    float act = 0.0;
    for (int i = 0; i < 7; i++) {
      if (i == idx) act = uActive[i];
    }
    vec3 p = position;
    p.y += sin(uTime * 0.7 + aIndex * 1.4) * 0.065;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float baseSize = mix(22.0, 52.0, act) * uDpr;
    gl_PointSize = clamp(baseSize * (10.0 / max(2.0, -mv.z)), 8.0, 64.0 * uDpr);
    vGlow = act;
    vOpacity = uOpacity;
  }
`;

const STAR_FRAG = /* glsl */ `
  precision highp float;
  varying float vGlow;
  varying float vOpacity;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p);
    if (r > 0.5) discard;
    float core = 1.0 - smoothstep(0.02, 0.16, r);
    float halo = exp(-r * r * 18.0) * (0.50 + vGlow * 0.90);
    float spike = (exp(-abs(p.x) * 32.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 5.0)) * (0.42 + vGlow * 1.05);
    vec3 col = mix(vec3(0.90, 0.92, 0.98), vec3(1.45, 1.12, 0.56), vGlow);
    float a = (core + halo + spike) * vOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;

export class ConstellationStage {
  readonly group = new Group();
  readonly projected: ProjectedStar[] = STAR_NODES.map(() => ({ x: 0, y: 0, visible: false }));
  private readonly stars: Points<BufferGeometry, ShaderMaterial>;
  private readonly webLines: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly activeBeam: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly astrolabeRing: LineLoop<BufferGeometry, LineBasicMaterial>;
  private readonly activeWeights = new Float32Array(7);
  private readonly projVec = new Vector3();
  private hoveredLink = -1;

  constructor() {
    // 1. 七颗主星
    const pos = new Float32Array(7 * 3);
    const idx = new Float32Array(7);
    for (let i = 0; i < 7; i++) {
      pos[i * 3] = STAR_NODES[i][0];
      pos[i * 3 + 1] = STAR_NODES[i][1];
      pos[i * 3 + 2] = STAR_NODES[i][2];
      idx[i] = i;
    }
    const starGeo = new BufferGeometry();
    starGeo.setAttribute('position', new BufferAttribute(pos, 3));
    starGeo.setAttribute('aIndex', new BufferAttribute(idx, 1));
    const starMat = new ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDpr: { value: 1 },
        uOpacity: { value: 0 },
        uActive: { value: this.activeWeights },
      },
    });
    this.stars = new Points(starGeo, starMat);
    this.stars.renderOrder = 9;

    // 2. 极轻常驻星座外环连线（在 3D Axis 外侧勾勒星图框架，绝不穿切字标核心）
    const pairs: [number, number][] = [
      [0, 1], [1, 2], [2, 6], [6, 5], [5, 4], [4, 3], [3, 0],
    ];
    const linePos = new Float32Array(pairs.length * 6);
    for (let i = 0; i < pairs.length; i++) {
      const a = STAR_NODES[pairs[i][0]];
      const b = STAR_NODES[pairs[i][1]];
      linePos[i * 6] = a[0]; linePos[i * 6 + 1] = a[1]; linePos[i * 6 + 2] = a[2];
      linePos[i * 6 + 3] = b[0]; linePos[i * 6 + 4] = b[1]; linePos[i * 6 + 5] = b[2];
    }
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute('position', new BufferAttribute(linePos, 3));
    this.webLines = new LineSegments(
      lineGeo,
      new LineBasicMaterial({ color: 0xc8ac78, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.webLines.renderOrder = 8;

    // 3. 悬停高亮轴心引力光束（从 3D Axis 中心 (0, 0.20, -35.8) 直指当前悬停恒星）
    const beamPos = new Float32Array([0, 0.20, -35.8, 0, 0.20, -35.8]);
    const beamGeo = new BufferGeometry();
    beamGeo.setAttribute('position', new BufferAttribute(beamPos, 3));
    this.activeBeam = new LineSegments(
      beamGeo,
      new LineBasicMaterial({ color: 0xf0c26c, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
    );
    this.activeBeam.renderOrder = 10;

    // 4. 极细天球仪椭圆星环（在 3D Axis 后方缓慢自转，强化浑天星图仪式感）
    const segs = 128;
    const ringPos = new Float32Array(segs * 3);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      ringPos[i * 3] = Math.cos(a) * 2.94;
      ringPos[i * 3 + 1] = Math.sin(a) * 1.78;
      ringPos[i * 3 + 2] = 0;
    }
    const ringGeo = new BufferGeometry();
    ringGeo.setAttribute('position', new BufferAttribute(ringPos, 3));
    this.astrolabeRing = new LineLoop(
      ringGeo,
      new LineBasicMaterial({ color: 0xd8b26a, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.astrolabeRing.position.set(0, 0.12, -37.5);
    this.astrolabeRing.rotation.set(0.18, -0.06, -0.14);
    this.astrolabeRing.renderOrder = 7;

    this.group.add(this.astrolabeRing, this.webLines, this.activeBeam, this.stars);
  }

  setHoveredLink(index: number): [number, number] {
    this.hoveredLink = index;
    if (index < 0 || index >= STAR_NODES.length) return [0, 0];
    const node = STAR_NODES[index];
    const attr = this.activeBeam.geometry.getAttribute('position') as BufferAttribute;
    attr.setXYZ(1, node[0], node[1], node[2]);
    attr.needsUpdate = true;
    return [node[0] / 4.2, node[1] / 2.6];
  }

  update(progress: number, time: number, dt: number, dpr: number, reducedMotion: boolean): void {
    const alpha = smoother(timeline.constellationEnter[0], timeline.constellationEnter[1], progress);
    this.group.visible = alpha > 0.005;
    if (!this.group.visible) return;

    const damp = 1 - Math.exp(-9 * Math.min(Math.max(dt, 0.001), 0.1));
    let peak = 0;
    for (let i = 0; i < 7; i++) {
      const target = this.hoveredLink === i ? 1 : 0;
      this.activeWeights[i] += (target - this.activeWeights[i]) * damp;
      if (this.activeWeights[i] > peak) peak = this.activeWeights[i];
    }

    const t = reducedMotion ? 0 : time;
    if (this.hoveredLink >= 0) {
      const node = STAR_NODES[this.hoveredLink];
      const dy = Math.sin(t * 0.7 + this.hoveredLink * 1.4) * 0.065;
      const attr = this.activeBeam.geometry.getAttribute('position') as BufferAttribute;
      attr.setXYZ(1, node[0], node[1] + dy, node[2]);
      attr.needsUpdate = true;
    }

    const u = this.stars.material.uniforms;
    u.uTime.value = t;
    u.uDpr.value = dpr;
    u.uOpacity.value = alpha * 0.96;
    this.webLines.material.opacity = alpha * (0.14 - peak * 0.05);
    this.astrolabeRing.material.opacity = alpha * 0.11;
    this.astrolabeRing.rotation.z = -0.14 + t * 0.018;
    this.activeBeam.material.opacity = alpha * peak * 0.72;
  }

  /** 将 7 颗实时呼吸浮动的 3D 恒星精准投影到屏幕像素坐标，驱动无框交互星标 */
  projectToScreen(camera: Camera, time: number, reducedMotion: boolean): void {
    if (!this.group.visible) {
      for (const p of this.projected) p.visible = false;
      return;
    }
    const t = reducedMotion ? 0 : time;
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < STAR_NODES.length; i++) {
      const n = STAR_NODES[i];
      const dy = Math.sin(t * 0.7 + i * 1.4) * 0.065;
      this.projVec.set(n[0], n[1] + dy, n[2]).project(camera);
      const out = this.projected[i];
      out.visible = this.projVec.z >= -1 && this.projVec.z <= 1;
      out.x = (this.projVec.x * 0.5 + 0.5) * w;
      out.y = (-this.projVec.y * 0.5 + 0.5) * h;
    }
  }

  dispose(): void {
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.webLines.geometry.dispose();
    this.webLines.material.dispose();
    this.activeBeam.geometry.dispose();
    this.activeBeam.material.dispose();
    this.astrolabeRing.geometry.dispose();
    this.astrolabeRing.material.dispose();
  }
}
