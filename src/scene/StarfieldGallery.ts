import {
  Group,
  Mesh,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  ShaderMaterial,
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
 * 第三幕：星海弯曲 WebGL 影像长廊（6 幅跨时空馆藏/深空作品）
 * - 速度驱动曲面弯曲与微弱 RGB 色散
 * - 射线悬停高亮 + 点击推镜进入全屏鉴赏态
 */
export class StarfieldGallery {
  readonly group = new Group();
  readonly meshes: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  hoveredIndex = -1;
  focusedIndex = -1;

  private readonly hoverValues = new Float32Array(galleryItems.length);
  private readonly focusValues = new Float32Array(galleryItems.length);
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly hits: Intersection<Object3D>[] = [];
  private readonly normalVec = new Vector3();

  constructor(textures: readonly Texture[]) {
    const geometry = new PlaneGeometry(1.92, 2.40, 28, 36);
    for (let i = 0; i < galleryItems.length; i++) {
      const tex = textures[i];
      tex.colorSpace = SRGBColorSpace;
      const material = new ShaderMaterial({
        vertexShader: cardVert,
        fragmentShader: cardFrag,
        transparent: true,
        depthWrite: true,
        depthTest: true,
        uniforms: {
          uMap: { value: tex },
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
  }

  get isInteractiveWindow(): boolean {
    return this.group.visible && this.windowAlpha > 0.25;
  }

  private windowAlpha = 0;

  setFocused(index: number): CameraFocusTarget | null {
    if (index < 0 || index >= this.meshes.length) {
      this.focusedIndex = -1;
      return null;
    }
    this.focusedIndex = index;
    const mesh = this.meshes[index];
    mesh.updateMatrixWorld();
    const center = mesh.position.clone();
    // 沿卡片法线向前 3.65 单位作为完美鉴赏机位，略向左侧移一点留出右侧极简鉴赏面板空间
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
    if (!this.hits.length) return -1;
    const idx = this.hits[0].object.userData.galleryIndex as number;
    const dist = this.hits[0].distance;
    // 只允许合理视距内的卡片被点选，防止误点太远不可见的卡片
    return dist > 1.2 && dist < 24 ? idx : -1;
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
    const enter = smoother(timeline.galleryEnter[0], timeline.galleryEnter[1], progress);
    const exit = 1 - smooth(timeline.galleryExit[0], timeline.galleryExit[1], progress);
    this.windowAlpha = enter * exit;
    this.group.visible = this.windowAlpha > 0.005 || this.focusedIndex >= 0;
    if (!this.group.visible) {
      this.hoveredIndex = -1;
      return;
    }

    const step = Math.min(Math.max(dt, 0.001), 0.1);
    const damp = 1 - Math.exp(-8.5 * step);

    for (let i = 0; i < this.meshes.length; i++) {
      const mesh = this.meshes[i];
      const slot = SLOTS[i];
      const xScale = mobile ? 0.18 : 1.0;
      const cardScale = mobile ? 0.62 : 1.0;
      const mobileYOffset = mobile ? 0.36 : 0;
      const floatY = reducedMotion || this.focusedIndex === i ? 0 : Math.sin(time * 0.55 + i * 1.3) * 0.08;

      mesh.position.set(slot.x * xScale, slot.y + mobileYOffset + floatY, slot.z);
      mesh.rotation.set(0, slot.rotY * (mobile ? 0.16 : 1), slot.rotZ * (mobile ? 0.15 : 1));
      mesh.scale.setScalar(cardScale);

      const isFocused = this.focusedIndex === i;
      const isHovered = this.focusedIndex < 0 && this.hoveredIndex === i;
      this.hoverValues[i] += ((isHovered ? 1 : 0) - this.hoverValues[i]) * damp;
      this.focusValues[i] += ((isFocused ? 1 : 0) - this.focusValues[i]) * damp;

      // 计算与相机沿 Z 轴的远近，手机端收窄可见纵深窗，避免多张卡片重叠遮挡
      const dz = camera.position.z - mesh.position.z;
      const distFade = mobile
        ? smooth(3.6, 5.4, dz) * (1 - smooth(8.6, 11.2, dz))
        : smooth(1.6, 3.8, dz) * (1 - smooth(18.5, 25.0, dz));
      const focusDim = this.focusedIndex >= 0 ? (isFocused ? 1.0 : 0.14) : 1.0;
      const opacity = (isFocused ? 1.0 : this.windowAlpha * distFade) * focusDim;

      mesh.visible = opacity > 0.01;
      const u = mesh.material.uniforms;
      u.uOpacity.value = opacity;
      u.uHover.value = this.hoverValues[i];
      u.uFocus.value = this.focusValues[i];
      u.uVelocity.value = reducedMotion ? 0 : scrollVelocity;
      u.uTime.value = reducedMotion ? 0 : time;
    }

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
  }
}
