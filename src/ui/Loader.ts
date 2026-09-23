import { configureTypography, site } from '../config/site';
import { smooth } from '../config/timeline';

export class Loader {
  private readonly logo: HTMLImageElement;
  private readonly progressText: HTMLSpanElement;
  private animation: Animation | null = null;
  private completion: Promise<void> | null = null;
  private disposed = false;
  private progress = -1;

  constructor(private readonly container: HTMLElement) {
    configureTypography();
    document.body.classList.add('is-loading');
    container.setAttribute('aria-busy', 'true');
    this.logo = document.createElement('img');
    this.logo.src = site.assets.primaryLogo;
    this.logo.alt = site.brand;
    this.logo.className = 'loader-logo';
    this.logo.fetchPriority = 'high';
    this.logo.decoding = 'async';
    this.progressText = document.createElement('span');
    this.progressText.className = 'loader-progress';
    this.progressText.setAttribute('aria-hidden', 'true');
    container.replaceChildren(this.logo, this.progressText);
    this.setProgress(0);
  }

  setProgress(fraction: number): void {
    if (this.disposed || this.completion) return;
    const next = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    if (next === this.progress) return;
    this.progress = next;
    this.container.style.setProperty('--load-progress', String(next / 100));
    this.progressText.textContent = `${next.toString().padStart(2, '0')}%`;
    this.container.setAttribute('aria-label', `Loading ${site.brand}: ${next}%`);
  }

  complete(): Promise<void> {
    if (this.completion) return this.completion;
    this.setProgress(1);
    this.container.setAttribute('aria-busy', 'false');
    document.body.classList.remove('is-loading');
    if (this.disposed) return Promise.resolve();
    // This is an exit transition, never an artificial minimum loading time.
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 440;
    this.animation = this.container.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration,
      easing: 'cubic-bezier(.4,0,.2,1)',
      fill: 'forwards',
    });
    this.completion = this.animation.finished.catch(() => undefined).then(() => {
      this.container.hidden = true;
      this.container.setAttribute('aria-hidden', 'true');
    });
    return this.completion;
  }

  beginIntro(): void {
    this.setProgress(1);
    this.container.setAttribute('aria-busy', 'false');
    this.container.style.background = 'transparent';
    this.progressText.hidden = true;
    document.body.classList.remove('is-loading');
  }

  updateIntro(elapsed: number): void {
    this.container.style.opacity = String(1 - smooth(.6, 1.2, elapsed));
    this.logo.style.transform = `scale(${1 - smooth(.6, 1.2, elapsed) * .16})`;
    if (elapsed >= 1.2) {
      this.container.hidden = true;
      this.container.setAttribute('aria-hidden', 'true');
    }
  }

  dispose(): void {
    this.disposed = true;
    this.animation?.cancel();
    document.body.classList.remove('is-loading');
    this.container.hidden = true;
    this.container.replaceChildren();
  }
}
