import gsap from 'gsap';
import { site } from '../config/site';
import { smoother, timeline } from '../config/timeline';

/**
 * 终章签名与精密瑞士网格七重入口（悬停双向联动背景 3D 星座、音效与桌面轻磁吸内层动效）
 */
export class Footer {
  private readonly primary: HTMLImageElement;
  private readonly magneticNodes: HTMLElement[] = [];
  private readonly controller = new AbortController();
  private fallback = false;
  private interactive = false;
  private previousOpacity = -1;
  private reducedMotion: boolean;

  constructor(
    private readonly container: HTMLElement,
    onHoverLink: (index: number) => void,
    reducedMotion = false,
  ) {
    this.reducedMotion = reducedMotion;

    const signature = document.createElement('div');
    signature.className = 'footer-signature';

    this.primary = document.createElement('img');
    this.primary.className = 'fallback-emblem';
    this.primary.src = site.assets.altLogo;
    this.primary.alt = '';
    this.primary.hidden = true;

    const kicker = document.createElement('div');
    kicker.className = 'footer-kicker';
    kicker.innerHTML = `<span>05 / CONSTELLATION</span><span>SEVEN COORDINATES</span>`;

    const wordmarkWrap = document.createElement('div');
    wordmarkWrap.className = 'footer-wordmark-wrap';
    const wordmark = document.createElement('img');
    wordmark.className = 'footer-wordmark';
    wordmark.src = site.assets.wordmark;
    wordmark.alt = 'Axis';
    wordmark.width = 2364;
    wordmark.height = 722;
    wordmark.draggable = false;
    wordmarkWrap.append(wordmark);

    const tagline = document.createElement('p');
    tagline.className = 'footer-tagline';
    tagline.textContent = 'From classical proportion to cosmic execution.';

    const nav = document.createElement('nav');
    nav.className = 'footer-links';
    nav.setAttribute('aria-label', 'Find STAR');

    site.links.forEach((link, idx) => {
      const anchor = document.createElement('a');
      anchor.href = link.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.dataset.kind = link.kind;
      anchor.dataset.link = link.id;
      anchor.setAttribute('aria-label', `${link.label} (opens in a new tab)`);

      const top = document.createElement('span');
      top.className = 'link-top';
      const codeSpan = document.createElement('span');
      codeSpan.textContent = `${link.code} / ${link.kind.toUpperCase()}`;
      const arrow = document.createElement('span');
      arrow.className = 'link-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      top.append(codeSpan, arrow);

      const main = document.createElement('span');
      main.className = 'link-main';
      const label = document.createElement('span');
      label.className = 'link-label';
      label.textContent = link.label;
      const zh = document.createElement('span');
      zh.className = 'link-zh';
      zh.textContent = link.zh;
      main.append(label, zh);

      anchor.append(top, main);
      this.magneticNodes.push(main, arrow);

      // 外框发丝网格保持绝对锁死，仅内层文字与箭头随指针轻磁吸（±3px），兼顾瑞士网格精度与交互手感
      anchor.addEventListener('pointermove', (e: PointerEvent) => {
        if (this.reducedMotion || !window.matchMedia('(pointer: fine)').matches) return;
        const rect = anchor.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        const cx = Math.max(-1, Math.min(1, nx));
        const cy = Math.max(-1, Math.min(1, ny));
        gsap.to(main, { x: cx * 3.0, y: cy * 2.2, duration: 0.3, ease: 'power3.out', overwrite: 'auto' });
        gsap.to(arrow, { x: 2.5 + cx * 3.2, y: -2.5 + cy * 2.6, duration: 0.3, ease: 'power3.out', overwrite: 'auto' });
      }, { signal: this.controller.signal });

      anchor.addEventListener('pointerenter', () => onHoverLink(idx), { signal: this.controller.signal });
      anchor.addEventListener('pointerleave', () => {
        onHoverLink(-1);
        gsap.to([main, arrow], { x: 0, y: 0, duration: 0.45, ease: 'power3.out', overwrite: 'auto' });
      }, { signal: this.controller.signal });
      anchor.addEventListener('focus', () => onHoverLink(idx), { signal: this.controller.signal });
      anchor.addEventListener('blur', () => onHoverLink(-1), { signal: this.controller.signal });

      nav.append(anchor);
    });

    const metadata = document.createElement('div');
    metadata.className = 'footer-metadata';
    metadata.innerHTML = `<span>${site.copyright}</span><span>${site.subtitle}</span>`;

    signature.append(this.primary, kicker, wordmarkWrap, tagline, nav, metadata);
    container.replaceChildren(signature);
    container.inert = true;
    container.style.opacity = '0';
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
    if (value) gsap.set(this.magneticNodes, { x: 0, y: 0 });
  }

  update(progress: number): void {
    if (this.fallback) return;
    const opacity = smoother(timeline.footerReveal[0], timeline.footerReveal[1], progress);
    if (Math.abs(opacity - this.previousOpacity) > 0.0005) {
      this.container.style.opacity = opacity.toFixed(4);
      this.previousOpacity = opacity;
    }
    const active = opacity > 0.25;
    if (active !== this.interactive) this.setInteractive(active);
  }

  showFallback(): void {
    this.fallback = true;
    document.documentElement.classList.add('is-fallback');
    document.body.classList.add('is-fallback');
    this.primary.hidden = false;
    this.container.style.opacity = '1';
    this.setInteractive(true);
  }

  private setInteractive(active: boolean): void {
    this.interactive = active;
    this.container.inert = !active;
    this.container.setAttribute('aria-hidden', String(!active));
    this.container.dataset.active = String(active);
  }

  dispose(): void {
    this.controller.abort();
    gsap.killTweensOf(this.magneticNodes);
    document.documentElement.classList.remove('is-fallback');
    document.body.classList.remove('is-fallback');
    this.container.replaceChildren();
    this.container.inert = true;
  }
}
