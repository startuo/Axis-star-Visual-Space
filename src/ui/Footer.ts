import { site } from '../config/site';
import { smooth, timeline } from '../config/timeline';

export class Footer {
  private readonly primary: HTMLImageElement;
  private fallback = false;
  private interactive = false;
  private previousOpacity = -1;

  constructor(private readonly container: HTMLElement) {
    const signature = document.createElement('div');
    signature.className = 'footer-signature';
    this.primary = document.createElement('img');
    this.primary.className = 'fallback-emblem';
    this.primary.src = site.assets.primaryLogo;
    this.primary.alt = '';
    this.primary.hidden = true;
    const wordmark = document.createElement('img');
    wordmark.className = 'footer-wordmark';
    wordmark.src = site.assets.wordmark;
    wordmark.alt = 'Axis';
    wordmark.width = 2364;
    wordmark.height = 722;
    wordmark.draggable = false;
    const nav = document.createElement('nav');
    nav.className = 'footer-links';
    nav.setAttribute('aria-label', 'Find STAR');
    for (const link of site.links) {
      const anchor = document.createElement('a');
      anchor.href = link.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.dataset.kind = link.kind;
      anchor.dataset.link = link.id;
      anchor.setAttribute('aria-label', `${link.label} (opens in a new tab)`);
      const label = document.createElement('span');
      label.textContent = link.label;
      const arrow = document.createElement('span');
      arrow.className = 'link-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      anchor.append(label, arrow);
      nav.append(anchor);
    }
    const metadata = document.createElement('div');
    metadata.className = 'footer-metadata';
    const copyright = document.createElement('span');
    copyright.textContent = site.copyright;
    const descriptor = document.createElement('span');
    descriptor.textContent = site.description.toUpperCase();
    metadata.append(copyright, descriptor);
    signature.append(this.primary, wordmark, nav, metadata);
    container.replaceChildren(signature);
    container.inert = true;
    container.style.opacity = '0';
  }

  update(progress: number): void {
    if (this.fallback) return;
    const opacity = smooth(timeline.footer[0], timeline.footer[1], progress);
    if (Math.abs(opacity - this.previousOpacity) > 0.0005) {
      this.container.style.opacity = opacity.toFixed(4);
      this.previousOpacity = opacity;
    }
    const active = opacity > 0.3;
    if (active !== this.interactive) this.setInteractive(active);
  }

  showFallback(): void {
    this.fallback = true;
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
    document.body.classList.remove('is-fallback');
    this.container.replaceChildren();
    this.container.inert = true;
    this.container.setAttribute('aria-hidden', 'true');
  }
}
