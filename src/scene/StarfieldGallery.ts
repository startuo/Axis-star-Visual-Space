import {
  DataTexture,
  Group,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  Raycaster,
  SRGBColorSpace,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Camera,
  type Intersection,
  type Object3D,
  type Texture,
} from 'three';
import { galleryItems } from '../config/gallery';
import { smooth, smoother, timeline } from '../config/timeline';
import type { CameraFocusTarget } from '../director/CameraDirector';
import cardVert from './shaders/galleryCard.vert.glsl?raw';
import cardFrag from './shaders/galleryCard.frag.glsl?raw';

interface CardSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotZ: number;
}

const SLOTS: readonly CardSlot[] = [
  { x: -1.85, y: 0.14, z: -4.8, rotY: 0.20, rotZ: -0.012 },
  { x: 1.92, y: -0.14, z: -8.6, rotY: -0.20, rotZ: 0.012 },
  { x: -1.82, y: 0.12, z: -12.4, rotY: 0.19, rotZ: -0.010 },
  { x: 1.88, y: -0.12, z: -16.2, rotY: -0.19, rotZ: 0.010 },
  { x: -1.80, y: 0.14, z: -20.0, rotY: 0.18, rotZ: -0.012 },
  { x: 1.85, y: -0.10, z: -23.8, rotY: -0.18, rotZ: 0.012 },
];

/**
 * 第四幕：星海弯曲 WebGL 影像长廊（6 幅跨时空馆藏/作品）
 * - V2.4 支持后台流式挂载纹理（首屏零阻塞）
 * - 移动端收窄 Z 轴单卡视窗杜绝双卡叠影，并输出 activeMobileIndex 供底部轻提示引导点击鉴赏
 */
export class StarfieldGallery {
  readonly group = new Group();
  readonly meshes: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  hoveredIndex = -1;
  focusedIndex = -1;
  activeMobileIndex = -1;

  private readonly hoverValues = new Float32Array(galleryItems.length);
  private readonly focusValues = new Float32Array(galleryItems.length);
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly hits: Intersection<Object3D>[] = [];
  private readonly normalVec = new Vector3();
  private readonly placeholderTex: DataTexture;
  private ready = false;
  private windowAlpha = 0;

  constructor(textures?: readonly Texture[]) {
    this.placeholderTex = new DataTexture(new Uint8Array([10, 12, 20, 255]), 1, 1, RGBAFormat, UnsignedByteType);
    this.placeholderTex.needsUpdate = true;

    const geometry = new PlaneGeometry(1.92, 2.40, 28, 36);
    for (let i = 0; i < galleryItems.length; i++) {
      const material = new ShaderMaterial({
        vertexShader: cardVert,
        fragmentShader: cardFrag,
        transparent: true,
        depthWrite: true,
        depthTest: true,
        uniforms: {
          uMap: { value: this.placeholderTex },
          uOpacity: { value: 0 },
          uHover: { value: 0 },
          uFocus: { value: 0 },
          uVelocity: { value: 0 },
          uTime: { value: 0 },
        },
      });
      const mesh = new Mesh(geometry, material);
      mesh.userData.galleryIndex = i;
      mesh.renderOrder = 8;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    this.group.visible = false;
    if (textures && textures.length) this.attachTextures(textures);
  }

  attachTextures(textures: readonly (Texture | null | undefined)[]): void {
    let anyLoaded = false;
    for (let i = 0; i < this.meshes.length; i++) {
      const tex = textures[i];
      if (!tex) continue;
      tex.colorSpace = SRGBColorSpace;
      this.meshes[i].material.uniforms.uMap.value = tex;
      anyLoaded = true;
    }
    if (anyLoaded) this.ready = true;
  }

  get isInteractiveWindow(): boolean {
    return this.ready && this.group.visible && this.windowAlpha > 0.25;
  }

  setFocused(index: number): CameraFocusTarget | null {
    if (!this.ready || index < 0 || index >= this.meshes.length) {
      this.focusedIndex = -1;
      return null;
    }
    this.focusedIndex = index;
    const mesh = this.meshes[index];
    mesh.updateMatrixWorld();
    const center = mesh.position.clone();
    this.normalVec.set(0, 0, 1).applyQuaternion(mesh.quaternion).normalize();
    const rightVec = new Vector3(1, 0, 0).applyQuaternion(mesh.quaternion).normalize();
    const isNarrow = window.innerWidth < 900;
    const dist = isNarrow ? 5.2 : 4.55;
    const rightShift = isNarrow ? 0 : 0.72;
    const camPos = center.clone().addScaledVector(this.normalVec, dist).addScaledVector(rightVec, rightShift);
    const lookTarget = center.clone().addScaledVector(rightVec, isNarrow ? 0 : 0.56);
    return { position: camPos, lookAt: lookTarget, fov: isNarrow ? 44 : 37 };
  }

  hitTest(ndcX: number, ndcY: number, camera: Camera): number {
    if (!this.isInteractiveWindow) return -1;
    this.ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndc, camera);
    this.hits.length = 0;
    this.raycaster.intersectObjects(this.meshes, false, this.hits);
    for (const hit of this.hits) {
      if (!hit.object.visible) continue;
      if (hit.distance > 1.2 && hit.distance < 24) {
        return hit.object.userData.galleryIndex as number;
      }
    }
    return -1;
  }

