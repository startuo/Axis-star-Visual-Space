import './styles/global.css';
import { LoadingManager, type BufferAttribute } from 'three';
import { site } from './config/site';
import { QualityManager } from './config/quality';
import { actAt, actStops } from './config/timeline';
import { createRenderer } from './experience/Renderer';
import { Universe } from './experience/Universe';
import { ScrollController } from './interaction/ScrollController';
import { PointerController } from './interaction/PointerController';
import { CrystalLinkLayer } from './interaction/CrystalLinkLayer';
import { Loader } from './ui/Loader';
import { Footer } from './ui/Footer';
import { Captions } from './ui/Captions';
import { IntroController } from './interaction/IntroController';

const required = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
};
const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';
const stage = required('#stage');
const canvas = required<HTMLCanvasElement>('#universe');
const loader = new Loader(required('#loader'));
const footer = new Footer(required('#footer-scene'));
const captions = new Captions(required('#act-caption'));
const scroll = new ScrollController();
const pointer = new PointerController();
const quality = new QualityManager();
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionQuery.matches;
let universe: Universe | undefined;
let frame = 0;
let disposed = false;
let ready = false;
let last = 0;
let time = 0;
let intro: IntroController | undefined;
let fps = 60;
let debugInterval = 0;
let greetingFonts: Promise<boolean> = Promise.resolve(false);
let fontReadyAtSampling = false;
const links = new CrystalLinkLayer(required('#crystal-links'), index => universe?.crystals.setActive(index));
const hint = document.querySelector<HTMLElement>('#scroll-hint');
const skip = document.querySelector<HTMLAnchorElement>('#skip-universe');
required('#greeting-description').textContent = `${site.greeting.english}. ${site.greeting.chinese}。`;
let debugOutput: HTMLOutputElement | undefined;

if (debug) {
  debugOutput = document.createElement('output');
  debugOutput.id = 'debug';
  debugOutput.setAttribute('aria-hidden', 'true');
  Object.assign(debugOutput.style, { position: 'fixed', top: '16px', left: '16px', zIndex: '20', font: '11px/1.7 monospace', color: '#d1d1d1', whiteSpace: 'pre', pointerEvents: 'none' });
  document.body.append(debugOutput);
  Object.defineProperty(window, '__AXIS_DEBUG__', { configurable: true, value: {
    get progress() { return scroll.renderProgress; },
    get targetProgress() { return scroll.targetProgress; },
    get act() { return actAt(scroll.renderProgress); },
    get fps() { return fps; },
    get tier() { return quality.settings.tier; },
    get count() { return quality.settings.count; },
    get dpr() { return quality.settings.dpr; },
    get reducedMotion() { return reduced; },
    get ready() { return ready; },
    get memory() { return universe?.renderer.info.memory; },
    get drawCalls() { return universe?.renderer.info.render.calls; },
    get points() { return universe?.renderer.info.render.points; },
    get activeCrystal() { return universe?.crystals.active ?? -1; },
    get starCount() { return universe?.star.count ?? 0; },
    get starIsPoints() { return universe?.star.object.isPoints ?? false; },
    get greetingLanguage() { return universe?.star.language ?? 0; },
    get greetingProximity() { return universe?.star.proximity ?? false; },
    get glyphRevision() { return universe?.star.glyphRevision ?? 0; },
    get glyphBufferVersions() { return universe ? [(universe.star.object.geometry.getAttribute('position') as BufferAttribute).version, (universe.star.object.geometry.getAttribute('aChinese') as BufferAttribute).version] : []; },
    get ambientCount() { return universe?.ambient.count ?? 0; },
    get introActive() { return intro?.active ?? false; },
    get introElapsed() { return intro?.elapsed ?? 0; },
    get earthFormation() { return intro?.formation ?? 1; },
    get pointerStrength() { return universe?.pointerStrength ?? 0; },
    get pointerRadius() { return universe?.pointerRadius ?? 0; },
    get pointerVelocity() { return universe ? [universe.pointerVelocity.x, universe.pointerVelocity.y] : [0, 0]; },
    get gpuSupported() { return universe?.gpu?.supported ?? false; },
    get gpuMs() { return universe?.gpu?.latestMs ?? null; },
    get gpuSamples() { return universe?.gpu?.samples ?? 0; },
    get time() { return time; },
  } });
}

