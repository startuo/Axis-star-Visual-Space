export interface QualitySettings {
  tier: string;
  particleCount: number;
  dpr: number;
  postProcessing: boolean;
  bloom: boolean;
  cloudQuality: number;
  mobile: boolean;
}

/**
 * 自适应画质管理器：仅做平滑降阶，绝不来回震荡。
 * 保证不同显卡与移动端均能维持丝滑体验。
 */
export class QualityManager {
  readonly settings: QualitySettings;
  private averageDt = 1 / 60;
  private warmup = 0;
  private slowTime = 0;
  private cooldown = 0;
  private reductions = 0;
  private initialTier: string;
  private floorCount: number;

  constructor() {
    const mobile = this.detectMobile();
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency || 4;
    const low = memory <= 4 || cores <= 4;
    const high = !mobile && memory >= 8 && cores >= 8;

    this.initialTier = mobile ? 'mobile' : low ? 'low' : high ? 'high' : 'medium';
    this.floorCount = mobile ? 9000 : 18000;
    this.settings = {
      tier: this.initialTier,
      particleCount: mobile ? 14000 : low ? 26000 : high ? 60000 : 40000,
      dpr: Math.min(window.devicePixelRatio || 1, mobile ? 1.4 : low ? 1.5 : 2),
      postProcessing: !mobile && !low,
      bloom: !mobile && !low,
      cloudQuality: mobile ? 3 : high ? 5 : 4,
      mobile,
    };
  }

  update(rawDt: number): boolean {
    if (!Number.isFinite(rawDt) || rawDt <= 0 || rawDt > 0.25) return false;
    const dt = Math.min(rawDt, 0.1);
    this.averageDt += (dt - this.averageDt) * (1 - Math.exp(-dt / 1.5));
    this.warmup += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.warmup < 4 || this.cooldown > 0) return false;

    const budget = this.settings.mobile ? 1 / 36 : 1 / 46;
    this.slowTime = this.averageDt > budget ? this.slowTime + dt : Math.max(0, this.slowTime - dt * 2);
    if (this.slowTime < 2.6) return false;
    this.slowTime = 0;
    this.cooldown = 5;
    return this.degrade();
  }

  private degrade(): boolean {
    const s = this.settings;
    if (s.particleCount > this.floorCount) {
      s.particleCount = Math.max(this.floorCount, Math.round((s.particleCount * 0.72) / 1000) * 1000);
    } else if (s.dpr > 1) {
      s.dpr = Math.max(1, Math.round((s.dpr - 0.25) * 100) / 100);
    } else if (s.bloom) {
      s.bloom = false;
    } else if (s.postProcessing) {
      s.postProcessing = false;
    } else if (s.cloudQuality > 2) {
      s.cloudQuality = 2;
    } else {
      return false;
    }
    s.tier = `${this.initialTier} · adaptive ${++this.reductions}`;
    return true;
  }

  resize(): boolean {
    const mobile = this.detectMobile();
    const s = this.settings;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.4 : 2, s.dpr);
    const particleCount = mobile ? Math.min(s.particleCount, 14000) : s.particleCount;
    this.floorCount = mobile ? 9000 : Math.min(18000, particleCount);
    const changed = dpr !== s.dpr || particleCount !== s.particleCount || mobile !== s.mobile;
    s.mobile = mobile;
    s.dpr = dpr;
    s.particleCount = particleCount;
    if (mobile) {
      s.bloom = false;
      s.postProcessing = false;
    }
    return changed;
  }

  private detectMobile(): boolean {
    return window.innerWidth < 820 || window.matchMedia('(pointer: coarse)').matches;
  }

  dispose(): void {
    // 无外部监听器需要释放
  }
}
