import { chromium } from 'playwright';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const baseline = process.env.QA_BASELINE === '1';
const version = JSON.parse(await readFile('package.json', 'utf8')).version;
const profile = process.env.QA_PROFILE || 'desktop';
const profiles = { desktop: { width: 1440, height: 900 }, laptop: { width: 1366, height: 768 }, mobile: { width: 390, height: 844 } };
if (!profiles[profile]) throw new Error(`Unknown QA_PROFILE: ${profile}`);
const viewport = profiles[profile];
const mobile = profile === 'mobile';
const prefix = baseline ? 'v1-baseline' : `v${version.split('.').slice(0, 2).join('.')}-${profile}`;
const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = path.resolve('output/playwright');
await mkdir(output, { recursive: true });
if (baseline && existsSync(path.join(output, 'v1-baseline-performance.json'))) throw new Error('The captured V1 baseline is preserved; refusing to overwrite it.');
const executablePath = [process.env.QA_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl'] });
const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
if (profile === 'laptop') await context.addInitScript(() => {
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 });
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 4 });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(({ baseline }) => {
  const nativeContext = HTMLCanvasElement.prototype.getContext;
  const nativeRAF = window.requestAnimationFrame.bind(window);
  let gl, ext, primary, active = null;
  const free = [], pending = [], gpu = [], cpu = [];
  window.__QA_PERF__ = { gpuSupported: false, backend: null, gpu, cpu };
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const context = nativeContext.call(this, type, ...args);
    if (type === 'webgl2' && context && !gl) {
      gl = context;
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      window.__QA_PERF__.backend = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      window.__QA_PERF__.gpuSupported = Boolean(ext);
      if (baseline && ext) for(let i = 0; i < 4; i++) free.push(gl.createQuery());
    }
    return context;
  };
  window.requestAnimationFrame = function(callback) {
    if (gl && !primary) primary = callback;
    if (callback !== primary) return nativeRAF(callback);
    return nativeRAF((now) => {
      if (baseline && ext) {
        const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
        for (let i = pending.length - 1; i >= 0; i--) {
          const query = pending[i];
          if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
            if (!disjoint) gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
            pending.splice(i, 1); free.push(query);
          }
        }
        if (free.length && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
          active = free.pop(); gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
        }
      }
      const start = performance.now();
      try { callback(now); }
      finally {
        cpu.push(performance.now() - start);
        if (active) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(active); active = null; }
      }
    });
  };
}, { baseline });

const report = { version: baseline ? 'V1 baseline' : version, profile, profileNote: profile === 'laptop' ? '1366x768 with 4-core/4-GB browser hints; same physical GPU, not a separate low-end device.' : mobile ? 'Touch/mobile viewport emulation on desktop GPU; not physical-phone performance.' : 'Desktop viewport on the local machine.', url: base, browser: await browser.version(), capturedAt: new Date().toISOString(), viewport: [viewport.width, viewport.height], runs: [], errors };
try {
  report.distHtml = await readFile('dist/index.html', 'utf8');
  await page.goto(`${base}/?debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AXIS_DEBUG__?.ready, undefined, { timeout: 20000 });
  await page.addStyleTag({ content: '#debug { display:none!important; }' });
  const scenarios = [['star', baseline ? 0.3 : 0.35, false], ['pointer-scroll-stress', 0.3, true]];
  if (!baseline) scenarios.push(['pointer-scroll-warm', 0.3, true]);
  for (const [name, progress, stress] of scenarios) {
    await page.evaluate(p => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), progress);
    await page.waitForTimeout(1500);
    const sample = await page.evaluate(({ stress, baseline }) => new Promise(resolve => {
      const metrics = window.__QA_PERF__;
      metrics.cpu.length = 0; metrics.gpu.length = 0;
      const intervals = [], debugGpu = [];
      let previous = 0, index = 0, previousGpuSamples = -1;
      const tick = now => {
        if (previous) intervals.push(now - previous);
        previous = now;
        if (stress) {
          const phase = index / 28;
          document.querySelector('#universe').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: innerWidth * (.5 + .38 * Math.sin(phase * 2.1)), clientY: innerHeight * (.5 + .35 * Math.cos(phase * 1.7)) }));
          scrollTo(0, (.44 + .26 * Math.sin(phase * .36)) * (document.documentElement.scrollHeight - innerHeight));
        }
        const debug = window.__AXIS_DEBUG__;
        if (!baseline && debug?.gpuSamples !== previousGpuSamples && debug?.gpuMs != null) {
          debugGpu.push(debug.gpuMs); previousGpuSamples = debug.gpuSamples;
        }
        if (++index < 360) { requestAnimationFrame(tick); return; }
        const stats = values => {
          if (!values.length) return null;
          const ordered = values.slice().sort((a,b)=>a-b);
          const mean = values.reduce((a,b)=>a+b,0)/values.length;
          return { samples:values.length, meanMs:+mean.toFixed(3), medianMs:+ordered[Math.floor(ordered.length/2)].toFixed(3), p95Ms:+ordered[Math.floor(ordered.length*.95)].toFixed(3) };
        };
        const cadence = stats(intervals);
        resolve({ cadence: { ...cadence, fps:+(1000/cadence.meanMs).toFixed(1) }, cpuFrameSubmit: stats(metrics.cpu),
          measurementScope: 'Cadence observes the combined page. CPU submission wraps the primary WebGL loop; GPU queries cover WebGL only. Separate Canvas 2D callbacks/raster work are not isolated by those CPU/GPU timings.',
          gpuSupported: baseline ? metrics.gpuSupported : debug.gpuSupported, gpu:stats(baseline ? metrics.gpu : debugGpu),
          backend:metrics.backend, debug:JSON.parse(JSON.stringify(debug)),
          gpuNote:(baseline ? metrics.gpuSupported : debug.gpuSupported) ? 'GPU TIME_ELAPSED query; asynchronous samples, no CPU substitution.' : 'EXT_disjoint_timer_query_webgl2 unavailable in this browser; GPU time unknown.' });
      };
      requestAnimationFrame(tick);
    }), { stress, baseline });
    report.runs.push({ name, ...sample });
    await page.screenshot({ path: path.join(output, `${prefix}-${name}.png`) });
  }
} catch(error) { errors.push(error.stack || String(error)); }
finally {
  await browser.close();
  await writeFile(path.join(output, `${prefix}-performance.json`), JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 2));
if(errors.length) process.exitCode=1;
