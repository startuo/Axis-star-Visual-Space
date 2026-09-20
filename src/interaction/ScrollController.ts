const clamp = (value: number): number => Math.max(0, Math.min(1, value));

export class ScrollController {
  targetProgress = 0;
  renderProgress = 0;
  private maxScroll = 1;
  private resizePending = false;
  private readonly onScroll = (): void => {
    if (!this.resizePending) this.targetProgress = clamp(window.scrollY / this.maxScroll);
  };
  private readonly onResize = (): void => {
    this.resizePending = true;
  };

  constructor() {
    this.measure();
    this.onScroll();
    this.renderProgress = this.targetProgress;
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
  }

  private measure(): void {
    this.maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }

  update(dt: number, reducedMotion = false): number {
    if (this.resizePending) {
      this.measure();
      // Preserve the current act when the viewport rotates or browser chrome resizes.
      window.scrollTo({ top: this.targetProgress * this.maxScroll, behavior: 'instant' });
      this.resizePending = false;
    }
    const amount = 1 - Math.exp(-(reducedMotion ? 18 : 9) * Math.min(Math.max(dt, 0), 0.1));
    this.renderProgress += (this.targetProgress - this.renderProgress) * amount;
    if (Math.abs(this.targetProgress - this.renderProgress) < 0.00001) this.renderProgress = this.targetProgress;
    return this.renderProgress;
  }

  seek(progress: number): void {
    this.measure();
    this.targetProgress = clamp(progress);
    this.resizePending = false;
    window.scrollTo({ top: this.targetProgress * this.maxScroll, behavior: 'instant' });
  }

  dispose(): void {
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
  }
}
