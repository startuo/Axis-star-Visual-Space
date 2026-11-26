import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, Scene, ShaderMaterial, Vector2, Vector3, type Camera } from 'three';
import { smooth, timeline } from '../../config/timeline';
import fragmentShader from '../particles/shaders/particles.frag.glsl?raw';
import pointerShader from '../particles/shaders/pointer.glsl?raw';
import vertexShader from './star.vert.glsl?raw';
import { starGlyphTargets } from './starGlyphTargets';

export class StarTitle {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  private activeCount = 14000;
  private readonly projected = new Vector3();
  language = 0;
  proximity = false;
  glyphRevision = 0;
  get count(): number { return this.activeCount; }

  constructor(scene: Scene) {
    // Font load has a bounded wait; late arrival updates these same attributes.
    const targets = starGlyphTargets();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(targets.position, 3));
    geometry.setAttribute('aChinese', new BufferAttribute(targets.chinese, 3));
    geometry.setAttribute('aRandom', new BufferAttribute(targets.random, 1));
    geometry.setAttribute('aPhase', new BufferAttribute(targets.phase, 1));
    geometry.setAttribute('aSize', new BufferAttribute(targets.size, 1));
    const material = new ShaderMaterial({
      vertexShader: vertexShader.replace('#include <axis_pointer>', pointerShader), fragmentShader,
      transparent: true, depthTest: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: {
        uFormation: { value: 0 }, uOrbit: { value: 0 }, uExit: { value: 0 }, uOpacity: { value: 0 },
        uTime: { value: 0 }, uReduced: { value: 0 }, uMobile: { value: 0 }, uDpr: { value: 1 },
        uDensity: { value: 1 }, uShimmer: { value: 1 }, uLanguage: { value: 0 },
        uPointer: { value: new Vector3() }, uPointerStrength: { value: 0 },
        uPointerRadius: { value: 0.75 }, uPointerVelocity: { value: new Vector2() },
      },
    });
    this.object = new Points(geometry, material);
    this.object.name = 'Bilingual greeting particle orbit';
    this.object.renderOrder = 3;
    this.object.frustumCulled = false;
    this.object.visible = false;
    this.object.onBeforeRender = renderer => { material.uniforms.uDpr.value = renderer.getPixelRatio(); };
    scene.add(this.object);
  }

  update(progress: number, time: number, reducedMotion: boolean, mobile: boolean): void {
    const u = this.object.material.uniforms;
    const formation = smooth(...timeline.starFormation, progress);
    const exit = smooth(...timeline.starExit, progress);
    u.uOpacity.value = smooth(timeline.star[0], timeline.starFormation[0] + (timeline.starFormation[1] - timeline.starFormation[0]) * 0.38, progress) * (1 - exit);
    u.uFormation.value = reducedMotion ? 1 : formation;
    u.uOrbit.value = reducedMotion ? 1 : smooth(...timeline.starOrbit, progress);
    u.uExit.value = reducedMotion ? 0 : exit;
    u.uTime.value = time;
    u.uReduced.value = reducedMotion ? 1 : 0;
    u.uMobile.value = mobile ? 1 : 0;
    u.uDensity.value = Math.min(1.6, Math.sqrt(14000 / this.activeCount));
    this.object.visible = u.uOpacity.value > 0.001;
  }

  setCount(globalCount: number): void {
    const mobile = innerWidth < 800 || matchMedia('(pointer: coarse)').matches;
    this.activeCount = Math.floor(Math.min(mobile ? 4200 : 14000, Math.max(2000, globalCount * 0.27)) / 4) * 4;
    this.object.geometry.setDrawRange(0, this.activeCount);
  }

  setShimmer(enabled: boolean): void { this.object.material.uniforms.uShimmer.value = enabled ? 1 : 0; }

  resampleGlyphs(): void {
    const geometry = this.object.geometry;
    const position = geometry.getAttribute('position') as BufferAttribute;
    const chinese = geometry.getAttribute('aChinese') as BufferAttribute;
    const targets = starGlyphTargets(position.count);
    (position.array as Float32Array).set(targets.position);
    (chinese.array as Float32Array).set(targets.chinese);
    position.needsUpdate = chinese.needsUpdate = true;
    this.glyphRevision++;
  }

  interact(x: number, y: number, active: boolean, camera: Camera, dt: number, reduced: boolean, mobile: boolean): void {
    this.projected.set(0, -.16, 3).project(camera);
    const centerY = this.projected.y;
    this.projected.set(2.8, .55, 3).project(camera);
    const dx = x / Math.max(.1, Math.abs(this.projected.x));
    const dy = (y - centerY) / Math.max(.10, Math.abs(this.projected.y - centerY) * 1.5);
    this.proximity = active && !mobile && !reduced && this.object.visible && dx * dx + dy * dy < 1;
    this.language += ((this.proximity ? 1 : 0) - this.language) * (1 - Math.exp(-5 * dt));
    if (reduced || mobile) this.language = 0;
    this.object.material.uniforms.uLanguage.value = this.language;
  }

  setPointer(position: Vector3, strength: number, radius: number, velocity: Vector2): void {
    const u = this.object.material.uniforms;
    u.uPointer.value.copy(position); u.uPointerStrength.value = strength;
    u.uPointerRadius.value = radius; u.uPointerVelocity.value.copy(velocity);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.geometry.dispose(); this.object.material.dispose();
  }
}
