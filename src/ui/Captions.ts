import { site } from '../config/site';
import { actAt, smooth, timeline } from '../config/timeline';

/** A quiet caption for the current act. No separate animation clock or scroll listener. */
export class Captions {
  private readonly title = document.createElement('span');
  private readonly copy = document.createElement('p');
  private currentAct = -1;
  private previousOpacity = -1;
  private visible = false;
  private readonly windows: readonly (readonly [number, number])[] = [
    [timeline.earth[0], timeline.star[0]],
    [timeline.star[0], timeline.starExit[1]],
    [timeline.galaxy[0], timeline.logo[0]],
    [timeline.logo[0], timeline.crystalExit[0]],
    [timeline.footer[0], 1],
  ];

  constructor(private readonly container: HTMLElement) {
    this.title.className = 'caption-title';
    this.copy.className = 'caption-copy';
    container.replaceChildren(this.title, this.copy);
    container.style.opacity = '0';
    container.setAttribute('aria-hidden', 'true');
  }

  update(progress: number): void {
    const act = actAt(progress) - 1;
    if (act !== this.currentAct) {
      const caption = site.captions[act];
      this.title.textContent = caption.title;
      this.copy.textContent = caption.text;
      this.container.dataset.act = String(act + 1);
      this.currentAct = act;
    }
    const [start, end] = this.windows[act];
    const fadeWindow = (end - start) * 0.15;
    const opacity = smooth(start, start + fadeWindow, progress)
      * (act === site.captions.length - 1 ? 1 : 1 - smooth(end - fadeWindow, end, progress));
    if (Math.abs(opacity - this.previousOpacity) > 0.0005) {
      this.container.style.opacity = opacity.toFixed(4);
      this.previousOpacity = opacity;
    }
    const visible = opacity > 0.05;
    if (visible !== this.visible) {
      this.container.setAttribute('aria-hidden', String(!visible));
      this.visible = visible;
    }
  }

  dispose(): void {
    this.container.replaceChildren();
    this.container.style.opacity = '0';
    this.container.setAttribute('aria-hidden', 'true');
  }
}
