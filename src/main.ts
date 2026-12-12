import './styles/v2.css';
import { LoadingManager, TextureLoader, type BufferGeometry, type Mesh, type Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { site } from './config/site';
import { galleryItems } from './config/gallery';
import { QualityManager } from './config/quality';
import { chapterAt, debugStops } from './config/timeline';
import { createRenderer } from './experience/Renderer';
import { Stage, type DeferredStageAssets, type InitialStageAssets } from './scene/Stage';
import { ScrollDirector } from './director/ScrollDirector';
import { PointerController, type CursorMode } from './interaction/PointerController';
import { AmbientAudio } from './audio/AmbientAudio';
import { Loader } from './ui/Loader';
import { ChapterHud } from './ui/ChapterHud';
import { GalleryOverlay } from './ui/GalleryOverlay';
import { Footer } from './ui/Footer';
import { CustomCursor } from './ui/CustomCursor';

const required = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing required element ${selector}`);
  return el;
};

const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';

const quality = new QualityManager();
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionQuery.matches;

const canvas = required<HTMLCanvasElement>('#universe');
const loader = new Loader(required('#loader'), debug || reduced);
const hint = document.querySelector<HTMLElement>('#scroll-hint');
const skip = document.querySelector<HTMLAnchorElement>('#skip-universe');
const cursor = new CustomCursor(required('#cursor'));

const scroll = new ScrollDirector(reduced);
const pointer = new PointerController();
const audio = new AmbientAudio();

let stage: Stage | undefined;
let rafId = 0;
let disposed = false;
let ready = false;
let lastTime = 0;
let elapsed = 0;
let fps = 60;
let debugTick = 0;
let debugOut: HTMLOutputElement | undefined;
let lastHoveredGallery = -1;

// 开闸揭幕同步动画进度（0 -> 1 历时 1.65s；debug / reducedMotion 直接为 1）
let revealStartedAt = -1;
let revealProgress = debug || reduced ? 1 : 0;

const openGallery = (index: number): void => {
  if (!stage) return;
  stage.focusGallery(index);
  galleryOverlay.open(index);
  scroll.setLocked(true);
  audio.playChime(index + 1);
};

const closeGallery = (): void => {
  if (!stage || !galleryOverlay.isOpen) return;
  stage.focusGallery(-1);
  galleryOverlay.close();
  scroll.setLocked(false);
};

const galleryOverlay = new GalleryOverlay(
  required('#gallery-overlay'),
  (idx) => openGallery(idx),
  () => closeGallery(),
);

const hud = new ChapterHud(
  required<HTMLButtonElement>('#audio-toggle'),
  required('#cinema-progress'),
  required('#editorial-layer'),
  required('#gallery-whisper'),
  (stop) => {
    closeGallery();
    scroll.seekTo(stop);
  },
  () => audio.toggle(),
  reduced,
);

const footer = new Footer(
  required('#footer-scene'),
  (index) => {
    stage?.setHoveredLink(index);
    if (index >= 0) audio.playChime(index);
  },
  reduced,
);

if (debug) {
  debugOut = document.createElement('output');
  debugOut.id = 'debug';
  debugOut.setAttribute('aria-hidden', 'true');
  Object.assign(debugOut.style, {
    position: 'fixed',
    bottom: '16px',
    right: '16px',
    zIndex: '95',
    padding: '8px 10px',
    background: 'rgba(10, 12, 18, 0.72)',
    font: '11px/1.6 monospace',
    color: '#dfb567',
    whiteSpace: 'pre',
    pointerEvents: 'none',
  });
  document.body.append(debugOut);
  Object.defineProperty(window, '__AXIS_DEBUG__', {
    configurable: true,
    value: {
      get progress() { return scroll.progress; },
      get targetProgress() { return scroll.targetProgress; },
      get chapter() { return chapterAt(scroll.progress); },
      get fps() { return fps; },
      get tier() { return quality.settings.tier; },
      get count() { return quality.settings.particleCount; },
      get dpr() { return quality.settings.dpr; },
      get ready() { return ready; },
      get fullyLoaded() { return Boolean(stage?.deferredReady); },
      get reducedMotion() { return reduced; },
      get galleryFocused() { return stage?.gallery.focusedIndex ?? -1; },
      get pointerStrength() { return stage?.pointerStrength ?? 0; },
      get revealProgress() { return revealProgress; },
      get memory() { return stage?.renderer.info.memory; },
      get drawCalls() { return stage?.renderer.info.render.calls; },
      get gpuMs() { return stage?.gpu?.latestMs ?? null; },
      get time() { return elapsed; },
      seek(p: number) { closeGallery(); scroll.seekTo(p, true); },
      openGallery(i: number) { openGallery(i); },
      closeGallery() { closeGallery(); },
    },
  });
}

function createAssetLoaders(manager?: LoadingManager) {
  const texLoader = new TextureLoader(manager);
  const gltfLoader = new GLTFLoader(manager);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const loadTex = (url: string): Promise<Texture> =>
    new Promise((resolve, reject) => {
      texLoader.load(url, resolve, undefined, () => reject(new Error(`Failed texture ${url}`)));
    });

  const loadGlbGeo = (url: string): Promise<BufferGeometry> =>
    new Promise((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          let found: BufferGeometry | null = null;
          gltf.scene.traverse((child) => {
            if (!found && (child as Mesh).isMesh && (child as Mesh).geometry) {
              found = (child as Mesh).geometry;
            }
          });
          if (!found) reject(new Error(`No geometry found in ${url}`));
          else resolve(found);
        },
        undefined,
        () => reject(new Error(`Failed GLB ${url}`)),
      );
    });

  const loadBin = async (url: string): Promise<Float32Array> => {
    manager?.itemStart(url);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed binary ${url}`);
      return new Float32Array(await res.arrayBuffer());
    } finally {
      manager?.itemEnd(url);
    }
  };

  return { loadTex, loadGlbGeo, loadBin };
}

