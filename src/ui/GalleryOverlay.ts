import { galleryItems } from '../config/gallery';

/**
 * 第三幕星海画廊点击鉴赏浮层（显示编号、双语标题、年代、策展说明、切换与关闭）
 */
export class GalleryOverlay {
  private readonly codeEl: HTMLSpanElement;
  private readonly eraEl: HTMLSpanElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly titleZhEl: HTMLParagraphElement;
  private readonly noteEl: HTMLParagraphElement;
  private readonly noteZhEl: HTMLParagraphElement;
  private readonly creditEl: HTMLParagraphElement;
  private readonly visitLink: HTMLAnchorElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly controller = new AbortController();
  private currentIndex = -1;

  constructor(
    private readonly container: HTMLElement,
    private readonly onSelect: (index: number) => void,
    private readonly onClose: () => void,
  ) {
    const backdrop = document.createElement('div');
    backdrop.className = 'gallery-backdrop-click';
    backdrop.addEventListener('click', () => this.onClose(), { signal: this.controller.signal });

    const panel = document.createElement('div');
    panel.className = 'gallery-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');

    const meta = document.createElement('div');
    meta.className = 'gallery-meta-row';
    this.codeEl = document.createElement('span');
    this.eraEl = document.createElement('span');
    meta.append(this.codeEl, this.eraEl);

    this.titleEl = document.createElement('h3');
    this.titleEl.className = 'gallery-title';
    this.titleZhEl = document.createElement('p');
    this.titleZhEl.className = 'gallery-title-zh';

    const divider = document.createElement('div');
    divider.className = 'gallery-divider';

    this.noteEl = document.createElement('p');
    this.noteEl.className = 'gallery-note';
    this.noteZhEl = document.createElement('p');
    this.noteZhEl.className = 'gallery-note-zh';
    this.creditEl = document.createElement('p');
    this.creditEl.className = 'gallery-credit';

    const actions = document.createElement('div');
    actions.className = 'gallery-actions';
    const navBtns = document.createElement('div');
    navBtns.className = 'gallery-nav-btns';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'gallery-btn';
    prevBtn.textContent = 'PREV';
    prevBtn.addEventListener('click', () => {
      if (this.currentIndex < 0) return;
      this.onSelect((this.currentIndex - 1 + galleryItems.length) % galleryItems.length);
    }, { signal: this.controller.signal });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'gallery-btn';
    nextBtn.textContent = 'NEXT';
    nextBtn.addEventListener('click', () => {
      if (this.currentIndex < 0) return;
      this.onSelect((this.currentIndex + 1) % galleryItems.length);
    }, { signal: this.controller.signal });

    navBtns.append(prevBtn, nextBtn);

    const rightBtns = document.createElement('div');
    rightBtns.className = 'gallery-right-btns';

    this.visitLink = document.createElement('a');
    this.visitLink.className = 'gallery-btn gallery-visit-link';
    this.visitLink.target = '_blank';
    this.visitLink.rel = 'noopener noreferrer';
    this.visitLink.textContent = 'VISIT ↗';
    this.visitLink.hidden = true;

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'gallery-btn';
    this.closeBtn.textContent = 'CLOSE [ESC]';
    this.closeBtn.addEventListener('click', () => this.onClose(), { signal: this.controller.signal });

    rightBtns.append(this.visitLink, this.closeBtn);
    actions.append(navBtns, rightBtns);
    panel.append(meta, this.titleEl, this.titleZhEl, divider, this.noteEl, this.noteZhEl, this.creditEl, actions);
    container.replaceChildren(backdrop, panel);
  }

  open(index: number): void {
    const item = galleryItems[index];
    if (!item) return;
    this.currentIndex = index;
    this.codeEl.textContent = item.code;
    this.eraEl.textContent = `${item.tag} · ${item.era}`;
    this.titleEl.textContent = item.title;
    this.titleZhEl.textContent = item.titleZh;
    this.noteEl.textContent = item.note;
    this.noteZhEl.textContent = item.noteZh;
    this.creditEl.textContent = item.credit;
    if (item.url) {
      this.visitLink.href = item.url;
      this.visitLink.setAttribute('aria-label', `Visit ${item.title} (opens in a new tab)`);
      this.visitLink.hidden = false;
    } else {
      this.visitLink.removeAttribute('href');
      this.visitLink.hidden = true;
    }

    this.container.dataset.open = 'true';
    this.container.inert = false;
    this.container.setAttribute('aria-hidden', 'false');
    this.closeBtn.focus({ preventScroll: true });
  }

  close(): void {
    this.currentIndex = -1;
    this.container.dataset.open = 'false';
    this.container.inert = true;
    this.container.setAttribute('aria-hidden', 'true');
  }

  get isOpen(): boolean {
    return this.currentIndex >= 0;
  }

  dispose(): void {
    this.controller.abort();
    this.container.replaceChildren();
  }
}
