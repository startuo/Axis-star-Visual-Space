import { site } from '../config/site';
import { smoother, timeline } from '../config/timeline';
import type { ProjectedStar } from '../scene/ConstellationStage';

// 7 颗恒星标注呈放射状向星环外侧展开：任何视口分辨率与滚入阶段都绝对零重叠、零压线
const STAR_ALIGNMENTS: readonly ('left' | 'right' | 'top')[] = [
  'left',  // 01 OVERSEAS BLOG  (左上 -> 向左外展)
  'top',   // 02 CHINA BLOG     (天顶 -> 向上外展)
  'right', // 03 Axis lexis-menu (右上 -> 向右外展)
  'left',  // 04 X              (左翼 -> 向左外展)
  'left',  // 05 GitHub         (左下 -> 向左外展)
  'right', // 06 Douyin         (右下 -> 向右外展)
  'right', // 07 Discord        (右翼 -> 向右外展)
];

function formatHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * 终章 V2.5：无界交互式天球星图坐标（桌面端锁定实时 3D 恒星投影，移动端与降级态切换为无框发丝目录）
 * 彻底抛弃呆板灰色方格，让深空银河与真 3D 金属 Axis Wordmark 占据 95% 视口。
 */
export class Footer {
  private readonly fallbackBrand: HTMLDivElement;
  private readonly nav: HTMLElement;
  private readonly readoutEl: HTMLSpanElement;
  private readonly anchors: HTMLAnchorElement[] = [];
  private readonly controller = new AbortController();
  private fallback = false;
  private interactive = false;
  private previousOpacity = -1;
  private activeIndex = -1;

  constructor(
    private readonly container: HTMLElement,
    private readonly onHoverLink: (index: number) => void,
    _reducedMotion = false,
  ) {
    const signature = document.createElement('div');
    signature.className = 'footer-signature';

    // 仅无 WebGL 降级态显示的静态品牌头（WebGL 正常时由 3D 金属 AxisWordmark3D 接管）
    this.fallbackBrand = document.createElement('div');
    this.fallbackBrand.className = 'footer-fallback-brand';
    this.fallbackBrand.hidden = true;

    const primary = document.createElement('img');
    primary.className = 'fallback-emblem';
    primary.src = site.assets.altLogo;
    primary.alt = '';

    const wordmark = document.createElement('img');
    wordmark.className = 'footer-wordmark';
    wordmark.src = site.assets.wordmark;
    wordmark.alt = 'Axis';
    wordmark.width = 2364;
    wordmark.height = 722;
    wordmark.draggable = false;

    this.fallbackBrand.append(primary, wordmark);

    const kicker = document.createElement('div');
    kicker.className = 'footer-kicker';
    kicker.innerHTML = `<span>05 / CONSTELLATION</span><span class="footer-kicker-sep">·</span><span>SEVEN COORDINATES</span>`;

    const tagline = document.createElement('p');
    tagline.className = 'footer-tagline';
    tagline.textContent = 'From classical proportion to cosmic execution.';

    this.nav = document.createElement('nav');
    this.nav.className = 'footer-links';
    this.nav.setAttribute('aria-label', 'Find STAR');

    site.links.forEach((link, idx) => {
      const anchor = document.createElement('a');
      anchor.className = 'star-node';
      anchor.href = link.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.dataset.kind = link.kind;
      anchor.dataset.link = link.id;
      anchor.dataset.align = STAR_ALIGNMENTS[idx] ?? 'right';
      anchor.setAttribute('aria-label', `${link.label} — ${link.zh} (opens in a new tab)`);

      const reticle = document.createElement('span');
      reticle.className = 'star-reticle';
      reticle.setAttribute('aria-hidden', 'true');

      const arm = document.createElement('span');
      arm.className = 'star-arm';

      const leader = document.createElement('span');
      leader.className = 'star-leader';
      leader.setAttribute('aria-hidden', 'true');

      const meta = document.createElement('span');
      meta.className = 'star-meta';

      const code = document.createElement('span');
      code.className = 'star-code';
      code.textContent = `${link.code} · ${link.kind.toUpperCase()}`;

      const mainRow = document.createElement('span');
      mainRow.className = 'star-main';
      const label = document.createElement('span');
      label.className = 'star-label';
      label.textContent = link.label;
      const arrow = document.createElement('span');
      arrow.className = 'star-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      mainRow.append(label, arrow);

      const zh = document.createElement('span');
      zh.className = 'star-zh';
      zh.textContent = link.zh;

      meta.append(code, mainRow, zh);
      arm.append(leader, meta);
      anchor.append(reticle, arm);

      anchor.addEventListener('pointerenter', () => this.setFocus(idx), { signal: this.controller.signal });
      anchor.addEventListener('pointerleave', () => this.setFocus(-1), { signal: this.controller.signal });
      anchor.addEventListener('focus', () => this.setFocus(idx), { signal: this.controller.signal });
      anchor.addEventListener('blur', () => this.setFocus(-1), { signal: this.controller.signal });

      this.anchors.push(anchor);
      this.nav.append(anchor);
    });

    const metadata = document.createElement('div');
    metadata.className = 'footer-metadata';
    const copy = document.createElement('span');
    copy.textContent = site.copyright;
    this.readoutEl = document.createElement('span');
    this.readoutEl.className = 'footer-readout';
    this.readoutEl.textContent = 'SELECT ANY STAR COORDINATE';
    const sub = document.createElement('span');
    sub.className = 'footer-sub';
    sub.textContent = site.subtitle;
    metadata.append(copy, this.readoutEl, sub);

    signature.append(kicker, this.fallbackBrand, tagline, this.nav, metadata);
    container.replaceChildren(signature);
    container.inert = true;
    container.style.opacity = '0';
  }

