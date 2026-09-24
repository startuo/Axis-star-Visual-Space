import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = 'output/playwright/canvas-greeting';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const report = { failures: [], errors: [], runs: [] };
const check = (value, message) => { if (!value) report.failures.push(message); };
const state = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__AXIS_DEBUG__)));
const seek = async (page, p) => {
  await page.evaluate(p => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), p);
  await page.waitForFunction(p => Math.abs(window.__AXIS_DEBUG__.progress - p) < .0002, p);
};
const watch = page => {
  page.on('pageerror', e => report.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
};
try {
  for (const width of [1440, 390, 320]) {
    const mobile = width < 800;
    const page = await browser.newPage({ viewport: { width, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile });
    watch(page);
    await page.goto(`${base}/?debug=1`);
    await page.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
    await page.addStyleTag({ content: '#debug{display:none!important}' });
    await seek(page, .35);
    await page.waitForTimeout(1500);
    const initial = await state(page);
    check(initial.greetingRenderer === 'canvas2d' && initial.starCount === Math.max(...initial.greetingCounts), `${width}: shared count must equal larger mask`);
    check(initial.greetingCounts.every(n => n > 100), `${width}: both font masks need real glyph samples`);
    check(initial.greetingLanguage === 0, `${width}: default must be language A`);
    const raster = await page.locator('#particle-greeting').evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      return { ink: pixels.filter((v, i) => i % 4 === 3 && v > 0).length, width: canvas.width, height: canvas.height };
    });
    check(raster.ink > 100, `${width}: Canvas frame was blank`);
    await page.screenshot({ path: `${output}/${width}-chinese.png` });
    if (!mobile) {
      await page.locator('#particle-greeting').hover({ position: { x: 50, y: 40 } });
      await page.waitForFunction(() => window.__AXIS_DEBUG__.greetingLanguage > .999);
      await page.screenshot({ path: `${output}/1440-english.png` });
      await page.mouse.move(720, 450);
      await page.screenshot({ path: `${output}/1440-repulsion.png` });
      await page.mouse.move(2, 2);
      await page.waitForFunction(() => window.__AXIS_DEBUG__.greetingLanguage < .001);
      const entries = (await state(page)).greetingEntries;
      await seek(page, .52);
      const stopped = await state(page);
      await page.waitForTimeout(220);
      check(!stopped.greetingRunning && (await state(page)).greetingFrames === stopped.greetingFrames, 'Off-act Canvas rAF must stop');
      await seek(page, .35);
      check((await state(page)).greetingEntries > entries, 'Scroll reentry must reset entry clock');
      // Actual IntersectionObserver exit on the fixed scene, independently of act visibility.
      await page.locator('#particle-greeting').evaluate(c => { c.style.top = '300vh'; });
      await page.waitForFunction(() => !window.__AXIS_DEBUG__.greetingRunning);
      const outside = await state(page);
      await page.waitForTimeout(150);
      check((await state(page)).greetingFrames === outside.greetingFrames, 'Offscreen Canvas must stop');
      await page.locator('#particle-greeting').evaluate(c => { c.style.top = ''; });
      await page.waitForFunction(() => window.__AXIS_DEBUG__.greetingRunning);
      check((await state(page)).greetingEntries > outside.greetingEntries, 'Viewport reentry must replay gathering');
      // Exercise the hidden-document event path deterministically in headless mode.
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
      const hidden = await state(page);
      await page.waitForTimeout(150);
      check(!hidden.greetingRunning && (await state(page)).greetingFrames === hidden.greetingFrames, 'Hidden document must stop Canvas rAF');
      await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
      await page.waitForFunction(() => window.__AXIS_DEBUG__.greetingRunning);
    } else {
      await page.locator('#particle-greeting').dispatchEvent('pointermove', { pointerType: 'touch', clientX: 150, clientY: 400 });
      check((await state(page)).greetingLanguage === 0, `${width}: touch must not simulate hover`);
    }
    report.runs.push({ width, count: initial.starCount, targets: initial.greetingCounts, raster });
    await page.close();
  }

  const reduced = await browser.newPage({ viewport: { width: 900, height: 700 }, reducedMotion: 'reduce' });
  watch(reduced);
  await reduced.goto(`${base}/?debug=1`);
  await reduced.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  await seek(reduced, .35);
  const staticState = await state(reduced);
  check(!staticState.greetingRunning && staticState.greetingLanguage === 0, 'Reduced motion must be static language A');
  const hash = async () => createHash('sha256').update(await reduced.locator('#particle-greeting').screenshot()).digest('hex');
  const before = await hash(); await reduced.waitForTimeout(250);
  check(before === await hash(), 'Reduced-motion frame must stay identical');
  await reduced.setViewportSize({ width: 650, height: 800 });
  await reduced.waitForFunction(n => window.__AXIS_DEBUG__.greetingPaints > n, staticState.greetingPaints);
  check(!(await state(reduced)).greetingRunning, 'Resize must repaint reduced motion without a new loop');
  check(await reduced.locator('h1.sr-only').textContent() === '你好，我是 STAR / Hello, I am STAR', 'Real h1 fallback must contain both phrases');
  await reduced.screenshot({ path: `${output}/reduced-resize.png` });
  await reduced.close();

  const slow = await browser.newPage();
  watch(slow);
  await slow.route('**/*greeting.woff2', async route => { await new Promise(resolve => setTimeout(resolve, 6000)); await route.continue().catch(() => {}); });
  await slow.goto(`${base}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await slow.waitForFunction(() => window.__AXIS_DEBUG__?.starCount > 0, undefined, { timeout: 3000 });
  report.slowFonts = await state(slow);
  check(report.slowFonts.starCount > 0, 'Font timeout must sample the fallback stack');
  await slow.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  await seek(slow, .35);
  await slow.waitForTimeout(3000);
  check((await state(slow)).greetingRunning, 'Late font load must keep the active lifecycle alive');
  await slow.close();
} catch (error) { report.failures.push(error.stack || String(error)); }
finally { await browser.close(); await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2)); }
console.log(JSON.stringify(report, null, 2));
if (report.failures.length || report.errors.length) process.exitCode = 1;