  update(
    progress: number,
    time: number,
    dt: number,
    scrollVelocity: number,
    camera: Camera,
    pointerX: number,
    pointerY: number,
    pointerActive: boolean,
    overDom: boolean,
    reducedMotion: boolean,
    mobile: boolean,
  ): void {
    if (!this.ready) {
      this.group.visible = false;
      this.hoveredIndex = -1;
      this.activeMobileIndex = -1;
      return;
    }
    const enter = smoother(timeline.galleryEnter[0], timeline.galleryEnter[1], progress);
    const exit = 1 - smooth(timeline.galleryExit[0], timeline.galleryExit[1], progress);
    this.windowAlpha = enter * exit;
    this.group.visible = this.windowAlpha > 0.005 || this.focusedIndex >= 0;
    if (!this.group.visible) {
      this.hoveredIndex = -1;
      this.activeMobileIndex = -1;
      return;
    }

    const step = Math.min(Math.max(dt, 0.001), 0.1);
    const damp = 1 - Math.exp(-8.5 * step);

    let bestMobileIdx = -1;
    let bestMobileAlpha = 0.25;

    for (let i = 0; i < this.meshes.length; i++) {
      const mesh = this.meshes[i];
      const slot = SLOTS[i];
      const xScale = mobile ? 0.0 : 1.0;
      const cardScale = mobile ? 0.62 : 1.0;
      const mobileYOffset = mobile ? 0.16 : 0;
      const floatY = reducedMotion || this.focusedIndex === i ? 0 : Math.sin(time * 0.55 + i * 1.3) * 0.08;

      mesh.position.set(slot.x * xScale, slot.y + mobileYOffset + floatY, slot.z);
      mesh.rotation.set(0, slot.rotY * (mobile ? 0.10 : 1), slot.rotZ * (mobile ? 0.12 : 1));
      mesh.scale.setScalar(cardScale);

      const isFocused = this.focusedIndex === i;
      const isHovered = this.focusedIndex < 0 && this.hoveredIndex === i;
      this.hoverValues[i] += ((isHovered ? 1 : 0) - this.hoverValues[i]) * damp;
      this.focusValues[i] += ((isFocused ? 1 : 0) - this.focusValues[i]) * damp;

      // 移动端收紧单卡可见纵深窗（宽 ~3.45 严格小于卡距 3.8），彻底杜绝双卡重叠并保证主卡满不透明度不透出银河
      const dz = camera.position.z - mesh.position.z;
      const distFade = mobile
        ? smooth(3.2, 4.1, dz) * (1 - smooth(6.6, 7.6, dz))
        : smooth(1.6, 3.8, dz) * (1 - smooth(18.5, 25.0, dz));
      const focusDim = this.focusedIndex >= 0 ? (isFocused ? 1.0 : 0.14) : 1.0;
      const opacity = (isFocused ? 1.0 : this.windowAlpha * distFade) * focusDim;

      if (mobile && this.focusedIndex < 0 && opacity > bestMobileAlpha) {
        bestMobileAlpha = opacity;
        bestMobileIdx = i;
      }

      mesh.visible = opacity > 0.01;
      const u = mesh.material.uniforms;
      u.uOpacity.value = opacity;
      u.uHover.value = this.hoverValues[i];
      u.uFocus.value = this.focusValues[i];
      u.uVelocity.value = reducedMotion ? 0 : scrollVelocity;
      u.uTime.value = reducedMotion ? 0 : time;
    }

    this.activeMobileIndex = bestMobileIdx;

    if (this.focusedIndex < 0 && pointerActive && !overDom && !mobile) {
      this.hoveredIndex = this.hitTest(pointerX, pointerY, camera);
    } else {
      this.hoveredIndex = -1;
    }
  }

  dispose(): void {
    const sharedGeo = this.meshes[0]?.geometry;
    for (const mesh of this.meshes) {
      mesh.material.dispose();
    }
    sharedGeo?.dispose();
    this.placeholderTex.dispose();
  }
}
