export interface QualitySettings {
  tier: string;
  count: number;
  dpr: number;
  glass: boolean;
  simpleCrystals: boolean;
  shimmer: boolean;
}

/** Workload changes reuse the existing GPU buffers; quality never oscillates. */
export class QualityManager {
  readonly settings: QualitySettings;
  private mobile = this.isMobile();
  private average = 1 / 60;
  private warmup = 0;
  private slowTime = 0;
  private cooldown = 0;
  private floor: number;
  private initialTier: string;
  private reductions = 0;

  constructor() {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency || 4;
    const low = memory <= 4 || cores <= 4;
    const high = !this.mobile && memory >= 8 && cores >= 8;
    this.initialTier = this.mobile ? 'mobile' : low ? 'low' : high ? 'high' : 'medium';
    this.floor = this.mobile ? 8000 : 16000;
    this.settings = {
      tier: this.initialTier,
      count: this.mobile ? (low ? 10000 : 14000) : low ? 22000 : high ? 52000 : 34000,
      dpr: Math.min(window.devicePixelRatio || 1, this.mobile ? 1.35 : low ? 1.5 : 2),
      glass: !this.mobile && !low,
      simpleCrystals: this.mobile || low,
      shimmer: true,
    };
  }

  update(deltaSeconds: number): boolean {
    // Ignore resume/debugger gaps instead of treating them as GPU performance.
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || deltaSeconds > 0.25) return false;
    const dt = Math.min(deltaSeconds, 0.1);
    this.average += (dt - this.average) * (1 - Math.exp(-dt / 1.5));
    this.warmup += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.warmup < 4 || this.cooldown > 0) return false;
    const budget = this.mobile ? 1 / 38 : 1 / 46;
    this.slowTime = this.average > budget ? this.slowTime + dt : Math.max(0, this.slowTime - dt * 2);
    if (this.slowTime < 2.5) return false;
    this.slowTime = 0;
    this.cooldown = 5;
    return this.degrade();
  }

  private degrade(): boolean {
    const settings = this.settings;
    if (settings.count > this.floor) {
      settings.count = Math.max(this.floor, Math.round(settings.count * 0.75 / 1000) * 1000);
    } else if (settings.dpr > 1) {
      settings.dpr = Math.max(1, Math.round((settings.dpr - 0.25) * 100) / 100);
    } else if (settings.glass) {
      settings.glass = false;
    } else if (!settings.simpleCrystals) {
      settings.simpleCrystals = true;
    } else if (settings.shimmer) {
      settings.shimmer = false;
    } else {
      return false;
    }
    settings.tier = `${this.initialTier} · adaptive ${++this.reductions}`;
    return true;
  }

  resize(): boolean {
    this.mobile = this.isMobile();
    const settings = this.settings;
    const dpr = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.35 : 2, settings.dpr);
    const count = this.mobile ? Math.min(settings.count, 14000) : settings.count;
    this.floor = this.mobile ? 8000 : Math.min(16000, count);
    const changed = dpr !== settings.dpr || count !== settings.count;
    settings.dpr = dpr;
    settings.count = count;
    // Preserve any measured reductions across orientation/viewport changes.
    return changed;
  }

  private isMobile(): boolean {
    return window.innerWidth < 800 || window.matchMedia('(pointer: coarse)').matches;
  }

  dispose(): void {
    // No listeners or allocated resources: the owner supplies frame and resize events.
  }
}
