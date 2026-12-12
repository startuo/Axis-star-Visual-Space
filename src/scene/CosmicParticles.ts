import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { bell, smoother, timeline } from '../config/timeline';
import vertShader from './shaders/cosmicParticles.vert.glsl?raw';
import fragShader from './shaders/cosmicParticles.frag.glsl?raw';

function createRandom(seed = 0x53544152): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleSeraphSurface(geometry: BufferGeometry, count: number): Float32Array {
  const posAttr = geometry.getAttribute('position');
  const idxAttr = geometry.getIndex();
  const out = new Float32Array(count * 3);
  if (!posAttr) return out;

  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
  const cdf = new Float64Array(triCount);
  let totalArea = 0;

  for (let t = 0; t < triCount; t++) {
    const ia = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const ib = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const ic = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    const ax = posAttr.getX(ia), ay = posAttr.getY(ia), az = posAttr.getZ(ia);
    const e1x = posAttr.getX(ib) - ax, e1y = posAttr.getY(ib) - ay, e1z = posAttr.getZ(ib) - az;
    const e2x = posAttr.getX(ic) - ax, e2y = posAttr.getY(ic) - ay, e2z = posAttr.getZ(ic) - az;
    const area = 0.5 * Math.hypot(
      e1y * e2z - e1z * e2y,
      e1z * e2x - e1x * e2z,
      e1x * e2y - e1y * e2x,
    );
    totalArea += area;
    cdf[t] = totalArea;
  }

  const rand = createRandom(0x53455241);
  for (let i = 0; i < count; i++) {
    const pick = rand() * totalArea;
    let lo = 0;
    let hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < pick) lo = mid + 1;
      else hi = mid;
    }
    const ia = idxAttr ? idxAttr.getX(lo * 3) : lo * 3;
    const ib = idxAttr ? idxAttr.getX(lo * 3 + 1) : lo * 3 + 1;
    const ic = idxAttr ? idxAttr.getX(lo * 3 + 2) : lo * 3 + 2;
    let r1 = rand();
    let r2 = rand();
    if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const r0 = 1 - r1 - r2;

    const i3 = i * 3;
    out[i3] = posAttr.getX(ia) * r0 + posAttr.getX(ib) * r1 + posAttr.getX(ic) * r2;
    out[i3 + 1] = posAttr.getY(ia) * r0 + posAttr.getY(ib) * r1 + posAttr.getY(ic) * r2;
    out[i3 + 2] = posAttr.getZ(ia) * r0 + posAttr.getZ(ib) * r1 + posAttr.getZ(ic) * r2;
  }
  return out;
}

/**
 * 贯穿五幕的 60,000 单 Points GPU 粒子宇宙（V2.4 支持后台流式就地写入大卫与双手点云，零新增显存分配）
 */
export class CosmicParticles {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  private readonly maxCount = 60000;
  private activeCount = 60000;
  private readonly scPosAttr: BufferAttribute;
  private readonly scColAttr: BufferAttribute;
  private readonly hdPosAttr: BufferAttribute;
  private readonly hdColAttr: BufferAttribute;
  private readonly depthAttr: BufferAttribute;

