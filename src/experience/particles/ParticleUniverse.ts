import { AdditiveBlending, BufferAttribute, BufferGeometry, Matrix4, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import { smooth, timeline } from '../../config/timeline';
import { earthRotation } from '../earth/earthTargets';
import { galaxyTargets } from '../galaxy/galaxyTargets';
import { validateLogoTargets } from '../logo/LogoTargets';
import { createRandom, scatterTargets } from './targets';
import vertexShader from './shaders/particles.vert.glsl?raw';
import fragmentShader from './shaders/particles.frag.glsl?raw';
import pointerShader from './shaders/pointer.glsl?raw';

export class ParticleUniverse {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  private readonly maximum: number;
  private count: number;
  private activeCrystal = -1;
  private previousTime = 0;
  private readonly crystalGlow = new Float32Array(7);

  constructor(logoTargets: Float32Array, earthTargets: Float32Array, count: number) {
    validateLogoTargets(logoTargets);
    this.maximum = Math.min(logoTargets.length, earthTargets.length) / 3;
    const geometry = new BufferGeometry();
    const scatter = scatterTargets(this.maximum);
    geometry.setAttribute('position', new BufferAttribute(scatter, 3));
    geometry.setAttribute('aScatter', new BufferAttribute(scatter, 3));
    geometry.setAttribute('aEarth', new BufferAttribute(earthTargets, 3));
    geometry.setAttribute('aGalaxy', new BufferAttribute(galaxyTargets(this.maximum), 3));
    geometry.setAttribute('aLogo', new BufferAttribute(logoTargets, 3));
    const random = createRandom(0x53544152);
    const values = new Float32Array(this.maximum), sizes = new Float32Array(this.maximum);
    const phases = new Float32Array(this.maximum), depths = new Float32Array(this.maximum);
    for (let i = 0; i < this.maximum; i++) {
      const value = random();
      values[i] = value;
      sizes[i] = value < 0.7 ? 0.10 + random() * 0.07 : value < 0.95 ? 0.17 + random() * 0.10 : 0.3 + random() * 0.19;
      phases[i] = random() * Math.PI * 2;
      depths[i] = random();
    }
    geometry.setAttribute('aRandom', new BufferAttribute(values, 1));
    geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new BufferAttribute(phases, 1));
    geometry.setAttribute('aDepthSeed', new BufferAttribute(depths, 1));
    const material = new ShaderMaterial({
      vertexShader: vertexShader.replace('#include <axis_pointer>', pointerShader), fragmentShader, transparent: true, depthWrite: false, depthTest: true,
      blending: AdditiveBlending,
      uniforms: {
        uEarth: { value: 0 }, uGalaxy: { value: 0 }, uDisperse: { value: 0 }, uLogo: { value: 0 },
        uFooter: { value: 0 }, uStarHero: { value: 0 }, uTime: { value: 0 }, uRotation: { value: 0 }, uReduced: { value: 0 },
        uDpr: { value: 1 }, uDensity: { value: 1 }, uMobile: { value: 0 }, uShimmer: { value: 1 },
        uHover: { value: new Vector3() }, uHoverStrength: { value: 0 },
        uCrystals: { value: Array.from({ length: 7 }, () => new Matrix4()) },
        uCrystalStrength: { value: 0 }, uContentScale: { value: 1 },
        uCrystalGlow: { value: this.crystalGlow },
        uPointer: { value: new Vector3() }, uPointerStrength: { value: 0 },
        uPointerRadius: { value: 0.75 }, uPointerVelocity: { value: new Vector2() },
      },
    });
    this.object = new Points(geometry, material);
    this.object.name = 'Continuous particle universe';
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
    this.count = count;
    this.setCount(count);
  }

  update(progress: number, time: number, reducedMotion: boolean, mobile: boolean, dpr: number): void {
    const u = this.object.material.uniforms;
    u.uEarth.value = smooth(...timeline.earth, progress);
    u.uGalaxy.value = smooth(...timeline.galaxy, progress);
    u.uDisperse.value = smooth(...timeline.disperse, progress);
    u.uLogo.value = smooth(...timeline.logo, progress);
    u.uFooter.value = smooth(...timeline.footer, progress);
    u.uStarHero.value = smooth(timeline.starFormation[0], timeline.starOrbit[1], progress) * (1 - smooth(...timeline.starExit, progress));
    u.uTime.value = time;
    u.uRotation.value = earthRotation(progress, time, reducedMotion);
    u.uReduced.value = reducedMotion ? 1 : 0;
    u.uDpr.value = dpr;
    u.uMobile.value = mobile ? 1 : 0;
    u.uDensity.value = Math.min(1.5, Math.sqrt(40_000 / this.count));
    u.uCrystalStrength.value = smooth(...timeline.crystals, progress);
    u.uContentScale.value = this.object.scale.x;
    const hoverDamping = 1 - Math.exp(-8 * Math.min(0.1, Math.max(0, time - this.previousTime)));
    this.previousTime = time;
    for (let i = 0; i < 7; i++) this.crystalGlow[i] += ((this.activeCrystal === i ? 1 : 0) - this.crystalGlow[i]) * hoverDamping;
  }

  setCrystalMatrices(matrices: Matrix4[]): void { this.object.material.uniforms.uCrystals.value = matrices; }

  setActiveCrystal(index: number): void { this.activeCrystal = index; }

  setPointer(position: Vector3, strength: number, radius: number, velocity: Vector2): void {
    const u = this.object.material.uniforms;
    u.uPointer.value.copy(position); u.uPointerStrength.value = strength;
    u.uPointerRadius.value = radius; u.uPointerVelocity.value.copy(velocity);
  }

  setCount(count: number): void {
    this.count = Math.max(1, Math.min(this.maximum, Math.floor(count)));
    this.object.geometry.setDrawRange(0, this.count);
  }

  setShimmer(enabled: boolean): void {
    this.object.material.uniforms.uShimmer.value = enabled ? 1 : 0;
  }

  setHover(position: Vector3, strength: number): void {
    this.object.material.uniforms.uHover.value.copy(position);
    this.object.material.uniforms.uHoverStrength.value = strength;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
