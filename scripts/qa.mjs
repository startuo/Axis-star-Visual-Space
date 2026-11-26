import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = path.resolve('output/playwright');
await mkdir(output, { recursive: true });
const source = await readFile('src/config/site.ts', 'utf8');
const expectedUrls = [...new Set(source.match(/https:\/\/[^'"\s]+/g) || [])];
const expectedLabels = [...source.matchAll(/\{\s*id:\s*'[^']+',\s*label:\s*'([^']+)'/g)].map(match => match[1]);
if (expectedUrls.length !== 7) throw new Error('site.ts must configure exactly seven real external URLs');
const executablePath = [process.env.QA_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((candidate) => candidate && existsSync(candidate));
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl'] });
const report = { browser: await browser.version(), url: base, capturedAt: new Date().toISOString(), runs: [], failures: [] };
const sizes = [[375, 667], [390, 844], [768, 1024], [1440, 900], [1920, 1080], [320, 640], [2560, 1440]];
const selected = process.env.QA_WIDTHS?.split(',').map(Number);
const assert = (condition, message) => { if (!condition) report.failures.push(message); };

async function ready(page, query = '?debug=1') {
  await page.goto(`${base}/${query}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    const loader = document.querySelector('#loader');
    return !loader || getComputedStyle(loader).display === 'none' || getComputedStyle(loader).visibility === 'hidden' || Number(getComputedStyle(loader).opacity) < 0.02;
  }, undefined, { timeout: 20000 });
  await page.addStyleTag({ content: '#debug { display: none !important; }' });
  if (query.includes('debug=1')) await page.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  // Inter is a fallback behind installed system fonts; request it explicitly.
  await page.evaluate(() => document.fonts.load('400 16px Inter', 'Personal Universe'));
}

async function scroll(page, progress) {
  await page.evaluate((p) => window.scrollTo({ top: p * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' }), progress);
  await page.waitForTimeout(1100);
}

async function snapshot(page) {
  return page.evaluate(() => {
    const anchors = (selector) => Array.from(document.querySelectorAll(selector), (a) => {
      const rect = a.getBoundingClientRect();
      const style = getComputedStyle(a);
      const label = a.querySelector('span');
      const labelRect = label?.getBoundingClientRect();
      const labelStyle = label ? getComputedStyle(label) : style;
      return { href: a.href, label: label?.textContent.trim() ?? a.textContent.trim(), rel: a.rel, target: a.target,
        tabIndex: a.tabIndex, width: rect.width, height: rect.height,
        x: rect.x, y: rect.y, opacity: style.opacity, pointerEvents: style.pointerEvents,
        labelBounds: labelRect ? {x:labelRect.x,y:labelRect.y,width:labelRect.width,height:labelRect.height} : null,
        labelFontSize: parseFloat(labelStyle.fontSize), labelOpacity: parseFloat(labelStyle.opacity) };
    });
    const debug = window.__AXIS_DEBUG__;
    const caption = document.querySelector('#act-caption');
    const captionRect = caption?.getBoundingClientRect();
    return { progress: scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight),
      viewport: [innerWidth, innerHeight], docWidth: document.documentElement.scrollWidth,
      docHeight: document.documentElement.scrollHeight,
      stagePosition: getComputedStyle(document.querySelector('#stage')).position,
      canvasHidden: document.querySelector('canvas')?.getAttribute('aria-hidden'),
      crystal: anchors('#crystal-links a'), footer: anchors('#footer-scene a'),
      wordmark: Array.from(document.querySelectorAll('#footer-scene img'), (img) => ({ src: img.src, loaded: img.complete && img.naturalWidth > 0 })),
      caption: caption ? { act:caption.dataset.act,text:caption.textContent,opacity:parseFloat(getComputedStyle(caption).opacity),bounds:{x:captionRect.x,y:captionRect.y,width:captionRect.width,height:captionRect.height} } : null,
      fonts: Array.from(document.fonts, font => ({ family:font.family,status:font.status })),
      debug: debug ? JSON.parse(JSON.stringify(typeof debug === 'function' ? debug() : debug)) : null,
    };
  });
}

async function frameSample(page, count = 90) {
  return page.evaluate((samples) => new Promise((resolve) => {
    const values = [];
    let previous = 0;
    const tick = (now) => {
      if (previous) values.push(now - previous);
      previous = now;
      if (values.length < samples) requestAnimationFrame(tick);
      else {
        values.sort((a, b) => a - b);
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
        resolve({ fps: +(1000 / mean).toFixed(1), medianMs: +values[Math.floor(values.length / 2)].toFixed(2), p95Ms: +values[Math.floor(values.length * 0.95)].toFixed(2) });
      }
    };
    requestAnimationFrame(tick);
  }), count);
}

function validateLinks(links, name) {
  assert(links.length === 7, `${name}: expected seven anchors, got ${links.length}`);
  for (const url of expectedUrls) assert(links.some((link) => link.href === url), `${name}: missing ${url}`);
  for (const label of expectedLabels) assert(links.some(link => link.label === label), `${name}: missing label ${label}`);
  for (const link of links) {
    assert(link.target === '_blank', `${name}: target missing for ${link.label}`);
    assert(link.rel.includes('noopener') && link.rel.includes('noreferrer'), `${name}: safe external rel missing for ${link.label}`);
  }
}

try {
  for (const [width, height] of sizes.filter(([width]) => !selected || selected.includes(width))) {
    const mobile = width < 800;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    const errors = [];
    const remoteRequests = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin !== new URL(base).origin) {
        remoteRequests.push(route.request().url()); return route.abort();
      }
      return route.continue();
    });
    const run = { width, height, mobile, errors, remoteRequests, acts: [] };
    report.runs.push(run);
    console.log(`QA ${width} × ${height}`);
    await ready(page);
    for (const [name, progress] of [['arrival', 0], ['earth', 0.175], ['star', 0.35], ['galaxy', 0.515], ['axis', 0.8], ['footer', 1]]) {
      await scroll(page, progress);
      const state = await snapshot(page);
      run.acts.push({ name, ...state });
      assert(state.stagePosition === 'fixed', `${width}/${name}: stage must remain fixed`);
      assert(state.canvasHidden === 'true', `${width}/${name}: canvas must be aria-hidden`);
      assert(state.docWidth <= width + 1, `${width}/${name}: horizontal overflow (${state.docWidth})`);
      assert(Math.abs(state.progress - progress) < 0.005, `${width}/${name}: native scroll progress drift`);
      assert(state.debug?.ready === true, `${width}/${name}: scene did not finish loading`);
      assert(Math.abs((state.debug?.progress ?? -1) - progress) < 0.003, `${width}/${name}: rendered progress did not settle`);
      {
        const expectedAct = name === 'arrival' ? 1 : ['earth', 'star', 'galaxy', 'axis', 'footer'].indexOf(name) + 1;
        assert(Number(state.caption?.act) === expectedAct && state.caption?.opacity > .05, `${width}/${name}: narrative caption is missing or hidden`);
        const bounds = state.caption?.bounds;
        assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1, `${width}/${name}: caption outside viewport`);
      }
      if (name === 'star') {
        assert(state.debug?.starIsPoints === true && state.debug?.starCount > 0, `${width}: STAR is not real THREE.Points`);
        assert(state.debug?.starCount <= (mobile ? 4200 : 14000), `${width}: STAR exceeds particle budget`);
        for (const family of ['LXGW WenKai TC', 'Amiri', 'Inter']) assert(state.fonts.some(font => font.family.includes(family) && font.status === 'loaded'), `${width}: self-hosted ${family} failed to load`);
      }
      if (mobile) assert(state.debug?.pointerStrength === 0, `${width}/${name}: mobile black hole must be disabled`);
      await page.screenshot({ path: path.join(output, `${width}-${name}.png`) });
      if (name === 'axis') {
        validateLinks(state.crystal, `${width}/crystals`);
        for (const link of state.crystal) {
          assert(link.width >= 43 && link.height >= 43, `${width}: crystal ${link.label} target below 44px`);
          assert(link.x >= -1 && link.x + link.width <= width + 1 && link.y >= -1 && link.y + link.height <= height + 1, `${width}: crystal ${link.label} outside viewport`);
          const bounds = link.labelBounds;
          assert(bounds && bounds.x >= -1 && bounds.x + bounds.width <= width + 1 && bounds.y >= -1 && bounds.y + bounds.height <= height + 1, `${width}: ${link.label} text outside viewport`);
          if (mobile) assert(bounds && bounds.y + bounds.height <= height - 24, `${width}: ${link.label} lacks 24px bottom safe space`);
          assert(link.labelFontSize >= (mobile ? 11 : 12) && link.labelOpacity >= .9, `${width}: ${link.label} default label is too small or faint`);
        }
        for (let i = 0; i < state.crystal.length; i++) {
          const a = state.crystal[i].labelBounds;
          for (let j = i + 1; j < state.crystal.length; j++) {
            const b = state.crystal[j].labelBounds;
            assert(!a || !b || a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
              `${width}: crystal labels ${state.crystal[i].label} and ${state.crystal[j].label} overlap`);
          }
        }
        run.performance = await frameSample(page);
        const idle = await snapshot(page);
        assert(Math.abs(idle.debug.progress - state.debug.progress) < 0.003, `${width}: stopped scroll changed transform progress`);
        assert(idle.debug.time > state.debug.time, `${width}: idle animation did not advance`);
      }
      if (name === 'footer') {
        validateLinks(state.footer, `${width}/footer`);
        assert(state.wordmark.some((image) => image.src.includes('axis-wordmark.png') && image.loaded), `${width}: supplied footer wordmark absent`);
      }
    }
    // Native reverse seeking exercises the same state rather than one-way events.
    run.reverse = [];
    for (const progress of [0.8, 0.515, 0.35, 0.175, 0]) {
      await scroll(page, progress);
      run.reverse.push(await snapshot(page));
      const reverse = run.reverse.at(-1);
      assert(Math.abs((reverse.debug?.progress ?? -1) - progress) < 0.003, `${width}: reverse scroll did not settle at ${progress}`);
    }
    const firstMemory = run.acts.find(({ name }) => name === 'footer')?.debug?.memory;
    const lastMemory = run.reverse.at(-1)?.debug?.memory;
    if (firstMemory && lastMemory) {
      assert(lastMemory.geometries <= firstMemory.geometries, `${width}: geometry count grew on reverse traversal`);
      assert(lastMemory.textures <= firstMemory.textures, `${width}: texture count grew on reverse traversal`);
    }
    await page.screenshot({ path: path.join(output, `${width}-reverse.png`) });
    await scroll(page, 0.8);
    const beforeResize = await snapshot(page);
    await page.setViewportSize({ width: height, height: width });
    await page.waitForTimeout(1200);
    run.orientation = await snapshot(page);
    assert(Math.abs(run.orientation.progress - beforeResize.progress) < 0.015, `${width}: rotation changed narrative progress`);
    assert(run.orientation.docWidth <= height + 1, `${width}: overflow after rotation`);
    if (mobile) {
      const hitLabels = await page.locator('#crystal-links a').evaluateAll(anchors => anchors.map(anchor => {
        const rect = anchor.querySelector('span').getBoundingClientRect();
        return { label: anchor.textContent, hit: document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('a') === anchor,
          bottom: rect.bottom };
      }));
      for (const link of hitLabels) {
        assert(link.hit, `${width}: rotated ${link.label} label hit another link`);
        assert(link.bottom <= width - 24, `${width}: rotated ${link.label} lacks bottom safe space`);
      }
    }
    await page.screenshot({ path: path.join(output, `${width}-rotated.png`) });
    if (mobile) {
      await scroll(page, 1);
      const footerBounds = await page.locator('.footer-signature').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom };
      });
      assert(footerBounds.top >= 0 && footerBounds.bottom <= width, `${width}: rotated footer signature is clipped`);
      await page.screenshot({ path: path.join(output, `${width}-rotated-footer.png`) });
    }
    assert(errors.length === 0, `${width}: browser errors: ${errors.join(' | ')}`);
    assert(remoteRequests.length === 0, `${width}: unexpected runtime network dependencies: ${remoteRequests.join(', ')}`);
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await ready(page);
  await scroll(page, 0.8);
  const reduced = await snapshot(page);
  report.reducedMotion = reduced;
  assert(reduced.debug?.reducedMotion === true, 'Reduced-motion preference was not applied');
  assert(reduced.debug?.pointerStrength === 0, 'Reduced-motion black hole must be disabled');
  validateLinks(reduced.crystal, 'reduced motion crystals');
  await page.screenshot({ path: path.join(output, 'reduced-motion.png') });
  await scroll(page, 1);
  validateLinks((await snapshot(page)).footer, 'reduced motion footer');
  await context.close();

  const fallbackContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fallbackPage = await fallbackContext.newPage();
  await ready(fallbackPage, '?fallback=1');
  const fallback = await snapshot(fallbackPage);
  report.fallback = fallback;
  validateLinks(fallback.footer, 'WebGL fallback');
  assert(fallback.wordmark.some((image) => image.src.includes('axis-wordmark.png') && image.loaded), 'Fallback wordmark absent');
  await fallbackPage.screenshot({ path: path.join(output, 'fallback.png') });

  // Tab must reach all links; Enter is intercepted locally to avoid external side effects.
  await fallbackPage.mouse.click(5, 5);
  const focusedUrls = new Set();
  for (let i = 0; i < 14; i++) {
    await fallbackPage.keyboard.press('Tab');
    const focus = await fallbackPage.evaluate(() => {
      const active = document.activeElement;
      if (!(active instanceof HTMLAnchorElement)) return null;
      const style = getComputedStyle(active);
      return { href: active.href, outline: style.outlineStyle, width: style.outlineWidth };
    });
    if (focus && expectedUrls.includes(focus.href)) {
      focusedUrls.add(focus.href);
      assert(focus.outline !== 'none' && parseFloat(focus.width) > 0, `Keyboard focus lacks visible outline: ${focus.href}`);
    }
  }
  assert(focusedUrls.size === 7, `Keyboard reached ${focusedUrls.size}/7 fallback links`);
  await fallbackPage.locator('#footer-scene a').first().focus();
  await fallbackPage.evaluate(() => {
    document.querySelector('#footer-scene a').addEventListener('click', (event) => {
      event.preventDefault();
      window.__QA_ACTIVATED__ = event.currentTarget.href;
    }, { once: true });
  });
  await fallbackPage.keyboard.press('Enter');
  report.keyboardActivated = await fallbackPage.evaluate(() => window.__QA_ACTIVATED__);
  assert(expectedUrls.includes(report.keyboardActivated), 'Enter did not activate configured hyperlink');
  await fallbackContext.close();
} catch (error) {
  report.failures.push(error.stack || String(error));
} finally {
  await browser.close();
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
}

console.log(JSON.stringify({ runs: report.runs.map(({ width, performance }) => ({ width, performance })), failures: report.failures }, null, 2));
if (report.failures.length) process.exitCode = 1;
