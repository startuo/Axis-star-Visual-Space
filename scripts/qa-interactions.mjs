import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = 'output/playwright';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const report = { failures: [], activated: [], warnings: [], loading: false };
const check = (condition, message) => { if (!condition) report.failures.push(message); };
const watchErrors = page => page.on('pageerror', error => report.failures.push(String(error)));
const seek = async (page, p) => {
  await page.evaluate(p => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * p), p);
  await page.waitForFunction(p => Math.abs(window.__AXIS_DEBUG__.progress - p) < .0002, p);
};
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watchErrors(page);
  page.on('console', message => { if (message.type() === 'warning' || message.type() === 'error') report.warnings.push(message.text()); });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/*targets.bin', async route => { await gate; await route.continue(); });
  await page.goto(`${base}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loader img');
  await page.locator('#loader img').evaluate(img => img.decode());
  await page.screenshot({ path: `${output}/loader.png` });
  report.loading = await page.locator('#loader').evaluate(el => !el.hidden && el.getAttribute('aria-busy') === 'true' && el.querySelector('img').src.endsWith('/axis-primary.png'));
  check(report.loading, 'Original AXIS loader not visible during real loading');
  release();
  await page.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  await page.addStyleTag({ content: '#debug { display:none!important }' });
  await page.screenshot({ path: `${output}/glass-opening.png` });

  await seek(page, .175);
  await page.mouse.move(790, 410);
  await page.waitForFunction(() => window.__AXIS_DEBUG__.pointerStrength > .4);
  const earthStrength = await page.evaluate(() => window.__AXIS_DEBUG__.pointerStrength);
  await page.screenshot({ path: `${output}/black-hole-earth.png` });
  await seek(page, .35);
  await page.waitForTimeout(500);
  const hero = await page.evaluate(() => ({strength:window.__AXIS_DEBUG__.pointerStrength,renderer:window.__AXIS_DEBUG__.greetingRenderer,count:window.__AXIS_DEBUG__.starCount}));
  check(hero.renderer === 'canvas2d' && hero.count > 0, 'Greeting must use Canvas 2D');
  check(hero.strength > 0 && hero.strength < earthStrength * .9, 'Black hole should be attenuated in STAR hero');
  await seek(page, .515);
  await page.waitForFunction(() => window.__AXIS_DEBUG__.pointerStrength > .8);
  await page.screenshot({ path: `${output}/black-hole-galaxy.png` });
  const active = await page.evaluate(() => window.__AXIS_DEBUG__.pointerStrength);
  await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' })));
  await page.waitForFunction(() => window.__AXIS_DEBUG__.pointerStrength < .005);
  const restored = await page.evaluate(() => window.__AXIS_DEBUG__.pointerStrength);
  report.blackHole = { earthStrength, hero, galaxyStrength:active, restored };
  await page.screenshot({ path: `${output}/black-hole-restored.png` });

  report.crystalWindow = [];
  for (const [progress, expected] of [[.725, false], [.735, true], [.8, true], [.902, true], [.91, false]]) {
    await seek(page, progress);
    const enabled = await page.locator('#crystal-links').evaluate(el => !el.inert);
    report.crystalWindow.push({ progress, enabled });
    check(enabled === expected, `Crystal interaction window incorrect at ${progress}`);
  }
  await seek(page, .8);
  await page.mouse.move(720, 450);
  await page.waitForTimeout(500);
  check((await page.evaluate(() => window.__AXIS_DEBUG__.pointerStrength)) < .12, 'Black hole should be attenuated over AXIS logo');
  await page.evaluate(() => {
    window.__QA_LINKS__ = [];
    document.addEventListener('click', e => {
      const anchor = e.target.closest('a[target="_blank"]');
      if (anchor) { e.preventDefault(); window.__QA_LINKS__.push(anchor.href); }
    }, true);
  });
  const crystal = page.locator('#crystal-links a');
  for (let i = 0; i < 7; i++) {
    await page.evaluate(() => document.activeElement?.blur());
    await crystal.nth(i).hover();
    await page.waitForFunction(i => window.__AXIS_DEBUG__.activeCrystal === i, i);
    check((await page.evaluate(() => window.__AXIS_DEBUG__.pointerStrength)) === 0, `Crystal ${i} hover did not suppress black hole`);
    await crystal.nth(i).click();
  }
  await page.locator('#skip-universe').focus();
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press('Tab');
    check(await crystal.nth(i).evaluate(a => document.activeElement === a), `Tab did not reach crystal ${i}`);
    const outline = await crystal.nth(i).evaluate(a => getComputedStyle(a).outlineStyle);
    check(outline !== 'none', `Crystal ${i} lacks visible keyboard focus`);
    await page.waitForFunction(() => window.__AXIS_DEBUG__.pointerStrength === 0);
    await page.keyboard.press('Enter');
  }
  await page.screenshot({ path: `${output}/crystal-focus.png` });
  await seek(page, .515);
  check(await page.locator('#crystal-links').evaluate(el => el.inert), 'Crystals remain interactive outside Act 04');
  await seek(page, 1);
  for (const anchor of await page.locator('#footer-scene a').all()) await anchor.click();
  report.activated = await page.evaluate(() => window.__QA_LINKS__);
  check(report.activated.length === 21 && new Set(report.activated).size === 7, 'Not all crystal and footer anchors activate their destinations');
  await seek(page, 0);
  await page.locator('#skip-universe').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.matches('#footer-scene a'));
  check((await page.evaluate(() => window.__AXIS_DEBUG__.progress)) > .97, 'Keyboard skip failed to reach footer');
  await page.close();

  const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  watchErrors(reduced);
  await reduced.goto(`${base}/?debug=1`);
  await reduced.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  await reduced.addStyleTag({ content: '#debug { display:none!important }' });
  await seek(reduced, .175);
  await reduced.mouse.move(790, 410);
  await reduced.waitForTimeout(250);
  check((await reduced.evaluate(() => window.__AXIS_DEBUG__.pointerStrength)) === 0, 'Reduced motion allowed black-hole movement');
  await reduced.mouse.move(-10, -10);
  const hashes = [];
  for (const p of [.8, 1, .8]) {
    await seek(reduced, p);
    await reduced.waitForTimeout(100);
    const buffer = await reduced.screenshot();
    hashes.push(createHash('sha256').update(buffer).digest('hex'));
  }
  report.reverseDeterministic = hashes[0] === hashes[2];
  check(report.reverseDeterministic, 'Reduced-motion reverse did not reconstruct the same rendered frame');
  await reduced.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile:true,hasTouch:true });
  watchErrors(mobile);
  await mobile.goto(`${base}/?debug=1`);
  await mobile.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  await seek(mobile,.515);
  await mobile.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointermove', {bubbles:true,pointerType:'touch',clientX:195,clientY:400})));
  await mobile.waitForTimeout(250);
  check((await mobile.evaluate(() => window.__AXIS_DEBUG__.pointerStrength)) === 0, 'Mobile touch enabled black hole');
  await mobile.close();

  const noGpuTimer = await browser.newPage({viewport:{width:1440,height:900}});
  watchErrors(noGpuTimer);
  await noGpuTimer.addInitScript(() => {
    const getExtension = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function(name) {
      return name === 'EXT_disjoint_timer_query_webgl2' ? null : getExtension.call(this, name);
    };
  });
  await noGpuTimer.goto(`${base}/?debug=1`);
  await noGpuTimer.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  report.noGpuTimer = await noGpuTimer.evaluate(() => ({ supported:window.__AXIS_DEBUG__.gpuSupported,ms:window.__AXIS_DEBUG__.gpuMs,samples:window.__AXIS_DEBUG__.gpuSamples }));
  check(report.noGpuTimer.supported === false && report.noGpuTimer.ms === null && report.noGpuTimer.samples === 0, 'Unavailable GPU time was not reported as unknown');
  await noGpuTimer.close();

  const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
  watchErrors(fallback);
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  await fallback.goto(base);
  await fallback.waitForFunction(() => document.body.classList.contains('is-fallback'));
  check(await fallback.locator('#footer-scene a').count() === 7, 'Actual WebGL2 failure lost links');
  check(await fallback.locator('.fallback-emblem').isVisible(), 'Actual WebGL2 failure lost primary logo');
  await fallback.screenshot({ path: `${output}/webgl-unavailable.png` });
  await fallback.close();
  check(report.warnings.length === 0, 'Unexpected browser warnings or errors');
} catch (error) { report.failures.push(error.stack || String(error)); }
finally {
  await browser.close();
  await writeFile(`${output}/interactions.json`, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 2));
if (report.failures.length) process.exitCode = 1;
