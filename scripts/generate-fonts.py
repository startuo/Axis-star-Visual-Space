"""Reproduce local WOFF2 subsets from recorded Google Fonts sources.

Build tool only: Python, fontTools and Brotli. No visitor-side font service.
"""
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import quote, urlencode
from http.client import IncompleteRead
import hashlib
import json
import re
from fontTools import subset, version
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
REVISION = '9710da1eacb3be272583c3224dcb70f9da6eadbb'
CACHE = ROOT / 'output/font-sources' / REVISION
DEST = ROOT / 'public/fonts'
# Cover configured Latin UI copy and both CJK greetings; retain punctuation.
COPY = (ROOT / 'src/config/site.ts').read_text(encoding='utf-8')
TEXT = ''.join(chr(n) for n in range(32, 127)) + '©·↗’—。，' + ''.join(re.findall(r'[\u3000-\u9fff]', COPY))
FACES = [
    ('lxgwwenkaitc', 'LXGWWenKaiTC-Regular.ttf', 'wenkai-site.woff2', 400, 'OFL-LXGW-WenKai-TC.txt'),
    ('amiri', 'Amiri-Regular.ttf', 'amiri-greeting-400.woff2', 400, 'OFL-Amiri.txt'),
    ('amiri', 'Amiri-Bold.ttf', 'amiri-greeting-700.woff2', 700, 'OFL-Amiri.txt'),
    ('inter', 'Inter[opsz,wght].ttf', 'inter-latin.woff2', 400, 'OFL-Inter.txt'),
]

def fetch(family, filename):
    target = CACHE / family / filename
    url = f'https://raw.githubusercontent.com/google/fonts/{REVISION}/ofl/{family}/{quote(filename)}'
    if filename.endswith('.ttf') and family != 'inter':
        # Google's official text endpoint avoids downloading the 13 MB CJK master.
        # Save the exact versioned gstatic URL for reproducibility and provenance.
        characters = TEXT if family == 'lxgwwenkaitc' else ''.join(chr(n) for n in range(32, 127)) + '©·↗’—'
        coverage_id = hashlib.sha256(characters.encode('utf-8')).hexdigest()[:12]
        target = target.with_name(filename + '.' + coverage_id + '.google-subset.woff2')
        receipt = target.with_suffix('.json')
        if receipt.exists():
            url = json.loads(receipt.read_text(encoding='utf-8'))['source']
        else:
            weights = {'lxgwwenkaitc': 'LXGW WenKai TC:wght@400',
                       'amiri': 'Amiri:wght@700' if 'Bold' in filename else 'Amiri:wght@400'}
            characters = TEXT if family == 'lxgwwenkaitc' else ''.join(chr(n) for n in range(32, 127)) + '©·↗’—'
            css_url = 'https://fonts.googleapis.com/css2?' + urlencode(dict(family=weights[family], text=characters))
            with urlopen(Request(css_url, headers={'User-Agent': 'Mozilla/5.0 Chrome/132.0.0.0 Safari/537.36'}), timeout=60) as response:
                css = response.read().decode('utf-8')
            url = re.search(r'url\((https://fonts.gstatic.com/[^)]+)\)', css).group(1)
            target.parent.mkdir(parents=True, exist_ok=True)
            receipt.write_text(json.dumps(dict(source=url, cssRequest=css_url), indent=2), encoding='utf-8')
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(3):
            try:
                with urlopen(Request(url, headers={'User-Agent': 'AXIS-STAR-font-build'}), timeout=60) as response:
                    payload = response.read()
                target.write_bytes(payload)
                break
            except IncompleteRead:
                if attempt == 2:
                    raise
    return target, url

records = []
for family, original, filename, weight, license_name in FACES:
    source, url = fetch(family, original)
    license_path, license_url = fetch(family, 'OFL.txt')
    # Keep already supplied licenses, and verify rather than silently replace them.
    retained = DEST / license_name
    if retained.exists():
        assert retained.read_text(encoding='utf-8').strip() == license_path.read_text(encoding='utf-8').strip(), license_name
    else:
        retained.write_bytes(license_path.read_bytes())
    font = TTFont(source, recalcTimestamp=False)
    if family != 'inter':
        assert font['OS/2'].usWeightClass == weight, (filename, font['OS/2'].usWeightClass)
    else:
        axis = next(a for a in font['fvar'].axes if a.axisTag == 'wght')
        assert axis.minValue == 100 and axis.maxValue == 900
    characters = TEXT if family == 'lxgwwenkaitc' else ''.join(chr(n) for n in range(32, 127)) + '©·↗’—'
    required = set(map(ord, characters))
    # Arrow may fall back to the existing UI stack, but every greeting glyph must exist.
    greeting = '你好，我是' if family == 'lxgwwenkaitc' else 'Hello, I am STAR'
    assert set(map(ord, greeting)).issubset(font.getBestCmap()), filename
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.name_legacy = True
    options.notdef_glyph = True
    options.notdef_outline = True
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=required)
    subsetter.subset(font)
    font.flavor = 'woff2'
    destination = DEST / filename
    font.save(destination)
    with TTFont(destination) as verified:
        if family != 'inter':
            assert verified['OS/2'].usWeightClass == weight
        assert set(map(ord, greeting)).issubset(verified.getBestCmap())
        axes = {a.axisTag: [a.minValue, a.maxValue] for a in verified['fvar'].axes} if 'fvar' in verified else {}
    records.append(dict(file=filename, bytes=destination.stat().st_size, weight=font['OS/2'].usWeightClass,
                        axes=axes, sha256=hashlib.sha256(destination.read_bytes()).hexdigest(),
                        source=url, metadata=f'https://github.com/google/fonts/blob/{REVISION}/ofl/{family}/METADATA.pb',
                        sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                        license=license_name, licenseSource=license_url))
    print(filename, destination.stat().st_size, 'bytes; real weight', axes.get('wght', weight), flush=True)
manifest = dict(googleFontsRevision=REVISION, tool=f'fontTools {version}',
                coverage='Basic Latin + configured CJK + UI punctuation; name attribution preserved', fonts=records)
(DEST / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
