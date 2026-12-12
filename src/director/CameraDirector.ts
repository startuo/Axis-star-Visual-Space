import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, smoother, timeline } from '../config/timeline';

export interface CameraFocusTarget {
  position: Vector3;
  lookAt: Vector3;
  fov: number;
}

interface Keyframe {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  roll: number;
}

/**
 * V2.3 无界暗调人文古典五幕连续 3D 电影镜头轨迹：
 * - Opening Reveal：随开闸仪式由低位云海升腾推近至居中顶天立地的胜利女神
 * - Act I (0.00–0.17)：围绕居中宏伟 3D 胜利女神优雅弧线巡视（严守雕塑最佳摄影角度）
 * - Morph (0.17–0.28)：粒子旋涡形变 + 加速右绕穿云弧线（FOV 呼吸拉伸 37° -> 43° -> 37°）
 * - Act II (0.28–0.43)：真 3D 博物馆《大卫头像》140° 史诗绕飞（暗面轮廓 -> 正面肖像 -> 眼眸推焦）
 * - Act III (0.43–0.62)：回拉对准中心轴 -> 大卫二次风化 & 创世双手 1mm 引爆日蚀 -> 穿环俯冲星海
 * - Act IV (0.62–0.87)：全屏三维 S 弧形星轨纵深巡航 6 幅 WebGL 弯曲画廊影像
 * - Act V (0.87–1.00)：拉远稳步定格于七星星座终章
 */
const CINEMATIC_KEYS: readonly Keyframe[] = [
  // Act I: 居中顶天立地 3D 胜利女神与新 3D Axis 圣环（严控最佳正面/四分之三神圣视角）
  { t: 0.00, pos: [-0.36, -0.04, 5.88], look: [0.00, 0.14, 0.00], fov: 39, roll: -0.006 },
  { t: 0.11, pos: [0.68, 0.24, 5.52], look: [0.00, 0.18, 0.00], fov: 37, roll: 0.007 },
  { t: 0.175, pos: [2.05, 0.18, 4.98], look: [0.06, 0.12, 0.00], fov: 39, roll: 0.015 },

  // Morph: 胜利女神风化粒子旋涡 -> 穿云加速弧线绕飞 -> 凝聚大卫低仰侧影
  { t: 0.225, pos: [3.85, -0.34, 3.68], look: [0.14, 0.08, 0.00], fov: 43, roll: 0.024 },
  { t: 0.270, pos: [3.82, -0.58, 2.94], look: [0.16, 0.08, 0.00], fov: 37, roll: 0.015 },

  // Act II: 3D 博物馆大卫头像 140° 史诗电影绕飞！
  { t: 0.34, pos: [0.14, 0.14, 4.82], look: [0.04, 0.06, 0.00], fov: 35, roll: 0.000 },
  { t: 0.42, pos: [-2.18, 0.48, 3.74], look: [-0.18, 0.20, 0.00], fov: 32, roll: -0.014 },

  // Act III: 创世双手 1mm 临界 & 日蚀爆发穿环俯冲
  { t: 0.50, pos: [0.00, 0.05, 6.25], look: [0.00, 0.04, 0.00], fov: 39, roll: 0.000 },
  { t: 0.57, pos: [0.00, 0.02, 2.85], look: [0.00, 0.00, -5.50], fov: 57, roll: 0.032 },
  { t: 0.625, pos: [0.10, 0.00, 0.45], look: [0.00, 0.00, -10.5], fov: 45, roll: 0.012 },

  // Act IV: 星海 6 幅 WebGL 曲面画廊纵深 S 型巡航
  { t: 0.70, pos: [-0.55, 0.10, -6.20], look: [0.14, 0.02, -15.0], fov: 44, roll: -0.018 },
  { t: 0.78, pos: [0.58, -0.10, -13.60], look: [-0.14, 0.00, -22.2], fov: 44, roll: 0.018 },
  { t: 0.86, pos: [-0.26, 0.06, -21.20], look: [0.00, 0.00, -30.0], fov: 43, roll: -0.008 },

  // Act V: 终章星海归位与七星入口
  { t: 0.92, pos: [0.00, 0.00, -27.00], look: [0.00, 0.00, -37.2], fov: 40, roll: 0.000 },
  { t: 1.00, pos: [0.00, 0.00, -28.60], look: [0.00, 0.00, -39.0], fov: 39, roll: 0.000 },
];

export class CameraDirector {
  readonly camera = new PerspectiveCamera(39, window.innerWidth / window.innerHeight, 0.1, 180);
  private readonly basePos = new Vector3();
  private readonly baseLook = new Vector3();
  private readonly currentPos = new Vector3(-0.36, -0.04, 5.88);
  private readonly currentLook = new Vector3();
  private readonly linkBias = new Vector3();

