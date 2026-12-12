import { Group, Mesh, SRGBColorSpace, type BufferGeometry, type Texture } from 'three';
import { bell, smooth, smoother, timeline } from '../config/timeline';
import { createMarbleSculptureMaterial, type MarbleUniforms } from './MarbleShader';

/**
 * 第二幕核心主角：丹麦国家美术馆（SMK）10 万面真 3D 扫描《米开朗基罗大卫头像》
 * - V2.4 支持两级渐进流式挂载（首屏无需等待大卫 GLB 即可揭幕，后台静默就绪）
 * - 入场逆向粒子结晶凝聚，中段 140° 电影级绕飞，退场二次风化入星海
 */
export class DavidStage {
  readonly group = new Group();
  private mesh: Mesh | null = null;
  private uniforms: MarbleUniforms | null = null;
  currentX = 0.22;

  constructor(geometry?: BufferGeometry, normalMap?: Texture, aoMap?: Texture) {
    this.group.position.set(0.22, -0.06, 0.0);
    this.group.visible = false;
    if (geometry && normalMap && aoMap) {
      this.attachModel(geometry, normalMap, aoMap);
    }
  }

  attachModel(geometry: BufferGeometry, normalMap: Texture, aoMap: Texture): void {
    if (this.mesh) return;
    normalMap.flipY = false;
    aoMap.flipY = false;
    aoMap.colorSpace = SRGBColorSpace;
    if (!geometry.getAttribute('uv1') && geometry.getAttribute('uv')) {
      geometry.setAttribute('uv1', geometry.getAttribute('uv'));
    }

    const { material, uniforms } = createMarbleSculptureMaterial({
      color: 0xe3dace,
      normalMap,
      aoMap,
      aoMapIntensity: 1.18,
      roughness: 0.66,
      normalScale: 1.38,
      dissolveHeightSpan: 3.3,
    });
    this.uniforms = uniforms;
    this.mesh = new Mesh(geometry, material);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 4;
    this.mesh.rotation.y = 0.0;
    this.group.add(this.mesh);
  }

  update(progress: number, time: number, reducedMotion: boolean, mobile: boolean): void {
    const centerShift = smoother(0.35, 0.45, progress);
    const xPos = (mobile ? 0 : 0.22) * (1 - centerShift);
    this.currentX = xPos;

    if (!this.mesh || !this.uniforms) {
      this.group.visible = false;
      return;
    }

    const condense = smoother(timeline.davidCondense[0], timeline.davidCondense[1], progress);
    const condenseDissolve = 1 - condense;
    const exitDissolve = smoother(timeline.davidDissolve[0], timeline.davidDissolve[1], progress);
    const dissolve = Math.max(condenseDissolve, exitDissolve);

    const enterAlpha = smooth(timeline.davidCondense[0] - 0.005, timeline.davidCondense[0] + 0.015, progress);
    const exitAlpha = 1 - smooth(0.515, 0.542, progress);
    const alpha = enterAlpha * exitAlpha;
    const eclipse = smoother(timeline.eclipse[0], timeline.eclipse[1], progress);

    this.group.visible = alpha > 0.005 && dissolve < 0.996;
    if (!this.group.visible) return;

    const scale = mobile ? 0.86 : 1.06;
    this.group.scale.setScalar(scale);
    const yFloat = reducedMotion ? 0 : Math.sin(time * 0.65) * 0.032;
    this.group.position.set(xPos, -0.06 + yFloat, 0.0);

    const breatheRot = reducedMotion ? 0 : Math.sin(time * 0.32) * 0.035;
    this.mesh.rotation.y = breatheRot;

    this.uniforms.uFade.value = alpha;
    this.uniforms.uDissolve.value = dissolve;
    const condenseGlow = bell(0.21, 0.24, 0.26, 0.29, progress) * 0.32;
    this.uniforms.uEclipse.value = Math.min(1, eclipse * 1.2 + bell(0.42, 0.47, 0.48, 0.54, progress) * 0.52 + condenseGlow);
    this.uniforms.uTime.value = reducedMotion ? 0 : time;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    (this.mesh?.material as { dispose: () => void } | undefined)?.dispose();
  }
}
