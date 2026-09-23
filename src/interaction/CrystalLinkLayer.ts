import { site } from '../config/site';
import { smooth, timeline } from '../config/timeline';

export interface CrystalScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export class CrystalLinkLayer {
  private readonly anchors: HTMLAnchorElement[] = [];
  private readonly listeners = new AbortController();
  private interactive = false;
  private hovered = -1;
  private focused = -1;
  private activeIndex = -1;
  private previousOpacity = -1;

  constructor(private readonly container: HTMLElement, private readonly onActive: (index: number) => void) {
    for (const [index, link] of site.links.entries()) {
      const anchor = document.createElement('a');
      anchor.className = 'crystal-link';
      anchor.href = link.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.dataset.link = link.id;
      anchor.setAttribute('aria-label', `${link.label} (opens in a new tab)`);
      anchor.tabIndex = -1;
      const label = document.createElement('span');
      label.className = 'crystal-label';
      label.textContent = link.label;
      anchor.append(label);
      anchor.addEventListener('pointerenter', () => {
        this.hovered = index;
        this.updateActive();
      }, { signal: this.listeners.signal });
      anchor.addEventListener('pointerleave', () => {
        this.hovered = -1;
        this.updateActive();
      }, { signal: this.listeners.signal });
      anchor.addEventListener('focus', () => {
        this.focused = index;
        this.updateActive();
      }, { signal: this.listeners.signal });
      anchor.addEventListener('blur', () => {
        this.focused = -1;
        this.updateActive();
      }, { signal: this.listeners.signal });
      this.anchors.push(anchor);
    }
    container.replaceChildren(...this.anchors);
    container.inert = true;
    container.setAttribute('aria-hidden', 'true');
  }

  update(points: readonly CrystalScreenPoint[], progress: number): void {
    const opacity = smooth(timeline.crystals[0], timeline.crystals[1], progress)
      * (1 - smooth(timeline.crystalExit[0], timeline.crystalExit[1], progress));
    const interactive = progress >= timeline.crystalInteractive[0] && progress < timeline.crystalInteractive[1];
    if (Math.abs(opacity - this.previousOpacity) > 0.0005) {
      this.container.style.opacity = opacity.toFixed(4);
      this.previousOpacity = opacity;
    }
    if (interactive !== this.interactive) {
      this.interactive = interactive;
      this.container.inert = !interactive;
      this.container.setAttribute('aria-hidden', String(!interactive));
      this.container.dataset.active = String(interactive);
      if (!interactive) {
        this.hovered = -1;
        this.focused = -1;
        this.updateActive();
      }
    }
    for (let index = 0; index < this.anchors.length; index++) {
      const anchor = this.anchors[index];
      const point = points[index];
      const visible = Boolean(point?.visible);
      anchor.hidden = !visible;
      anchor.tabIndex = interactive && visible ? 0 : -1;
      if (point && visible) {
        anchor.style.transform = `translate3d(${point.x.toFixed(2)}px,${point.y.toFixed(2)}px,0) translate(-50%,-50%)`;
      }
    }
  }

  private updateActive(): void {
    const next = this.interactive ? (this.focused >= 0 ? this.focused : this.hovered) : -1;
    if (next === this.activeIndex) return;
    this.activeIndex = next;
    this.onActive(next);
  }

  dispose(): void {
    this.listeners.abort();
    if (this.activeIndex !== -1) this.onActive(-1);
    this.container.replaceChildren();
    this.container.inert = true;
  }
}
