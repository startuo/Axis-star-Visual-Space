import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, Scene, ShaderMaterial, Vector2, Vector3 } from 'three';
import { createRandom } from './particles/targets';
import fragmentShader from './particles/shaders/particles.frag.glsl?raw';
import pointerShader from './particles/shaders/pointer.glsl?raw';

/** One small, persistent population. It never participates in narrative morphs. */
export class AmbientStars {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  count = 1800;
  constructor(scene: Scene) {
    const random = createRandom(0x41535452);
    const positions = new Float32Array(1800 * 3);
    const seeds = new Float32Array(1800);
    for (let i = 0; i < 1800; i++) {
      positions[i * 3] = (random() - .5) * 2.15;
      positions[i * 3 + 1] = (random() - .5) * 2.15;
      positions[i * 3 + 2] = -16 - random() * 32;
      seeds[i] = random();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: AdditiveBlending, fragmentShader,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime, uReduced, uMobile, uDpr, uAspect, uShimmer, uQuiet;
        varying float vAlpha, vHero;
        ${pointerShader}
        void main() {
          vec4 p=vec4(position.x*uAspect*(-position.z)*.38386, position.y*(-position.z)*.38386, position.z, 1.);
          if(uReduced<.5) p.xy+=vec2(sin(uTime*.018+aSeed*30.),cos(uTime*.012+aSeed*19.))*.18;
          vAlpha=(.22+aSeed*.40)*uQuiet;
          if(uReduced<.5 && uShimmer>.5) vAlpha*=.86+.14*sin(uTime*.55+aSeed*40.);
          applyPointerField(p,vAlpha);
          gl_Position=projectionMatrix*p;
          gl_PointSize=(.8+aSeed*1.25)*uDpr;
          vHero=step(.96,aSeed);
        }`,
      uniforms: {
        uTime: { value: 0 }, uReduced: { value: 0 }, uMobile: { value: 0 }, uDpr: { value: 1 },
        uAspect: { value: 1 }, uShimmer: { value: 1 }, uQuiet: { value: 1 },
        uPointer: { value: new Vector3() }, uPointerStrength: { value: 0 }, uPointerRadius: { value: .74 }, uPointerVelocity: { value: new Vector2() },
      },
    });
    this.object = new Points(geometry, material);
    this.object.name = 'Persistent ambient stardust';
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
    scene.add(this.object);
  }
  update(time: number, reduced: boolean, mobile: boolean, dpr: number, globalCount: number, shimmer: boolean, footer: number, pointer: Vector3, strength: number, velocity: Vector2): void {
    const u = this.object.material.uniforms;
    this.count = Math.min(mobile ? 650 : 1800, Math.round(globalCount * .045));
    this.object.geometry.setDrawRange(0, this.count);
    u.uTime.value = time; u.uReduced.value = Number(reduced); u.uMobile.value = Number(mobile);
    u.uDpr.value = dpr; u.uAspect.value = innerWidth / innerHeight;
    u.uShimmer.value = Number(shimmer); u.uQuiet.value = 1 - footer * .35;
    u.uPointer.value.copy(pointer); u.uPointerStrength.value = strength * .16; u.uPointerVelocity.value.copy(velocity);
  }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}
