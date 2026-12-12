import {
  DataTexture,
  Group,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  SRGBColorSpace,
  ShaderMaterial,
  Texture,
  UnsignedByteType,
  Vector2,
} from 'three';
import { clamp, smooth, smoother, timeline } from '../config/timeline';
import sculptureVert from './shaders/sculpture.vert.glsl?raw';
import sculptureFrag from './shaders/sculpture.frag.glsl?raw';

// 经 Nano Banana 外绘延展后的完整双臂贴图像素比例与指尖锚点（确保 16:9 / 16:10 / 竖屏全幅无截断）
const LEFT_TEX_W = 1319;
const LEFT_TEX_H = 475;
const RIGHT_TEX_W = 1311;
const RIGHT_TEX_H = 638;

const LEFT_W = 4.68;
const LEFT_H = LEFT_W * (LEFT_TEX_H / LEFT_TEX_W);
const RIGHT_W = 4.65;
const RIGHT_H = RIGHT_W * (RIGHT_TEX_H / RIGHT_TEX_W);

// 指尖相对平面中心的偏移量，用于在临界点精准对齐中心黄金火花 (0, 0.06)
const LEFT_TIP_LOCAL_X = (0.9879 - 0.5) * LEFT_W;
const LEFT_TIP_LOCAL_Y = (0.6021 - 0.5) * LEFT_H;
const RIGHT_TIP_LOCAL_X = (0.0114 - 0.5) * RIGHT_W;
const RIGHT_TIP_LOCAL_Y = (0.3197 - 0.5) * RIGHT_H;

/**
 * 第三幕高潮：米开朗基罗《创造亚当》完整双臂延伸版（零画面截断 + 1mm 黄金火花临界）
 * V2.4+ 支持后台渐进流式挂载与超宽屏外缘柔雾消融
 */
export class EclipseHands {
  readonly group = new Group();
  private readonly leftMesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly rightMesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly neutralDepth: DataTexture;
  private readonly placeholderTex: DataTexture;
  private ready = false;

  constructor(leftTex?: Texture, rightTex?: Texture) {
    this.placeholderTex = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat, UnsignedByteType);
    this.placeholderTex.needsUpdate = true;

    const size = 64;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const ny = (y / (size - 1) - 0.5) * 2;
      for (let x = 0; x < size; x++) {
        const nx = (x / (size - 1) - 0.5) * 2;
        const d = clamp(1 - Math.sqrt(nx * nx * 0.35 + ny * ny * 0.95) * 0.82, 0.12, 1);
        const v = Math.round(d * 255);
        const idx = (y * size + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    this.neutralDepth = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
    this.neutralDepth.needsUpdate = true;

    this.leftMesh = new Mesh(
      new PlaneGeometry(LEFT_W, LEFT_H, 40, 20),
      this.createHandMaterial(this.placeholderTex, LEFT_TEX_W, LEFT_TEX_H, -1),
    );
    this.rightMesh = new Mesh(
      new PlaneGeometry(RIGHT_W, RIGHT_H, 40, 20),
      this.createHandMaterial(this.placeholderTex, RIGHT_TEX_W, RIGHT_TEX_H, 1),
    );
    this.leftMesh.renderOrder = 5;
    this.rightMesh.renderOrder = 5;
    this.group.add(this.leftMesh, this.rightMesh);
    this.group.visible = false;

    if (leftTex && rightTex) this.attachTextures(leftTex, rightTex);
  }

  attachTextures(leftTex: Texture, rightTex: Texture): void {
    leftTex.colorSpace = SRGBColorSpace;
    rightTex.colorSpace = SRGBColorSpace;
    this.leftMesh.material.uniforms.uMap.value = leftTex;
    this.rightMesh.material.uniforms.uMap.value = rightTex;
    this.ready = true;
  }

  private createHandMaterial(map: Texture, w: number, h: number, armSide: -1 | 1): ShaderMaterial {
    return new ShaderMaterial({
      vertexShader: sculptureVert,
      fragmentShader: sculptureFrag,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: {
        uMap: { value: map },
        uDepthMap: { value: this.neutralDepth },
        uTexelSize: { value: new Vector2(1 / w, 1 / h) },
        uPointer: { value: new Vector2() },
        uDepthScale: { value: 0.14 },
        uBreath: { value: 0 },
        uParallaxStrength: { value: 0.012 },
        uOpacity: { value: 0 },
        uEclipse: { value: 0 },
        uDissolve: { value: 0 },
        uTime: { value: 0 },
        uRimBoost: { value: 0.5 },
        uIsHand: { value: 1 },
        uArmSide: { value: armSide },
      },
    });
  }

  update(
    progress: number,
    time: number,
    pointerX: number,
    pointerY: number,
    reducedMotion: boolean,
    mobile: boolean,
  ): void {
    if (!this.ready) {
      this.group.visible = false;
      return;
    }
    const enter = smoother(timeline.handsEnter[0], timeline.handsEnter[1], progress);
    const converge = smoother(timeline.handsConverge[0], timeline.handsConverge[1], progress);
    const dissolve = smoother(timeline.handsDissolve[0], timeline.handsDissolve[1], progress);
    const eclipse = smoother(timeline.eclipse[0], timeline.eclipse[1], progress);

    const opacity = enter * (1 - smooth(0.59, 0.625, progress));
    this.group.visible = opacity > 0.005;
    if (!this.group.visible) return;

    const scale = mobile ? 0.62 : 1.0;
    const sparkGap = mobile ? 0.08 : 0.11;
    const sparkY = 0.06;
    const slideOffset = (mobile ? 1.85 : 2.55) * (1 - converge);

    const idleY = reducedMotion ? 0 : Math.sin(time * 0.85) * 0.025;
    const leftX = -(sparkGap + LEFT_TIP_LOCAL_X * scale + slideOffset);
    const leftY = sparkY - LEFT_TIP_LOCAL_Y * scale + idleY;
    const rightX = sparkGap - RIGHT_TIP_LOCAL_X * scale + slideOffset;
    const rightY = sparkY - RIGHT_TIP_LOCAL_Y * scale - idleY;

    this.leftMesh.position.set(leftX, leftY, 0.18);
    this.rightMesh.position.set(rightX, rightY, 0.18);
    this.leftMesh.scale.setScalar(scale);
    this.rightMesh.scale.setScalar(scale);

    const px = reducedMotion || mobile ? 0 : pointerX;
    const py = reducedMotion || mobile ? 0 : pointerY;
    for (const mesh of [this.leftMesh, this.rightMesh]) {
      const u = mesh.material.uniforms;
      u.uOpacity.value = opacity;
      u.uPointer.value.set(px, py);
      u.uEclipse.value = eclipse;
      u.uDissolve.value = dissolve;
      u.uTime.value = reducedMotion ? 0 : time;
      u.uBreath.value = reducedMotion ? 0 : time * 1.05;
      u.uRimBoost.value = 0.45 + smooth(0.49, 0.56, progress) * 0.85;
    }
  }

  dispose(): void {
    this.leftMesh.geometry.dispose();
    this.leftMesh.material.dispose();
    this.rightMesh.geometry.dispose();
    this.rightMesh.material.dispose();
    this.neutralDepth.dispose();
    this.placeholderTex.dispose();
  }
}