/**
 * 第一阶段首屏极速加载：仅阻塞 Act I 胜利女神、暗调万神殿底图、字体与品牌徽标（~2.7 MB）
 */
async function loadInitialAssets(): Promise<InitialStageAssets> {
  const manager = new LoadingManager();
  manager.onProgress = (_url, loaded, total) => loader.setProgress(loaded / Math.max(1, total));
  const { loadTex, loadGlbGeo } = createAssetLoaders(manager);

  const preloadImg = async (url: string): Promise<void> => {
    manager.itemStart(url);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
    } catch { /* fallback safe */ } finally {
      manager.itemEnd(url);
    }
  };

  const fontWait = (async () => {
    manager.itemStart('fonts');
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('400 48px "Cormorant Garamond"', 'AXIS STAR'),
          document.fonts.load('italic 400 48px "Cormorant Garamond"', 'STAR Ignites'),
          document.fonts.load('400 16px "JetBrains Mono"', 'AXIS 00'),
          document.fonts.load('400 18px "Noto Serif SC"', '从古典艺术到宇宙星辰'),
        ]),
        new Promise((r) => window.setTimeout(r, 1500)),
      ]);
    } catch { /* fallback safe */ } finally {
      manager.itemEnd('fonts');
    }
  })();

  const [
    paper,
    baroqueCloud,
    classicalPiranesi,
    classicalLouvre,
    frescoVitruvian,
    seraphGeometry,
    seraphAlbedo,
    seraphNormal,
    seraphRoughness,
  ] = await Promise.all([
    loadTex(site.assets.paper),
    loadTex(site.assets.baroqueCloud),
    loadTex(site.assets.classicalPiranesi),
    loadTex(site.assets.classicalLouvre),
    loadTex(site.assets.frescoVitruvian),
    loadGlbGeo(site.assets.seraphGlb),
    loadTex(site.assets.seraphAlbedo),
    loadTex(site.assets.seraphNormal),
    loadTex(site.assets.seraphRoughness),
    preloadImg(site.assets.wordmark),
    preloadImg(site.assets.altLogo),
    fontWait,
  ]);

  return {
    temple: {
      paper,
      baroqueCloud,
      classicalPiranesi,
      classicalLouvre,
      frescoVitruvian,
    },
    seraphGeometry,
    seraphAlbedo,
    seraphNormal,
    seraphRoughness,
  };
}

/**
 * 第二阶段后台静默流式加载：单项故障隔离，远端资源异常绝不拖垮已就绪的 Act I 体验
 */
