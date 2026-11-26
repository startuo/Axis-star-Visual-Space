import { site } from '../config/site';
import { smoother, timeline } from '../config/timeline';

/**
 * 终章签名与精密瑞士网格七重入口（悬停双向联动背景 3D 星座与音效）
 */
export class Footer {
  private readonly primary: HTMLImageElement;
  private readonly controller = new AbortController();
  private fallback = false;
  private interactive = false;
  private previousOpacity = -1;

  constructor(
    private readonly container: HTMLElement,
    onHoverLink: (index: number) => void,
  ) {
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
      top.innerHTML = `<span>${link.code} / ${link.kind.toUpperCase()}</span><span class="link-arrow" aria-hidden="true">↗</span>`;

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

      anchor.addEventListener('pointerenter', () => onHoverLink(idx), { signal: this.controller.signal });
      anchor.addEventListener('pointerleave', () => onHoverLink(-1), { signal: this.controller.signal });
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
    document.documentElement.classList.remove('is-fallback');
    document.body.classList.remove('is-fallback');
    this.container.replaceChildren();
    this.container.inert = true;
  }
}
