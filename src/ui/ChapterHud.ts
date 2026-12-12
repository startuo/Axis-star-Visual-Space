import gsap from 'gsap';
import { galleryItems } from '../config/gallery';
import { site } from '../config/site';
import { bell, chapterAt, editorialIndexAt, smooth, timeline } from '../config/timeline';

/**
 * V2.4 无界电影极简 HUD：
 * 1. 移除顶部整排导航与左侧大进度条，保留 98% 纯净无界视口
 * 2. 右上角一枚 36px 极简声波图标开关（含桌面微磁吸阻尼触感）
 * 3. 底边 1px 极细发丝进度条 + 5 颗微磁吸星点（可点击快跳章节）
 * 4. 极简五幕诗意标题层 + GSAP 遮罩逐行升起电影入场动效
 * 5. 第四幕星海画廊底边极微策展轻提示（桌面悬停显示作品名 / 移动端显示 TAP TO INSPECT）
 */
export class ChapterHud {
  private readonly dotButtons: HTMLButtonElement[] = [];
  private readonly hairlineFill: HTMLSpanElement;
  private readonly editorialBlock: HTMLDivElement;
  private readonly heading: HTMLHeadingElement;
  private readonly headingTopMask: HTMLSpanElement;
  private readonly headingTop: HTMLSpanElement;
  private readonly headingItalicMask: HTMLSpanElement;
  private readonly headingItalic: HTMLElement;
  private readonly cnTitleMask: HTMLDivElement;
  private readonly cnTitle: HTMLParagraphElement;
  private readonly whisperEl: HTMLElement;