async function loadDeferredAssets(): Promise<DeferredStageAssets> {
  const { loadTex, loadGlbGeo, loadBin } = createAssetLoaders();
  const safe = <T,>(promise: Promise<T>): Promise<T | undefined> =>
    promise.catch((err) => {
      console.warn('AXIS-STAR deferred asset skipped:', err);
      return undefined;
    });

  const [
    classicalPantheon,
    frescoCellarius,
    milkyWay,
    davidGeometry,
    davidNormal,
    davidAo,
    adamLeft,
    adamRight,
    davidParticles,
    handsParticles,
    gallery,
  ] = await Promise.all([
    safe(loadTex(site.assets.classicalPantheon)),
    safe(loadTex(site.assets.frescoCellarius)),
    safe(loadTex(site.assets.milkyWay)),
    safe(loadGlbGeo(site.assets.davidGlb)),
    safe(loadTex(site.assets.davidNormal)),
    safe(loadTex(site.assets.davidAo)),
    safe(loadTex(site.assets.adamLeft)),
    safe(loadTex(site.assets.adamRight)),
    safe(loadBin(site.assets.davidParticles)),
    safe(loadBin(site.assets.handsParticles)),
    Promise.all(galleryItems.map((item) => safe(loadTex(item.image)).then((t) => t ?? null))),
  ]);

  return {
    classicalPantheon,
    frescoCellarius,
    milkyWay,
    davidGeometry,
    davidNormal,
    davidAo,
    adamLeft,
    adamRight,
    davidParticles,
    handsParticles,
    gallery,
  };
}

function tick(now: number): void {
  if (disposed || document.hidden || !stage) return;
  const rawDt = lastTime ? (now - lastTime) / 1000 : 1 / 60;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;

  if (rawDt > 0 && rawDt < 0.25) fps += (1 / rawDt - fps) * 0.05;
  if (quality.update(rawDt)) stage.resize();

  if (revealStartedAt >= 0 && revealProgress < 1) {
    revealProgress = Math.min(1, (now - revealStartedAt) / 1650);
  }

  const p = scroll.update(now, dt, reduced);
  pointer.update(dt);
  audio.update(p, scroll.velocity);

  stage.update(
    p,
    elapsed,
    dt,
    scroll.velocity,
    pointer.x,
    pointer.y,
    pointer.velocityX,
    pointer.velocityY,
    pointer.active,
    pointer.overInteractiveDom || galleryOverlay.isOpen,
    reduced,
    revealProgress,
  );

  const hoveredCard = stage.gallery.hoveredIndex;
  if (hoveredCard !== lastHoveredGallery) {
    lastHoveredGallery = hoveredCard;
    if (hoveredCard >= 0) audio.playChime(hoveredCard);
  }

  const isMobile = quality.settings.mobile;
  const whisperIdx = isMobile ? stage.gallery.activeMobileIndex : hoveredCard;
  hud.updateGalleryWhisper(whisperIdx, isMobile, galleryOverlay.isOpen);

  const cursorMode: CursorMode = galleryOverlay.isOpen
    ? (pointer.overInteractiveDom ? 'link' : 'default')
    : hoveredCard >= 0
      ? 'view'
      : pointer.overInteractiveDom
        ? 'link'
        : 'default';
  cursor.update(pointer.clientX, pointer.clientY, pointer.active && pointer.isFine, cursorMode, dt);
  canvas.style.cursor = hoveredCard >= 0 ? 'pointer' : 'default';

  hud.update(p, galleryOverlay.isOpen, revealProgress);
  footer.update(p, stage.constellation.projected, isMobile);

  if (hint) {
    const showHint = ready && revealProgress > 0.72 && p < 0.04 && !galleryOverlay.isOpen;
    hint.style.opacity = showHint ? String(Math.min(1, (1 - p / 0.04) * ((revealProgress - 0.72) / 0.28))) : '0';
    hint.style.visibility = showHint ? 'visible' : 'hidden';
  }

  debugTick += dt;
  if (debugOut && debugTick > 0.2) {
    debugTick = 0;
    const streamFlag = stage.deferredReady ? 'FULL' : 'STREAM';
    debugOut.textContent = `CH 0${chapterAt(p)}  p=${p.toFixed(4)}  v=${scroll.velocity.toFixed(2)}  [${streamFlag}]\n${fps.toFixed(0)} fps · ${quality.settings.tier} · DPR ${quality.settings.dpr}\n${quality.settings.particleCount.toLocaleString()} pts · calls ${stage.renderer.info.render.calls}`;
  }

  rafId = requestAnimationFrame(tick);
}