const manager = new LoadingManager();
manager.onProgress = (_url, loaded, total) => loader.setProgress(loaded / total);
async function assets(): Promise<[Float32Array, Float32Array]> {
  const binaryUrls = ['/assets/logo-targets.bin', '/assets/earth-targets.bin'];
  const imageUrls = [site.assets.primaryLogo, site.assets.wordmark];
  const all = [...binaryUrls, ...imageUrls, 'display-font'];
  all.forEach(url => manager.itemStart(url));
  const binary = binaryUrls.map(async url => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Could not load ${url}`);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength % 12 || buffer.byteLength < 12) throw new Error(`Invalid target data ${url}`);
      return new Float32Array(buffer);
    } finally { manager.itemEnd(url); }
  });
  const images = imageUrls.map(async url => {
    try { const image = new Image(); image.src = url; await image.decode(); }
    finally { manager.itemEnd(url); }
  });
  greetingFonts = (async () => {
    try {
      await Promise.all([
        document.fonts.load(`${site.fonts.greetingWeight} 100px ${site.fonts.greeting}`, 'Hello, I am '),
        document.fonts.load(`${site.fonts.greetingEmphasisWeight} 100px ${site.fonts.greeting}`, 'STAR'),
        document.fonts.load(`400 100px ${site.fonts.cjk}`, site.greeting.chinese),
      ]);
      fontReadyAtSampling = true;
      return true;
    }
    catch { return false; /* System fallback remains available. */ }
  })();
  const fonts = (async () => {
    let timeout = 0;
    try {
      await Promise.race([greetingFonts, new Promise(resolve => { timeout = window.setTimeout(resolve, 1500); })]);
    } finally { clearTimeout(timeout); manager.itemEnd('display-font'); }
  })();
  const results = await Promise.all([...binary, ...images, fonts]);
  return [results[0] as Float32Array, results[1] as Float32Array];
}

function loop(now: number): void {
  if (disposed || document.hidden || !universe) return;
  const rawDt = last ? (now - last) / 1000 : 1 / 60;
  last = now;
  const dt = Math.min(rawDt, .05);
  time += dt;
  intro!.update(dt, scroll.targetProgress > .001, reduced);
  if (!ready) loader.updateIntro(intro!.elapsed);
  if (!ready && !intro!.active) {
    ready = true;
    document.body.dataset.ready = 'true';
  }
  if (rawDt > 0 && rawDt < .25) fps += (1 / rawDt - fps) * .05;
  if (quality.update(rawDt)) universe.resize();
  const p = scroll.update(intro!.active ? 0 : dt, reduced);
  pointer.update(dt);
  universe.update(p, time, dt, pointer.x, pointer.y, pointer.active && !intro!.active, reduced, intro!.openness, pointer.velocityX, pointer.velocityY, pointer.overLink, intro!.formation);
  links.update(universe.crystals.points, p);
  footer.update(p);
  captions.update(intro!.active ? 0 : Math.max(.05, p));
  if (hint) {
    hint.style.opacity = ready && p < .035 ? String(1 - p / .035) : '0';
    hint.style.visibility = ready && p < .035 ? 'visible' : 'hidden';
  }
  debugInterval += dt;
  if (debugOutput && debugInterval > .2) {
    debugInterval = 0;
    debugOutput.textContent = `ACT 0${actAt(p)}  ${p.toFixed(4)}\n${fps.toFixed(0)} fps · ${quality.settings.tier}\n${quality.settings.count.toLocaleString()} particles · DPR ${quality.settings.dpr}\n${pointer.x.toFixed(2)}, ${pointer.y.toFixed(2)}`;
  }
  frame = requestAnimationFrame(loop);
}

function showFallback(): void {
  ready = true;
  cancelAnimationFrame(frame);
  universe?.dispose(); universe = undefined;
  document.body.classList.add('is-fallback');
  canvas.hidden = true;
  required('#crystal-links').hidden = true;
  required('#act-caption').hidden = true;
  required('#scroll-track').hidden = true;
  if (hint) hint.hidden = true;
  if (skip) skip.hidden = true;
  footer.showFallback();
  void loader.complete();
}

const onResize = (): void => { quality.resize(); universe?.resize(); };
const onVisibility = (): void => {
  cancelAnimationFrame(frame);
  last = 0;
  if (!document.hidden && universe && !disposed) frame = requestAnimationFrame(loop);
};
const onMotion = (event: MediaQueryListEvent): void => { reduced = event.matches; };
const onContextLost = (event: Event): void => { event.preventDefault(); showFallback(); };
const onKey = (event: KeyboardEvent): void => {
  if (debug && /^[1-5]$/.test(event.key) && !(event.target instanceof HTMLInputElement)) scroll.seek(actStops[Number(event.key) - 1]);
};
const onSkip = (event: Event): void => {
  event.preventDefault();
  scroll.seek(1);
  const focusFooter = (): void => {
    if (disposed) return;
    if (scroll.renderProgress < .97) { requestAnimationFrame(focusFooter); return; }
    required('#footer-scene').querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
  };
  requestAnimationFrame(focusFooter);
};
window.addEventListener('resize', onResize, { passive: true });
window.addEventListener('keydown', onKey);
document.addEventListener('visibilitychange', onVisibility);
motionQuery.addEventListener('change', onMotion);
canvas.addEventListener('webglcontextlost', onContextLost);
skip?.addEventListener('click', onSkip);

async function start(): Promise<void> {
  if (params.get('fallback') === '1') { showFallback(); return; }
  let renderer: ReturnType<typeof createRenderer> | undefined;
  try {
    renderer = createRenderer(canvas, quality.settings.dpr);
    const [logo, earth] = await assets();
    if (disposed) { renderer.dispose(); return; }
    universe = new Universe(renderer, quality, logo, earth, debug);
    if (!fontReadyAtSampling) void greetingFonts.then(loaded => {
      if (loaded && !disposed && universe) universe.star.resampleGlyphs();
    });
    intro = new IntroController(reduced || scroll.targetProgress > .001);
    loader.beginIntro();
    frame = requestAnimationFrame(loop);
  } catch (error) {
    renderer?.dispose();
    console.warn('AXIS-STAR is using its accessible fallback.', error);
    showFallback();
  }
}
void start();

function dispose(): void {
  disposed = true;
  cancelAnimationFrame(frame);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('keydown', onKey);
  document.removeEventListener('visibilitychange', onVisibility);
  motionQuery.removeEventListener('change', onMotion);
  canvas.removeEventListener('webglcontextlost', onContextLost);
  skip?.removeEventListener('click', onSkip);
  universe?.dispose(); scroll.dispose(); pointer.dispose(); quality.dispose();
  loader.dispose(); footer.dispose(); captions.dispose(); links.dispose(); debugOutput?.remove();
  if (debug) Reflect.deleteProperty(window, '__AXIS_DEBUG__');
}
if (import.meta.hot) import.meta.hot.dispose(dispose);
