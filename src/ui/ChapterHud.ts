import { site } from '../config/site';
import { bell, chapterAt, editorialIndexAt, smooth, timeline } from '../config/timeline';

/**
 * V2.2 无界电影极简 HUD：
 * 1. 移除顶部整排导航与左侧大进度条，保留 98% 纯净无界视口
 * 2. 右上角一枚 36px 极简声波图标开关（解锁 Web Audio 环境声）
 * 3. 底边 1px 极细发丝进度条 + 5 颗微星点（静止淡隐、悬停清晰、可点击快跳章节）
 * 4. 极简五幕诗意标题层（仅保留 1 句大标题 + 1 行中文短诗；第四幕全屏零常驻文字）
 */
export class ChapterHud {
  private readonly dotButtons: HTMLButtonElement[] = [];
  private readonly hairlineFill: HTMLSpanElement;
  private readonly editorialBlock: HTMLDivElement;
  private readonly heading: HTMLHeadingElement;
  private readonly headingTop: HTMLSpanElement;
  private readonly headingItalic: HTMLElement;
  private readonly cnTitle: HTMLParagraphElement;

  private activeChapter = -1;
  private activeEditorial = -1;
  private lastNight = -1;
  private readonly controller = new AbortController();

  // 五幕极简标题显隐窗口（Act IV & V 不占常驻文字层）
  private readonly windows: readonly [number, number, number, number][] = [
    [0.00, 0.015, 0.145, 0.175], // Act I: 胜利女神粒子开始风化前柔和淡出
    [0.265, 0.295, 0.415, 0.44], // Act II: 大卫结晶完成后优雅浮现
    [0.455, 0.49, 0.585, 0.615], // Act III: 创世火花与日蚀跃迁
    [0.99, 1.0, 1.1, 1.2],       // Act IV: 星海画廊全屏无常驻文字
    [0.99, 1.0, 1.1, 1.2],       // Act V: 终章由 Footer 接管
  ];

  constructor(
    private readonly audioBtn: HTMLButtonElement,
    private readonly progressNav: HTMLElement,
    editorial: HTMLElement,
    onNavigate: (stop: number) => void,
    onToggleAudio: () => boolean,
  ) {
    // 1. 右上角极简声波图标按钮
    this.audioBtn.addEventListener('click', () => {
      const on = onToggleAudio();
      this.audioBtn.setAttribute('aria-pressed', String(on));
    }, { signal: this.controller.signal });

    // 2. 底边 1px 极细发丝进度条 + 5 颗可点微星点
    const track = document.createElement('div');
    track.className = 'cinema-hairline';
    this.hairlineFill = document.createElement('span');
    this.hairlineFill.className = 'cinema-hairline-fill';
    track.append(this.hairlineFill);

    const dots = document.createElement('div');
    dots.className = 'cinema-dots';
    site.nav.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cinema-dot';
      btn.setAttribute('aria-label', `${item.index} ${item.label}`);
      btn.title = `${item.index} · ${item.label}`;
      btn.addEventListener('click', () => onNavigate(item.stop), { signal: this.controller.signal });
      this.dotButtons.push(btn);
      dots.append(btn);
    });
    this.progressNav.replaceChildren(dots, track);

    // 3. 极简两行策展大标题（零眉标、零冗长段落）
    this.editorialBlock = document.createElement('div');
    this.editorialBlock.className = 'editorial-block';
    this.heading = document.createElement('h2');
    this.heading.className = 'editorial-heading';
    this.headingTop = document.createElement('span');
    this.headingItalic = document.createElement('em');
    this.heading.append(this.headingTop, this.headingItalic);
    this.cnTitle = document.createElement('p');
    this.cnTitle.className = 'editorial-cn';
    this.editorialBlock.append(this.heading, this.cnTitle);
    editorial.replaceChildren(this.editorialBlock);
  }

  update(progress: number, galleryFocused: boolean, revealProgress: number): void {
    // 1. 昼夜双态 CSS 变量实时同步
    const night = smooth(timeline.darkTheme[0], timeline.darkTheme[1], progress);
    if (Math.abs(night - this.lastNight) > 0.002) {
      document.documentElement.style.setProperty('--night', night.toFixed(4));
      this.lastNight = night;
    }

    // 2. 底边发丝进度与 5 颗星点状态
    const chapter = chapterAt(progress);
    if (chapter !== this.activeChapter) {
      this.activeChapter = chapter;
      this.dotButtons.forEach((btn, idx) => btn.classList.toggle('is-active', idx === chapter - 1));
    }
    this.hairlineFill.style.transform = `scaleX(${progress.toFixed(4)})`;
    this.progressNav.dataset.hidden = String(galleryFocused || progress > 0.94);

    // 3. 极简标题切场与显隐
    const edIdx = editorialIndexAt(progress);
    if (edIdx !== this.activeEditorial) {
      this.activeEditorial = edIdx;
      const ch = site.chapters[edIdx];
      this.headingTop.textContent = ch.headlineTop;
      this.headingItalic.textContent = ch.headlineItalic;
      this.headingItalic.hidden = !ch.headlineItalic;
      this.cnTitle.textContent = ch.cnTitle;
      this.editorialBlock.dataset.layout = ch.layout;
    }

    const ch = site.chapters[edIdx];
    const win = this.windows[edIdx];
    const baseOpacity = ch.layout === 'none'
      ? 0
      : edIdx === 0
        ? (1 - smooth(win[2], win[3], progress)) * smooth(0.35, 0.95, revealProgress)
        : bell(win[0], win[1], win[2], win[3], progress);
    const finalOpacity = galleryFocused ? 0 : baseOpacity;
    this.editorialBlock.style.opacity = finalOpacity.toFixed(4);
    this.editorialBlock.style.visibility = finalOpacity > 0.01 ? 'visible' : 'hidden';
  }

  dispose(): void {
    this.controller.abort();
  }
}
