import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Points,
  ShaderMaterial,
} from 'three';
import { smoother, timeline } from '../config/timeline';

/**
 * 终章七重坐标星辰与星轨连线（与 7 个真实外链双向共振）
 * 位于 z = -37 深空舞台，悬停页脚任一外链时对应恒星绽放鎏金星芒并点亮轴心光轨。
 */
export const STAR_NODES: readonly [number, number, number][] = [
  [-4.4, 2.1, -36.8],  // 01 OVERSEAS BLOG
  [-1.9, 2.8, -37.6],  // 02 CHINA BLOG
  [1.6, 2.5, -36.4],   // 03 Axis lexis-menu
  [4.5, 1.7, -37.2],   // 04 X
  [-3.8, -2.3, -37.4], // 05 GitHub
  [0.2, -2.9, -36.6],  // 06 Douyin
  [4.1, -2.1, -37.0],  // 07 Discord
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
    p.y += sin(uTime * 0.7 + aIndex * 1.4) * 0.08;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float baseSize = mix(18.0, 44.0, act) * uDpr;
    gl_PointSize = clamp(baseSize * (10.0 / max(2.0, -mv.z)), 6.0, 56.0 * uDpr);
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
    float halo = exp(-r * r * 18.0) * (0.45 + vGlow * 0.85);
    float spike = (exp(-abs(p.x) * 32.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 5.0)) * (0.35 + vGlow * 0.95);
    vec3 col = mix(vec3(0.86, 0.89, 0.96), vec3(1.38, 1.08, 0.58), vGlow);
    float a = (core + halo + spike) * vOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;

export class ConstellationStage {
  readonly group = new Group();
  private readonly stars: Points<BufferGeometry, ShaderMaterial>;
  private readonly webLines: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly activeBeam: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly activeWeights = new Float32Array(7);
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

    // 2. 极轻常驻星座连线
    const pairs: [number, number][] = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 6], [6, 3], [1, 5]];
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
      new LineBasicMaterial({ color: 0xbda474, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.webLines.renderOrder = 8;

    // 3. 悬停高亮轴心连线（从中心轴 (0, 0, -37) 直指当前悬停恒星）
    const beamPos = new Float32Array([0, 0, -37.0, 0, 0, -37.0]);
    const beamGeo = new BufferGeometry();
    beamGeo.setAttribute('position', new BufferAttribute(beamPos, 3));
    this.activeBeam = new LineSegments(
      beamGeo,
      new LineBasicMaterial({ color: 0xe8bc6b, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
    );
    this.activeBeam.renderOrder = 10;

    this.group.add(this.webLines, this.activeBeam, this.stars);
  }

  setHoveredLink(index: number): [number, number] {
    this.hoveredLink = index;
    if (index < 0 || index >= STAR_NODES.length) return [0, 0];
    const node = STAR_NODES[index];
    const attr = this.activeBeam.geometry.getAttribute('position') as BufferAttribute;
    attr.setXYZ(1, node[0], node[1], node[2]);
    attr.needsUpdate = true;
    return [node[0] / 4.5, node[1] / 3.0];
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

    const u = this.stars.material.uniforms;
    u.uTime.value = reducedMotion ? 0 : time;
    u.uDpr.value = dpr;
    u.uOpacity.value = alpha * 0.92;
    this.webLines.material.opacity = alpha * 0.16;
    this.activeBeam.material.opacity = alpha * peak * 0.62;
  }

  dispose(): void {
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.webLines.geometry.dispose();
    this.webLines.material.dispose();
    this.activeBeam.geometry.dispose();
    this.activeBeam.material.dispose();
  }
}