  constructor(
    seraphGeometry: BufferGeometry,
    initialCount: number,
    davidBin?: Float32Array,
    handsBin?: Float32Array,
  ) {
    const rand = createRandom(0x41585632);
    const seraphSampleCount = 42000;
    const seraphRaw = sampleSeraphSurface(seraphGeometry, seraphSampleCount);

    const dummyPos = new Float32Array(this.maxCount * 3);
    const seraphPos = new Float32Array(this.maxCount * 3);
    const scPos = new Float32Array(this.maxCount * 3);
    const scCol = new Float32Array(this.maxCount * 3);
    const hdPos = new Float32Array(this.maxCount * 3);
    const hdCol = new Float32Array(this.maxCount * 3);
    const cosmosPos = new Float32Array(this.maxCount * 3);
    const depth = new Float32Array(this.maxCount);
    const seed = new Float32Array(this.maxCount);
    const size = new Float32Array(this.maxCount);

    for (let i = 0; i < this.maxCount; i++) {
      const i3 = i * 3;
      const srOff = (i % seraphSampleCount) * 3;
      seraphPos[i3] = seraphRaw[srOff];
      seraphPos[i3 + 1] = seraphRaw[srOff + 1];
      seraphPos[i3 + 2] = seraphRaw[srOff + 2];

      // 后台流式点云未抵达前，先以温润大理石默认坐标兜底，零空洞
      scPos[i3] = seraphRaw[srOff] * 0.72;
      scPos[i3 + 1] = seraphRaw[srOff + 1] * 0.72;
      scPos[i3 + 2] = seraphRaw[srOff + 2] * 0.72;
      scCol[i3] = 0.90;
      scCol[i3 + 1] = 0.85;
      scCol[i3 + 2] = 0.76;

      hdCol[i3] = 0.92;
      hdCol[i3 + 1] = 0.84;
      hdCol[i3 + 2] = 0.68;

      const z = 3.0 - Math.pow(rand(), 0.92) * 51.0;
      const isNebulaArm = rand() < 0.56;
      if (isNebulaArm) {
        const arm = i % 3;
        const twist = -z * 0.24 + (arm * Math.PI * 2) / 3;
        const radial = 1.7 + Math.pow(rand(), 0.72) * 10.5;
        const spread = (rand() - 0.5) * 2.6;
        cosmosPos[i3] = Math.cos(twist) * radial + spread;
        cosmosPos[i3 + 1] = Math.sin(twist) * radial * 0.62 + (rand() - 0.5) * 2.2;
        cosmosPos[i3 + 2] = z;
      } else {
        const angle = rand() * Math.PI * 2;
        const r = 2.8 + Math.sqrt(rand()) * 20.0;
        cosmosPos[i3] = Math.cos(angle) * r;
        cosmosPos[i3 + 1] = Math.sin(angle) * r * 0.68;
        cosmosPos[i3 + 2] = z;
      }

      dummyPos[i3] = cosmosPos[i3];
      dummyPos[i3 + 1] = cosmosPos[i3 + 1];
      dummyPos[i3 + 2] = cosmosPos[i3 + 2];

      depth[i] = rand();
      const uSeed = rand();
      seed[i] = uSeed;
      size[i] = uSeed < 0.72 ? 0.14 + rand() * 0.12 : uSeed < 0.94 ? 0.28 + rand() * 0.18 : 0.48 + rand() * 0.28;
    }

    this.scPosAttr = new BufferAttribute(scPos, 3);
    this.scColAttr = new BufferAttribute(scCol, 3);
    this.hdPosAttr = new BufferAttribute(hdPos, 3);
    this.hdColAttr = new BufferAttribute(hdCol, 3);
    this.depthAttr = new BufferAttribute(depth, 1);

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(dummyPos, 3));
    geometry.setAttribute('aSeraphPos', new BufferAttribute(seraphPos, 3));
    geometry.setAttribute('aSculpturePos', this.scPosAttr);
    geometry.setAttribute('aSculptureColor', this.scColAttr);
    geometry.setAttribute('aHandPos', this.hdPosAttr);
    geometry.setAttribute('aHandColor', this.hdColAttr);
    geometry.setAttribute('aCosmosPos', new BufferAttribute(cosmosPos, 3));
    geometry.setAttribute('aDepth', this.depthAttr);
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));
    geometry.setAttribute('aSize', new BufferAttribute(size, 1));

    const material = new ShaderMaterial({
      vertexShader: vertShader,
      fragmentShader: fragShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDpr: { value: 1 },
        uMobile: { value: 0 },
        uReduced: { value: 0 },
        uMorphProgress: { value: 0 },
        uMorphSwirl: { value: 0 },
        uDavidOffsetX: { value: 0.22 },
        uDissolve: { value: 0 },
        uHandsBurst: { value: 0 },
        uCosmos: { value: 0 },
        uConstellation: { value: 0 },
        uEclipse: { value: 0 },
        uScrollVel: { value: 0 },
        uPointerWorld: { value: new Vector3() },
        uPointerStrength: { value: 0 },
        uPointerRadius: { value: 1.55 },
        uPointerVelocity: { value: new Vector2() },
      },
    });

    this.object = new Points(geometry, material);
    this.object.name = 'AXIS V2.4 Cosmic Particle Universe';
    this.object.frustumCulled = false;
    this.object.renderOrder = 6;
    this.setCount(initialCount);

    if (davidBin || handsBin) this.attachDeferred(davidBin, handsBin);
  }

  attachDeferred(davidBin?: Float32Array, handsBin?: Float32Array): void {
    if (davidBin && davidBin.length >= 8) {
      const scTotal = Math.floor(davidBin.length / 8);
      const scPos = this.scPosAttr.array as Float32Array;
      const scCol = this.scColAttr.array as Float32Array;
      const depth = this.depthAttr.array as Float32Array;
      for (let i = 0; i < this.maxCount; i++) {
        const i3 = i * 3;
        const sOff = (i % scTotal) * 8;
        scPos[i3] = davidBin[sOff];
        scPos[i3 + 1] = davidBin[sOff + 1];
        scPos[i3 + 2] = davidBin[sOff + 2];
        scCol[i3] = davidBin[sOff + 3];
        scCol[i3 + 1] = davidBin[sOff + 4];
        scCol[i3 + 2] = davidBin[sOff + 5];
        depth[i] = davidBin[sOff + 6];
      }
      this.scPosAttr.needsUpdate = true;
      this.scColAttr.needsUpdate = true;
      this.depthAttr.needsUpdate = true;
    }

    if (handsBin && handsBin.length >= 8) {
      const hdTotal = Math.floor(handsBin.length / 8);
      const hdPos = this.hdPosAttr.array as Float32Array;
      const hdCol = this.hdColAttr.array as Float32Array;
      for (let i = 0; i < this.maxCount; i++) {
        const i3 = i * 3;
        const hOff = (i % hdTotal) * 8;
        hdPos[i3] = handsBin[hOff] * 2.15;
        hdPos[i3 + 1] = handsBin[hOff + 1] * 2.15 + 0.04;
        hdPos[i3 + 2] = handsBin[hOff + 2] * 1.4 + 0.18;
        hdCol[i3] = handsBin[hOff + 3];
        hdCol[i3 + 1] = handsBin[hOff + 4];
        hdCol[i3 + 2] = handsBin[hOff + 5];
      }
      this.hdPosAttr.needsUpdate = true;
      this.hdColAttr.needsUpdate = true;
    }
  }

  get count(): number {
    return this.activeCount;
  }

  setCount(count: number): void {
    this.activeCount = Math.max(4000, Math.min(this.maxCount, Math.floor(count)));
    this.object.geometry.setDrawRange(0, this.activeCount);
  }

  update(
    progress: number,
    time: number,
    dpr: number,
    mobile: boolean,
    reducedMotion: boolean,
    scrollVelocity: number,
    davidOffsetX: number,
    pointerWorld: Vector3,
    pointerStrength: number,
    pointerVelocity: Vector2,
  ): void {
    const u = this.object.material.uniforms;
    u.uTime.value = time;
    u.uDpr.value = dpr;
    u.uMobile.value = mobile ? 1 : 0;
    u.uReduced.value = reducedMotion ? 1 : 0;
    u.uMorphProgress.value = smoother(timeline.seraphToDavidMorph[0], timeline.seraphToDavidMorph[1], progress);
    u.uMorphSwirl.value = bell(0.162, 0.205, 0.245, 0.288, progress);
    u.uDavidOffsetX.value = davidOffsetX;
    u.uDissolve.value = smoother(timeline.davidDissolve[0], timeline.davidDissolve[1] + 0.04, progress);
    u.uHandsBurst.value = smoother(timeline.handsDissolve[0] - 0.02, timeline.handsDissolve[1] + 0.03, progress);
    u.uCosmos.value = smoother(0.525, 0.645, progress);
    u.uConstellation.value = smoother(timeline.constellationEnter[0], timeline.constellationEnter[1], progress);
    u.uEclipse.value = smoother(timeline.eclipse[0], timeline.eclipse[1], progress);
    u.uScrollVel.value = scrollVelocity;
    u.uPointerWorld.value.copy(pointerWorld);
    u.uPointerStrength.value = pointerStrength;
    u.uPointerVelocity.value.copy(pointerVelocity);
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
