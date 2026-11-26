import { Group, Mesh, SRGBColorSpace, type BufferGeometry, type Texture } from 'three';
import { smooth, smoother, timeline } from '../config/timeline';
import { createMarbleSculptureMaterial, type MarbleUniforms } from './MarbleShader';

/**
 * 第一幕顶天立地主角：经 Taubin 保边平滑与法线精修后的真 3D 有翼胜利女神（seraph.glb）
 * - V2.2 解放中央画幅：居中放大至占视口高度 82%–88%，双翼展开撑起古典穹顶
 * - 退场时不再做生硬淡出，而是沿真实 3D 羽翼与衣褶燃起熔金风化边界，无缝交棒给 40,800 粒子旋涡
 */
export class SeraphSculpture {
  readonly group = new Group();
  private readonly mesh: Mesh;
  private readonly uniforms: MarbleUniforms;

  constructor(
    geometry: BufferGeometry,
    albedo: Texture,
    normalMap: Texture,
    roughnessMap: Texture,
  ) {
    albedo.flipY = false;
    albedo.colorSpace = SRGBColorSpace;
    normalMap.flipY = false;
    roughnessMap.flipY = false;

    const { material, uniforms } = createMarbleSculptureMaterial({
      color: 0xf0e9de,
      map: albedo,
      normalMap,
      roughnessMap,
      roughness: 0.74,
      normalScale: 0.96,
      dissolveHeightSpan: 4.8,
    });
    this.uniforms = uniforms;
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = 4;
    this.group.add(this.mesh);
  }

  update(
    progress: number,
    time: number,
    pointerX: number,
    reducedMotion: boolean,
    mobile: boolean,
    revealProgress = 1,
  ): void {
    const dissolve = smoother(timeline.seraphDissolve[0], timeline.seraphDissolve[1], progress);
    const tailFade = 1 - smooth(timeline.seraphDissolve[1] - 0.008, timeline.seraphDissolve[1] + 0.006, progress);
    this.group.visible = dissolve < 0.996 && tailFade > 0.005;
    if (!this.group.visible) return;

    const rev = reducedMotion ? 1 : smoother(0.0, 1.0, revealProgress);
    const scale = (mobile ? 1.24 : 1.66) * (0.94 + rev * 0.06);
    this.group.scale.setScalar(scale);

    const floatY = reducedMotion ? 0 : Math.sin(time * 0.72) * 0.032;
    const baseY = mobile ? 0.08 : 0.18;
    this.group.position.set(0.0, baseY + floatY - (1 - rev) * 0.24, 0.0);

    // 随鼠标微幅呼吸偏转；主动拖曳由 CameraDirector 真实绕雕塑 360° 公转完成
    const px = reducedMotion || mobile ? 0 : pointerX;
    this.mesh.rotation.y = px * 0.08;

    this.uniforms.uFade.value = tailFade * smooth(0.02, 0.45, rev);
    this.uniforms.uDissolve.value = dissolve;
    this.uniforms.uEclipse.value = dissolve * 0.35 + (1 - rev) * 0.42;
    this.uniforms.uTime.value = reducedMotion ? 0 : time;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as { dispose: () => void }).dispose();
  }
}