  private currentFov = 39;
  private currentRoll = 0;
  private focusTarget: CameraFocusTarget | null = null;
  private focusBlend = 0;
  private initialized = false;

  constructor() {
    this.resize();
  }

  resize(): void {
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
  }

  setFocusTarget(target: CameraFocusTarget | null): void {
    this.focusTarget = target;
  }

  setLinkBias(x: number, y: number): void {
    this.linkBias.set(x, y, 0);
  }

  update(
    progress: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    velocity: number,
    reducedMotion: boolean,
    mobile: boolean,
    revealProgress = 1,
  ): void {
    const p = clamp(progress);
    const step = Math.min(Math.max(dt, 0.001), 0.1);

    let i = 0;
    while (i < CINEMATIC_KEYS.length - 2 && p > CINEMATIC_KEYS[i + 1].t) i++;
    const a = CINEMATIC_KEYS[i];
    const b = CINEMATIC_KEYS[i + 1];
    const localT = smoother(a.t, b.t, p);

    const aspect = this.camera.aspect;
    const portraitDist = aspect < 1 ? Math.min(3.4, (1 / Math.max(0.45, aspect) - 1) * 2.3) : 0;
    const mobileGalleryCenter = mobile
      ? smoother(0.60, 0.66, p) * (1 - smoother(0.86, 0.91, p))
      : 0;
    const xScale = mobile ? 0.55 * (1 - mobileGalleryCenter * 0.92) : 1;

    this.basePos.set(
      (a.pos[0] + (b.pos[0] - a.pos[0]) * localT) * xScale,
      a.pos[1] + (b.pos[1] - a.pos[1]) * localT,
      a.pos[2] + (b.pos[2] - a.pos[2]) * localT + portraitDist,
    );
    this.baseLook.set(
      (a.look[0] + (b.look[0] - a.look[0]) * localT) * (mobile ? 0.25 * (1 - mobileGalleryCenter) : 1),
      a.look[1] + (b.look[1] - a.look[1]) * localT,
      a.look[2] + (b.look[2] - a.look[2]) * localT,
    );

    const rev = reducedMotion ? 0 : Math.pow(1 - clamp(revealProgress), 3);
    const baseFov = a.fov + (b.fov - a.fov) * localT + (aspect < 0.72 ? 5 : 0) + rev * 7.0;
    const velocityBreath = reducedMotion ? 0 : Math.min(4.5, Math.abs(velocity) * 2.0);
    const targetFov = baseFov + velocityBreath;
    const targetRoll = reducedMotion ? 0 : (a.roll + (b.roll - a.roll) * localT) + clamp(velocity * 0.012, -0.025, 0.025);

    const parallaxScale = reducedMotion || mobile ? 0 : 1 - this.focusBlend * 0.75;
    const footerWeight = smoother(timeline.constellationEnter[0], timeline.constellationEnter[1], p);
    const px = pointerX * 0.28 * parallaxScale + this.linkBias.x * 0.48 * footerWeight;
    const py = pointerY * 0.16 * parallaxScale + this.linkBias.y * 0.28 * footerWeight;

    const desiredPos = this.basePos.clone().add(new Vector3(px, py - rev * 0.95, rev * 1.95));
    const desiredLook = this.baseLook.clone().add(new Vector3(px * 0.15, py * 0.12 - rev * 0.26, 0));

    const focusGoal = this.focusTarget ? 1 : 0;
    this.focusBlend += (focusGoal - this.focusBlend) * (1 - Math.exp(-7.5 * step));
    if (this.focusTarget && this.focusBlend > 0.001) {
      desiredPos.lerp(this.focusTarget.position, this.focusBlend);
      desiredLook.lerp(this.focusTarget.lookAt, this.focusBlend);
    }

    const finalFov = this.focusTarget
      ? targetFov + (this.focusTarget.fov - targetFov) * this.focusBlend
      : targetFov;

    if (!this.initialized || reducedMotion) {
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.currentFov = finalFov;
      this.currentRoll = targetRoll;
      this.initialized = true;
    } else {
      const damping = 1 - Math.exp(-9.5 * step);
      this.currentPos.lerp(desiredPos, damping);
      this.currentLook.lerp(desiredLook, damping);
      this.currentFov += (finalFov - this.currentFov) * damping;
      this.currentRoll += (targetRoll - this.currentRoll) * damping;
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
    this.camera.rotation.z += this.currentRoll * (1 - this.focusBlend);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }
}
