import Lenis from 'lenis';
import { clamp } from '../config/timeline';

/**
 * 基于 Lenis 的丝滑惯性滚动导演：
 * - 单一外部 rAF 驱动（由 main.ts 主循环喂入时间戳），绝不额外创建循环
 * - 完整兼容原生 window.scrollTo（包括 QA 测试与浏览器回退）
 * - 提供平滑归一化速度 velocity，用于驱动画廊曲面弯曲、镜头色散与音频滤波
 */
export class ScrollDirector {
  private lenis: Lenis | null = null;
  targetProgress = 0;
  progress = 0;
  velocity = 0;
  private maxScroll = 1;
  private locked = false;
  private resizePending = false;
  private previousProgress = 0;

  private readonly onNativeScroll = (): void => {
    if (this.resizePending) return;
    this.measure();
    this.targetProgress = clamp(window.scrollY / this.maxScroll);
  };

  private readonly onResize = (): void => {
    this.resizePending = true;
  };

  constructor(reducedMotion = false) {
    this.measure();
    this.targetProgress = clamp(window.scrollY / this.maxScroll);
    this.progress = this.targetProgress;
    this.previousProgress = this.progress;

    if (!reducedMotion) {
      this.lenis = new Lenis({
        lerp: 0.085,
        smoothWheel: true,
        wheelMultiplier: 0.9,
        touchMultiplier: 1.2,
        syncTouch: false,
      });
      this.lenis.on('scroll', () => {
        if (!this.resizePending) {
          this.measure();
          this.targetProgress = clamp(window.scrollY / this.maxScroll);
        }
      });
    }

    window.addEventListener('scroll', this.onNativeScroll, { passive: true });
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
  }

  private measure(): void {
    this.maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }

  update(nowMs: number, dt: number, reducedMotion: boolean): number {
    if (this.resizePending) {
      this.measure();
      window.scrollTo({ top: this.targetProgress * this.maxScroll, behavior: 'instant' });
      this.lenis?.resize();
      this.resizePending = false;
    }

    if (this.lenis && !reducedMotion && !this.locked) {
      this.lenis.raf(nowMs);
    }

    // 同步原生 scrollY（确保程序化 window.scrollTo 也平滑跟随）
    this.measure();
    this.targetProgress = clamp(window.scrollY / this.maxScroll);

    const step = Math.min(Math.max(dt, 0.001), 0.1);
    const rate = reducedMotion ? 24 : 10.5;
    const factor = 1 - Math.exp(-rate * step);
    this.progress += (this.targetProgress - this.progress) * factor;
    if (Math.abs(this.targetProgress - this.progress) < 0.000015) {
      this.progress = this.targetProgress;
    }

    const instantVelocity = (this.progress - this.previousProgress) / step;
    this.previousProgress = this.progress;
    const clampedVel = Math.max(-2.5, Math.min(2.5, instantVelocity * 4.5));
    this.velocity += (clampedVel - this.velocity) * (1 - Math.exp(-9 * step));
    if (Math.abs(this.velocity) < 0.0005) this.velocity = 0;

    return this.progress;
  }

  seekTo(targetProgress: number, immediate = false): void {
    this.measure();
    const clamped = clamp(targetProgress);
    this.targetProgress = clamped;
    const top = clamped * this.maxScroll;
    if (this.lenis && !immediate && !this.locked) {
      this.lenis.scrollTo(top, { duration: 1.55, easing: (t: number) => 1 - Math.pow(1 - t, 4) });
    } else {
      window.scrollTo({ top, behavior: 'instant' });
      if (immediate) {
        this.progress = clamped;
        this.previousProgress = clamped;
        this.velocity = 0;
      }
    }
  }

  setLocked(locked: boolean): void {
    if (this.locked === locked) return;
    this.locked = locked;
    if (locked) {
      this.lenis?.stop();
      document.documentElement.classList.add('is-scroll-locked');
    } else {
      document.documentElement.classList.remove('is-scroll-locked');
      this.lenis?.start();
    }
  }

  dispose(): void {
    window.removeEventListener('scroll', this.onNativeScroll);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    document.documentElement.classList.remove('is-scroll-locked');
    this.lenis?.destroy();
    this.lenis = null;
  }
}
