# AXIS-STAR typography · 2026-10-03

The configured font roles follow the approved Open Design brief. All four WOFF2 files are self-hosted; visitors make no external font requests.

| Role | Family / weight | Local file |
| --- | --- | --- |
| Caption headings | LXGW WenKai TC, CSS 500 | `wenkai-site.woff2` |
| Chinese particle greeting | LXGW WenKai TC, 400 | `wenkai-site.woff2` |
| English greeting prefix | Amiri, 400 | `amiri-greeting-400.woff2` |
| STAR emphasis | Amiri, 700 | `amiri-greeting-700.woff2` |
| Body / labels / UI | PingFang SC → MiSans → Inter | `inter-latin.woff2` |
| Code / debug information | ui-monospace → SFMono-Regular → Consolas | System font |

The supplied WenKai file is a real **400** face. CSS requests 500 for headings and matches this face; `font-synthesis: none` prevents synthetic bold. It is not presented as a native 500 font. Amiri contains separate real 400 and 700 faces. Inter retains its variable `wght` 100–900 and `opsz` 14–32 axes. PingFang SC and MiSans are used only when installed; their files are not distributed here.

## Sources, licenses and regeneration

`manifest.json` records the actual source URLs, source/output SHA-256 hashes, sizes, weights, axes and OFL license files. WenKai and Amiri come from Google's official text-subset endpoint, with the versioned gstatic URL retained. Inter comes from the original variable TTF in Google Fonts commit `9710da1eacb3be272583c3224dcb70f9da6eadbb`. Metadata and licenses are pinned to that commit; the text-endpoint binaries are identified by their recorded URLs and hashes.

Run from the project root, using Python with fontTools and Brotli:

```powershell
python scripts/generate-fonts.py
```

The generator caches sources and endpoint receipts under `output/font-sources/`, retains name-table attribution and OFL files, verifies greeting coverage and weights, then writes the WOFF2 files and manifest. A fresh cache resolves the text endpoint again and records the resulting source. Preserve the manifest/receipts when reproducing a specific binary. CJK coverage follows `src/config/site.ts`; regenerate after adding Chinese copy. Arrow glyphs may use the system fallback.

The renderer waits up to 1.5 seconds for the greeting fonts. If they arrive later, both glyph targets are resampled once into the existing WebGL buffers. `npm run test:fonts-pointer` verifies real font loading, delayed arrival, stable geometry/texture counts and the actual GPU pointer field.

## Preserved V1.2 font assets

The earlier V1.2 release used Space Grotesk as a temporary choice before the current font roles were approved.

The unmodified variable WOFF2 is self-hosted here. The website makes no external font requests.

These assets are retained for historical provenance and are no longer loaded by the current configuration. Their previous roles were display/greeting 600, caption body 400, and navigation/metadata 500, with Noto Sans CJK SC Medium for Chinese glyphs.

### Space Grotesk source and license

- Author repository: https://github.com/floriankarsten/space-grotesk
- Pinned source commit: `03507d024a01282884232081fc6011c09ff4e849`
- Original font: `fonts/woff2/SpaceGrotesk[wght].woff2`
- Font SHA-256: `8e085aa438094f11487a836652edd5c054fa6a96f63fc7c282105ee3a4b08c07`
- License: SIL Open Font License 1.1; full copyright and license retained in `OFL-Space-Grotesk.txt`.
- Copyright 2020 The Space Grotesk Project Authors.

The binary has only been renamed for a stable URL. It has not been subsetted or modified.

### Legacy Chinese greeting subset

- Source: [Noto CJK](https://github.com/notofonts/noto-cjk), commit `f8d157532fbfaeda587e826d4cd5b21a49186f7c`.
- Original: `Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Medium.otf`.
- Copyright retained in the font name table: © 2014–2021 Adobe (http://www.adobe.com/).
- License: SIL Open Font License 1.1, retained in `OFL-Noto-Sans-CJK.txt`.
- Local CSS family alias: `Axis Greeting CJK`; original name-table attribution is preserved.
- `greeting-cjk.woff2`: 4,848 bytes, SHA-256 `88d029908451cd153273ef047cf6e3b7f3667a850df2b11759c071d44633663b`.

Generated with FontTools 4.61.0 and Brotli from the pinned original:

```powershell
python -m fontTools.subset NotoSansCJKsc-Medium.otf --text='你好，我是 STAR' --flavor=woff2 --output-file=greeting-cjk.woff2 --layout-features='*' --name-IDs='*'
```

This file is deliberately limited to the configured greeting. When adding Chinese copy, regenerate the subset with every required character, retain attribution/license, and verify the actual rendered glyphs. No remote font is fetched by visitors.

## Updating the configured fonts

Add the approved font files and their license here, update `@font-face` in `src/styles/global.css`, then update `site.fonts` in `src/config/site.ts`, `scripts/generate-fonts.py` and the preloads in `index.html`. Verify both particle greetings and font loading after rebuilding.

Copy is centralized in `site.captions`. `site.profile.introduction` is an explicit editable placeholder, not a published biography; visible captions use only STAR and the supplied blog, project, and social identities.
