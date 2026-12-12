import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = path.resolve('output/playwright/v2');
await mkdir(output, { recursive: true });

const siteSource = await readFile('src/config/site.ts', 'utf8');
const expectedUrls = [...new Set(siteSource.match(/https:\/\/[^'"\s]+/g) || [])];
if (expectedUrls.length !== 7) {
  throw new Error(`Expected 7 external URLs in site.ts, found ${expectedUrls.length}`);
}

const executablePath = [
  process.env.QA_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((c) => c && existsSync(c));

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const report = {
  browser: await browser.version(),
  url: base,
  capturedAt: new Date().toISOString(),
  runs: [],
  failures: [],
};
const assert = (cond, msg) => { if (!cond) report.failures.push(msg); };

async function waitReady(page, query = '?debug=1') {
  await page.goto(`${base}/${query}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    const loader = document.querySelector('#loader');
    return !loader || loader.hidden || Number(getComputedStyle(loader).opacity) < 0.05;
  }, undefined, { timeout: 25000 });
  await page.addStyleTag({ content: '#debug { display: none !important; }' });
  if (query.includes('debug=1')) {
    await page.waitForFunction(
      () => window.__AXIS_DEBUG__?.ready === true && window.__AXIS_DEBUG__?.fullyLoaded === true,
      undefined,
      { timeout: 25000 },
    );
  }
  await page.waitForTimeout(350);
}

async function seekAndSettle(page, progress) {
  await page.evaluate((p) => {
    window.__AXIS_DEBUG__?.seek(p);
  }, progress);
  await page.waitForTimeout(650);
}

async function sampleFps(page, frames = 60) {
  return page.evaluate((n) => new Promise((resolve) => {
    const dts = [];
    let prev = 0;
    const step = (now) => {
      if (prev) dts.push(now - prev);
      prev = now;
      if (dts.length < n) requestAnimationFrame(step);
      else {
        dts.sort((a, b) => a - b);
        const mean = dts.reduce((a, b) => a + b, 0) / dts.length;
        resolve({
          fps: +(1000 / mean).toFixed(1),
          medianMs: +dts[Math.floor(dts.length / 2)].toFixed(2),
          p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2),
        });
      }
    };
    requestAnimationFrame(step);
  }), frames);
}

const KEYFRAMES = [
  ['01-hero-seraph', 0.03],
  ['01b-seraph-orbit', 0.11],
  ['01c-seraph-morph', 0.218],
  ['02a-david-condense', 0.258],
  ['02b-david-front', 0.34],
  ['02c-david-closeup', 0.42],
  ['03a-hands-spark', 0.515],
  ['03b-eclipse-dissolve', 0.565],
  ['04-gallery', 0.72],
  ['05-footer', 0.995],
];

try {
  // 0. 单独捕捉正常加载仪式截图（非 debug，确保 1.05s 黄金中轴开闸仪轨可见）
  {
    const loaderCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const loaderPage = await loaderCtx.newPage();
    await loaderPage.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await loaderPage.waitForTimeout(420);
    await loaderPage.screenshot({ path: path.join(output, '1440-00-loader.png') });
    await loaderCtx.close();
  }

  for (const [width, height] of [[1440, 900], [1920, 1080], [390, 844]]) {
    const mobile = width < 820;
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: mobile ? 2 : 1,
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    const errors = [];
    const remoteRequests = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin !== new URL(base).origin) {
        remoteRequests.push(route.request().url());
        return route.abort();
      }
      return route.continue();
    });

    console.log(`QA V2.4 ${width}x${height}`);
    await waitReady(page);
    const run = { width, height, errors, remoteRequests, frames: [] };
    report.runs.push(run);

    // 校验 OG / Twitter 社交分享元数据与封面资源
    if (width === 1440) {
      const og = await page.evaluate(async () => {
        const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
        const twCard = document.querySelector('meta[name="twitter:card"]')?.getAttribute('content') || '';
        const res = await fetch(ogImg);
        return { ogImg, twCard, status: res.status, type: res.headers.get('content-type') || '' };
      });
      assert(og.ogImg.endsWith('/og-cover.jpg'), `1440: invalid og:image (${og.ogImg})`);
      assert(og.twCard === 'summary_large_image', `1440: invalid twitter:card (${og.twCard})`);
      assert(og.status === 200 && og.type.includes('image/jpeg'), `1440: og-cover.jpg fetch failed (${og.status}, ${og.type})`);
    }

    // 验证顶栏与侧栏已彻底移除（沉浸无界）
    const chromeCheck = await page.evaluate(() => ({
      topBar: Boolean(document.querySelector('#top-bar')),
      rail: Boolean(document.querySelector('#chapter-rail')),
      audioFab: Boolean(document.querySelector('#audio-toggle')),
      progressDots: document.querySelectorAll('#cinema-progress .cinema-dot').length,
    }));
    assert(!chromeCheck.topBar && !chromeCheck.rail, `${width}: legacy top-bar or chapter-rail still exists`);
    assert(chromeCheck.audioFab && chromeCheck.progressDots === 5, `${width}: minimal audio button or 5 cinema dots missing`);

    for (const [label, p] of KEYFRAMES) {
      await seekAndSettle(page, p);
      if (label === '04-gallery' && mobile) {
        const whisper = await page.evaluate(() => {
          const el = document.querySelector('#gallery-whisper');
          return { visible: el?.dataset.visible, text: el?.textContent || '' };
        });
        assert(
          whisper.visible === 'true' && whisper.text.includes('TAP TO INSPECT'),
          `390/04-gallery: mobile gallery whisper missing (${JSON.stringify(whisper)})`,
        );
      }
      if (label === '05-footer' && !mobile) {
        await page.hover('#footer-scene a[data-link="blog-1"]');
        await page.waitForTimeout(350);
      }
      await page.screenshot({ path: path.join(output, `${width}-${label}.png`) });
      const info = await page.evaluate(() => ({
        docWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        debug: window.__AXIS_DEBUG__ ? {
          progress: window.__AXIS_DEBUG__.progress,
          chapter: window.__AXIS_DEBUG__.chapter,
          count: window.__AXIS_DEBUG__.count,
          memory: window.__AXIS_DEBUG__.memory,
          drawCalls: window.__AXIS_DEBUG__.drawCalls,
        } : null,
      }));
      run.frames.push({ label, ...info });
      assert(info.docWidth <= width + 1, `${width}/${label}: horizontal overflow ${info.docWidth}`);
    }

    // 测试第四幕点击鉴赏浮层打开与关闭
    await seekAndSettle(page, 0.72);
    await page.evaluate(() => window.__AXIS_DEBUG__?.openGallery(2));
    await page.waitForTimeout(650);
    const overlayOpen = await page.evaluate(() => document.querySelector('#gallery-overlay')?.dataset.open);
    assert(overlayOpen === 'true', `${width}: gallery overlay failed to open`);
    await page.screenshot({ path: path.join(output, `${width}-04b-gallery-focus.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    const overlayClosed = await page.evaluate(() => document.querySelector('#gallery-overlay')?.dataset.open);
    assert(overlayClosed === 'false', `${width}: Escape failed to close gallery overlay`);

    // 测试终章 7 个外链完整度
    await seekAndSettle(page, 0.995);
    const links = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#footer-scene a'), (a) => ({
        href: a.href,
        target: a.target,
        rel: a.rel,
      })),
    );
    assert(links.length === 7, `${width}: expected 7 footer links, got ${links.length}`);
    for (const url of expectedUrls) {
      assert(links.some((l) => l.href === url), `${width}: missing link ${url}`);
    }
    for (const l of links) {
      assert(l.target === '_blank' && l.rel.includes('noopener') && l.rel.includes('noreferrer'), `${width}: unsafe link rel on ${l.href}`);
    }

    // 反向滚动回 0，验证内存无泄漏且昼夜主题复位
    const memAtEnd = await page.evaluate(() => window.__AXIS_DEBUG__?.memory);
    await seekAndSettle(page, 0.02);
    const memAtStart = await page.evaluate(() => window.__AXIS_DEBUG__?.memory);
    const nightVar = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--night') || '0'));
    assert(nightVar < 0.05, `${width}: reverse scroll did not restore light theme (--night=${nightVar})`);
    if (memAtEnd && memAtStart) {
      assert(memAtStart.geometries <= memAtEnd.geometries, `${width}: geometry leak on reverse scroll`);
      assert(memAtStart.textures <= memAtEnd.textures, `${width}: texture leak on reverse scroll`);
    }

    // 1440 下采帧率与测试黑洞引力场
    if (width === 1440) {
      await seekAndSettle(page, 0.72);
      await page.mouse.move(720, 220);
      await page.waitForTimeout(500);
      run.performance = await sampleFps(page, 60);
      run.blackHoleStrength = await page.evaluate(() => window.__AXIS_DEBUG__?.pointerStrength ?? 0);
      assert(run.blackHoleStrength > 0.2, `1440: black hole pointer field inactive in cosmos (${run.blackHoleStrength})`);
    }

    assert(errors.length === 0, `${width}: browser console/page errors: ${errors.join(' | ')}`);
    assert(remoteRequests.length === 0, `${width}: unexpected remote runtime requests: ${remoteRequests.join(', ')}`);
    await context.close();
  }

  // Fallback 无 WebGL 降级验证
  const fbCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const fbPage = await fbCtx.newPage();
  await waitReady(fbPage, '?fallback=1');
  await fbPage.screenshot({ path: path.join(output, 'fallback.png') });
  const fbLinks = await fbPage.evaluate(() => document.querySelectorAll('#footer-scene a').length);
  assert(fbLinks === 7, `fallback: expected 7 links, got ${fbLinks}`);
  await fbCtx.close();
} catch (err) {
  report.failures.push(err.stack || String(err));
} finally {
  await browser.close();
  await writeFile(path.join(output, 'report-v2.json'), JSON.stringify(report, null, 2));
}

console.log(JSON.stringify({
  runs: report.runs.map((r) => ({
    size: `${r.width}x${r.height}`,
    perf: r.performance,
    blackHole: r.blackHoleStrength,
    dragOrbit: r.dragOrbit,
    errors: r.errors.length,
  })),
  failures: report.failures,
}, null, 2));

if (report.failures.length) process.exitCode = 1;