  private setFocus(index: number): void {
    if (this.activeIndex === index) return;
    this.activeIndex = index;
    this.nav.dataset.focusing = String(index >= 0);
    this.anchors.forEach((a, i) => {
      a.dataset.focused = String(i === index);
    });

    if (index >= 0) {
      const link = site.links[index];
      this.readoutEl.textContent = `${formatHost(link.url)}  ·  ${link.zh}  ·  ENTER ↗`;
      this.readoutEl.dataset.active = 'true';
    } else {
      this.readoutEl.textContent = 'SELECT ANY STAR COORDINATE';
      this.readoutEl.dataset.active = 'false';
    }
    this.onHoverLink(index);
  }

  setReducedMotion(_value: boolean): void {
    // 无框星图全部采用 GPU transform / opacity 过渡，遵循 prefers-reduced-motion 媒体查询
  }

  update(progress: number, projected?: readonly ProjectedStar[], mobile = false): void {
    if (this.fallback) return;
    const opacity = smoother(timeline.footerReveal[0], timeline.footerReveal[1], progress);
    if (Math.abs(opacity - this.previousOpacity) > 0.0005) {
      this.container.style.opacity = opacity.toFixed(4);
      this.previousOpacity = opacity;
    }
    const active = opacity > 0.25;
    if (active !== this.interactive) this.setInteractive(active);

    // 桌面端实时将 7 枚无框星标锚定在对应 3D 恒星的屏幕投影坐标上
    const useStarMap = !mobile && window.innerWidth > 960 && Boolean(projected?.length);
    this.container.dataset.mode = useStarMap ? 'starmap' : 'index';
    if (useStarMap && projected && opacity > 0.01) {
      for (let i = 0; i < this.anchors.length; i++) {
        const star = projected[i];
        const el = this.anchors[i];
        if (!star || !star.visible) continue;
        el.style.transform = `translate3d(${star.x.toFixed(1)}px, ${star.y.toFixed(1)}px, 0)`;
      }
    } else if (!useStarMap) {
      for (const el of this.anchors) {
        if (el.style.transform) el.style.transform = '';
      }
    }
  }

  showFallback(): void {
    this.fallback = true;
    document.documentElement.classList.add('is-fallback');
    document.body.classList.add('is-fallback');
    this.fallbackBrand.hidden = false;
    this.container.dataset.mode = 'index';
    this.container.style.opacity = '1';
    for (const el of this.anchors) el.style.transform = '';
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
