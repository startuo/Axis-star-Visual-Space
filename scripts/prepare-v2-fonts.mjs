import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const outDir = resolve(root, 'public/fonts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

const EXTRA_CJK = '关闭开启音效跳过至链接返回星海上下一张点击探索拖动滚动校准中加载浏览作品关闭鉴赏按退出';
const LATIN_SUBSET = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '©·↗—–’‘“…•°×÷±∞';

async function collectCjkChars() {
  const sources = [
    await readFile(resolve(root, 'src/config/site.ts'), 'utf8'),
    await readFile(resolve(root, 'src/config/gallery.ts'), 'utf8'),
    EXTRA_CJK,
  ].join('');
  const matches = sources.match(/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/g) || [];
  return Array.from(new Set(matches)).join('');
}

async function downloadGoogleFont(familySpec, text, filename) {
  const target = resolve(outDir, filename);
  const params = new URLSearchParams({ family: familySpec, display: 'swap' });
  if (text) params.set('text', text);
  const cssUrl = `https://fonts.googleapis.com/css2?${params.toString()}`;
  const cssRes = await fetch(cssUrl, { headers: { 'User-Agent': UA } });
  if (!cssRes.ok) throw new Error(`Failed CSS fetch for ${filename}: ${cssRes.status}`);
  const css = await cssRes.text();
  // 如果没有 text 参数，Google Fonts 可能分多段 unicode-range；优先取最后一个（latin 段）
  const urls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]);
  if (!urls.length) throw new Error(`No woff2 URL found for ${filename}\n${css}`);
  const fontUrl = urls[urls.length - 1];
  const fontRes = await fetch(fontUrl, { headers: { 'User-Agent': UA } });
  if (!fontRes.ok) throw new Error(`Failed font fetch for ${filename}: ${fontRes.status}`);
  const buf = Buffer.from(await fontRes.arrayBuffer());
  await writeFile(target, buf);
  console.log(`Font ready: ${filename} (${(buf.byteLength / 1024).toFixed(1)} KB)`);
  return { filename, bytes: buf.byteLength, source: fontUrl, familySpec };
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const cjkChars = await collectCjkChars();
  const specs = [
    ['Cormorant Garamond:wght@400', LATIN_SUBSET, 'cormorant-400.woff2'],
    ['Cormorant Garamond:wght@500', LATIN_SUBSET, 'cormorant-500.woff2'],
    ['Cormorant Garamond:ital,wght@1,400', LATIN_SUBSET, 'cormorant-italic-400.woff2'],
    ['JetBrains Mono:wght@400', LATIN_SUBSET, 'jetbrains-mono-400.woff2'],
    ['Noto Serif SC:wght@400', cjkChars, 'noto-serif-sc-site.woff2'],
  ];
  const manifest = [];
  for (const [family, text, filename] of specs) {
    manifest.push(await downloadGoogleFont(family, text, filename));
  }
  if (!existsSync(resolve(outDir, 'inter-latin.woff2'))) {
    manifest.push(await downloadGoogleFont('Inter:wght@400;500', LATIN_SUBSET, 'inter-latin.woff2'));
  }
  await writeFile(resolve(outDir, 'v2-manifest.json'), JSON.stringify({ generatedAt: new Date().toISOString(), fonts: manifest }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