  private activeChapter = -1;
  private activeEditorial = -1;
  private lastNight = -1;
  private heroRevealPlayed = false;
  private lastWhisperKey = '';
  private reducedMotion: boolean;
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
    whisperEl: HTMLElement,
    onNavigate: (stop: number) => void,
    onToggleAudio: () => boolean,
    reducedMotion = false,
  ) {
    this.whisperEl = whisperEl;
    this.reducedMotion = reducedMotion;

    // 1. 右上角极简声波图标按钮 + 桌面端轻微磁吸阻尼
    this.audioBtn.addEventListener('click', () => {
      const on = onToggleAudio();
      this.audioBtn.setAttribute('aria-pressed', String(on));
    }, { signal: this.controller.signal });
    this.bindMagnetic(this.audioBtn, 4.5, 1.06);

    // 2. 底边 1px 极细发丝进度条 + 5 颗可点微磁吸星点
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
      this.bindMagnetic(btn, 3.2, 1.0);
      this.dotButtons.push(btn);
      dots.append(btn);
    });
    this.progressNav.replaceChildren(dots, track);

    // 3. 极简两行策展大标题（每行外包裁切遮罩，供 GSAP 逐行升起）
    this.editorialBlock = document.createElement('div');
    this.editorialBlock.className = 'editorial-block';
    this.heading = document.createElement('h2');
    this.heading.className = 'editorial-heading';

    this.headingTopMask = document.createElement('span');
    this.headingTopMask.className = 'editorial-line';
    this.headingTop = document.createElement('span');
    this.headingTop.className = 'editorial-line-inner';
    this.headingTopMask.append(this.headingTop);

    this.headingItalicMask = document.createElement('span');
    this.headingItalicMask.className = 'editorial-line editorial-line-italic';
    this.headingItalic = document.createElement('em');
    this.headingItalic.className = 'editorial-line-inner';
    this.headingItalicMask.append(this.headingItalic);

    this.heading.append(this.headingTopMask, this.headingItalicMask);

    this.cnTitleMask = document.createElement('div');
    this.cnTitleMask.className = 'editorial-line editorial-line-cn';
    this.cnTitle = document.createElement('p');
    this.cnTitle.className = 'editorial-cn editorial-line-inner';
    this.cnTitleMask.append(this.cnTitle);

    this.editorialBlock.append(this.heading, this.cnTitleMask);
    editorial.replaceChildren(this.editorialBlock);
  }

  private bindMagnetic(el: HTMLElement, maxShift: number, hoverScale: number): void {
    const finePointer = (): boolean => !this.reducedMotion && window.matchMedia('(pointer: fine)').matches;

    el.addEventListener('pointermove', (e: PointerEvent) => {
      if (!finePointer()) return;
      const rect = el.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      gsap.to(el, {
        x: Math.max(-1, Math.min(1, nx)) * maxShift,
        y: Math.max(-1, Math.min(1, ny)) * maxShift,
        scale: hoverScale,
        duration: 0.32,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    }, { signal: this.controller.signal });

    el.addEventListener('pointerleave', () => {
      gsap.to(el, {
        x: 0,
        y: 0,
        scale: 1,
        duration: 0.52,
        ease: 'elastic.out(1, 0.55)',
        overwrite: 'auto',
      });
    }, { signal: this.controller.signal });
  }

  private playTitleReveal(instant = false): void {
    const targets: HTMLElement[] = [this.headingTop];
    if (!this.headingItalicMask.hidden) targets.push(this.headingItalic);
    if (this.cnTitle.textContent) targets.push(this.cnTitle);

    gsap.killTweensOf([this.headingTop, this.headingItalic, this.cnTitle]);
    if (this.reducedMotion || instant) {
      gsap.set(targets, { yPercent: 0, opacity: 1 });
      return;
    }

    gsap.fromTo(
      targets,
      { yPercent: 112, opacity: 0 },
      {
        yPercent: 0,
        opacity: 1,
        duration: 0.54,
        stagger: 0.055,
        ease: 'power3.out',
        overwrite: 'auto',
      },
    );
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
    if (value) {
      gsap.set([this.headingTop, this.headingItalic, this.cnTitle], { yPercent: 0, opacity: 1 });
      gsap.set([this.audioBtn, ...this.dotButtons], { x: 0, y: 0, scale: 1 });
    }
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

    // 3. 极简标题切场、GSAP 遮罩逐行揭示与显隐
    const edIdx = editorialIndexAt(progress);
    if (edIdx !== this.activeEditorial) {
      this.activeEditorial = edIdx;
      const ch = site.chapters[edIdx];
      this.headingTop.textContent = ch.headlineTop;
      this.headingItalic.textContent = ch.headlineItalic;
      this.headingItalicMask.hidden = !ch.headlineItalic;
      this.cnTitle.textContent = ch.cnTitle;
      this.editorialBlock.dataset.layout = ch.layout;

      if (ch.layout !== 'none') {
        if (edIdx === 0 && revealProgress < 0.35) {
          this.heroRevealPlayed = false;
        } else {
          if (edIdx === 0) this.heroRevealPlayed = true;
          this.playTitleReveal(edIdx === 0 && revealProgress >= 0.99);
        }
      }
    }

    // Act I 开闸揭幕到达文字显现阈值时触发首次逐行升起
    if (edIdx === 0 && !this.heroRevealPlayed && revealProgress >= 0.35) {
      this.heroRevealPlayed = true;
      this.playTitleReveal(false);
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

  /** 第四幕画廊底部极微策展轻提示（仅当状态变化时写入 DOM） */
  updateGalleryWhisper(index: number, mobile: boolean, galleryFocused: boolean): void {
    const visible = index >= 0 && !galleryFocused;
    const key = visible ? `${index}:${mobile ? 'm' : 'd'}` : 'hidden';
    if (key === this.lastWhisperKey) return;
    this.lastWhisperKey = key;

    if (!visible) {
      this.whisperEl.dataset.visible = 'false';
      this.whisperEl.setAttribute('aria-hidden', 'true');
      return;
    }

    const item = galleryItems[index];
    if (!item) return;

    const code = document.createElement('span');
    code.className = 'whisper-code';
    code.textContent = item.code;

    const sep = document.createElement('span');
    sep.className = 'whisper-sep';
    sep.textContent = '·';

    const title = document.createElement('span');
    title.className = 'whisper-title';
    title.textContent = item.title;

    const tail = document.createElement('span');
    tail.className = mobile ? 'whisper-hint' : 'whisper-zh';
    tail.textContent = mobile ? 'TAP TO INSPECT' : item.titleZh;

    this.whisperEl.replaceChildren(code, sep, title, tail);
    this.whisperEl.dataset.visible = 'true';
    this.whisperEl.setAttribute('aria-hidden', 'false');
  }

  dispose(): void {
    this.controller.abort();
    gsap.killTweensOf([this.headingTop, this.headingItalic, this.cnTitle, this.audioBtn, ...this.dotButtons]);
  }
}
