import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = 'output/playwright';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const report = { failures: [], activated: [], warnings: [], loading: false };
const check = (condition, message) => { if (!condition) report.failures.push(message); };
const seek = async (page, p) => {
  await page.evaluate(p => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * p), p);
  await page.waitForFunction(p => Math.abs(window.__AXIS_DEBUG__.progress - p) < .0002, p);
};
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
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

  await seek(page, .825);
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
    await crystal.nth(i).click();
  }
  await page.locator('#skip-universe').focus();
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press('Tab');
    check(await crystal.nth(i).evaluate(a => document.activeElement === a), `Tab did not reach crystal ${i}`);
    const outline = await crystal.nth(i).evaluate(a => getComputedStyle(a).outlineStyle);
    check(outline !== 'none', `Crystal ${i} lacks visible keyboard focus`);
    await page.keyboard.press('Enter');
  }
  await page.screenshot({ path: `${output}/crystal-focus.png` });
  await seek(page, .52);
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
  await reduced.goto(`${base}/?debug=1`);
  await reduced.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  await reduced.addStyleTag({ content: '#debug { display:none!important }' });
  const hashes = [];
  for (const p of [.825, 1, .825]) {
    await seek(reduced, p);
    await reduced.waitForTimeout(100);
    const buffer = await reduced.screenshot();
    hashes.push(createHash('sha256').update(buffer).digest('hex'));
  }
  report.reverseDeterministic = hashes[0] === hashes[2];
  check(report.reverseDeterministic, 'Reduced-motion reverse did not reconstruct the same rendered frame');
  await reduced.close();

  const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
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
