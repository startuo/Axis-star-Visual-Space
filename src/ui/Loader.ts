import { site } from '../config/site';

/**
 * V2.2 两段式电影开闸加载仪式：
 * 1. 羊皮纸幕布 + 上下贯通的黄金中轴发丝线 + Axis 陶金徽记呼吸显影 + 极简百分比计数（正常浏览保证至少 1.05s 仪式节奏）
 * 2. 资源就绪瞬间沿中轴揭幕消散，同步触发 WebGL 3D 云海升腾推镜、圣环展开与雕塑逆光点亮
 */
export class Loader {
  private readonly axisTop: HTMLDivElement;
  private readonly axisBottom: HTMLDivElement;
  private readonly emblemWrap: HTMLDivElement;
  private readonly progressText: HTMLSpanElement;
  private readonly mountedAt = performance.now();
  private completed = false;
  private targetProgress = 0;
  private displayProgress = 0;
  private rafId = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly instantSkip = false,
  ) {
    document.body.classList.add('is-loading');
    container.setAttribute('aria-busy', 'true');

    this.axisTop = document.createElement('div');
    this.axisTop.className = 'loader-axis loader-axis-top';
    this.axisBottom = document.createElement('div');
    this.axisBottom.className = 'loader-axis loader-axis-bottom';

    this.emblemWrap = document.createElement('div');
    this.emblemWrap.className = 'loader-emblem-wrap';
    const ring = document.createElement('span');
    ring.className = 'loader-ring';
    const emblem = document.createElement('img');
    emblem.className = 'loader-emblem';
    emblem.src = site.assets.altLogo;
    emblem.alt = site.brand;
    emblem.fetchPriority = 'high';
    this.emblemWrap.append(ring, emblem);

    const meta = document.createElement('div');
    meta.className = 'loader-meta';
    const tag = document.createElement('span');
    tag.textContent = 'AXIS';
    this.progressText = document.createElement('span');
    this.progressText.className = 'loader-progress';
    this.progressText.textContent = '00';
    meta.append(tag, this.progressText);

    container.replaceChildren(this.axisTop, this.axisBottom, this.emblemWrap, meta);

    if (!this.instantSkip) {
      const loop = () => {
        if (this.completed) return;
        this.displayProgress += (this.targetProgress - this.displayProgress) * 0.14;
        this.applyVisual(this.displayProgress);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    } else {
      this.applyVisual(0);
    }
  }

  private applyVisual(fraction: number): void {
    const f = Math.max(0, Math.min(1, fraction));
    this.container.style.setProperty('--load-progress', f.toFixed(4));
    this.progressText.textContent = String(Math.round(f * 100)).padStart(2, '0');
  }

  setProgress(fraction: number): void {
    if (this.completed) return;
    this.targetProgress = Math.max(this.targetProgress, Math.max(0, Math.min(1, fraction)));
    if (this.instantSkip) this.applyVisual(this.targetProgress);
  }

  async complete(onRevealStart?: () => void): Promise<void> {
    if (this.completed) return;
    this.targetProgress = 1;

    const minRitualMs = this.instantSkip ? 0 : 1080;
    const elapsed = performance.now() - this.mountedAt;
    if (elapsed < minRitualMs) {
      await new Promise((r) => window.setTimeout(r, minRitualMs - elapsed));
    }

    this.completed = true;
    cancelAnimationFrame(this.rafId);
    this.applyVisual(1);
    this.container.setAttribute('aria-busy', 'false');
    document.body.classList.remove('is-loading');

    // 同步触发 3D 升腾推镜揭幕与幕布分离消散
    this.container.classList.add('is-revealing');
    onRevealStart?.();

    const fadeMs = this.instantSkip ? 80 : 880;
    await new Promise<void>((resolve) => {
      window.setTimeout(() => {
        this.container.hidden = true;
        this.container.setAttribute('aria-hidden', 'true');
        resolve();
      }, fadeMs);
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    document.body.classList.remove('is-loading');
    this.container.hidden = true;
    this.container.replaceChildren();
  }
}