function showFallback(): void {
  ready = true;
  revealProgress = 1;
  cancelAnimationFrame(rafId);
  stage?.dispose();
  stage = undefined;
  footer.showFallback();
  void loader.complete();
}

const onCanvasClick = (event: MouseEvent): void => {
  if (!stage || galleryOverlay.isOpen || pointer.overInteractiveDom) return;
  const ndcX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  const ndcY = 1 - (event.clientY / Math.max(1, window.innerHeight)) * 2;
  const hit = stage.hitTestGallery(ndcX, ndcY);
  if (hit >= 0) openGallery(hit);
};

const onKeyDown = (event: KeyboardEvent): void => {
  if (event.key === 'Escape' && galleryOverlay.isOpen) {
    closeGallery();
    return;
  }
  if (galleryOverlay.isOpen && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
    const cur = stage?.gallery.focusedIndex ?? 0;
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    openGallery((cur + delta + galleryItems.length) % galleryItems.length);
    return;
  }
  if (debug && /^[1-9]$/.test(event.key) && !(event.target instanceof HTMLInputElement)) {
    closeGallery();
    const idx = Math.min(debugStops.length - 1, Number(event.key) - 1);
    scroll.seekTo(debugStops[idx], true);
  }
};

const onResize = (): void => {
  quality.resize();
  stage?.resize();
};

const onVisibility = (): void => {
  cancelAnimationFrame(rafId);
  lastTime = 0;
  audio.setPaused(document.hidden);
  if (!document.hidden && stage && !disposed) rafId = requestAnimationFrame(tick);
};

const onMotionChange = (event: MediaQueryListEvent): void => {
  reduced = event.matches;
  hud.setReducedMotion(reduced);
  footer.setReducedMotion(reduced);
  if (reduced) revealProgress = 1;
};

const onContextLost = (event: Event): void => {
  event.preventDefault();
  showFallback();
};

const onSkip = (event: Event): void => {
  event.preventDefault();
  closeGallery();
  scroll.seekTo(1, true);
  window.setTimeout(() => {
    required('#footer-scene').querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
  }, 60);
};

canvas.addEventListener('click', onCanvasClick);
window.addEventListener('resize', onResize, { passive: true });
window.addEventListener('keydown', onKeyDown);
document.addEventListener('visibilitychange', onVisibility);
motionQuery.addEventListener('change', onMotionChange);
canvas.addEventListener('webglcontextlost', onContextLost);
skip?.addEventListener('click', onSkip);

async function start(): Promise<void> {
  if (params.get('fallback') === '1') {
    showFallback();
    return;
  }
  let renderer: ReturnType<typeof createRenderer> | undefined;
  try {
    renderer = createRenderer(canvas, quality.settings.dpr);
    const initial = await loadInitialAssets();
    if (disposed) {
      renderer.dispose();
      return;
    }
    stage = new Stage(renderer, quality, initial, debug);
    ready = true;
    document.body.dataset.ready = 'true';
    rafId = requestAnimationFrame(tick);

    // 后台静默流式挂载 Act II–IV 资源，绝不阻塞首屏开闸仪轨
    void loadDeferredAssets().then((deferred) => {
      if (disposed || !stage) return;
      stage.attachDeferredAssets(deferred);
      document.body.dataset.fullyLoaded = 'true';
    });

    await loader.complete(() => {
      if (debug || reduced) {
        revealProgress = 1;
      } else {
        revealStartedAt = performance.now();
        revealProgress = 0;
      }
    });
  } catch (error) {
    renderer?.dispose();
    console.warn('AXIS-STAR V2.4 switching to accessible fallback.', error);
    showFallback();
  }
}

void start();

function dispose(): void {
  disposed = true;
  cancelAnimationFrame(rafId);
  canvas.removeEventListener('click', onCanvasClick);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('keydown', onKeyDown);
  document.removeEventListener('visibilitychange', onVisibility);
  motionQuery.removeEventListener('change', onMotionChange);
  canvas.removeEventListener('webglcontextlost', onContextLost);
  skip?.removeEventListener('click', onSkip);
  stage?.dispose();
  scroll.dispose();
  pointer.dispose();
  quality.dispose();
  audio.dispose();
  loader.dispose();
  hud.dispose();
  galleryOverlay.dispose();
  footer.dispose();
  cursor.dispose();
  debugOut?.remove();
}

if (import.meta.hot) import.meta.hot.dispose(dispose);
