# Temporary V1.2 typography

Space Grotesk is an open-source **temporary choice**, not the official AXIS-STAR brand typeface. The user has not supplied final brand fonts.

The unmodified variable WOFF2 is self-hosted here. The website makes no external font requests.

- Display / particle greeting: Space Grotesk, weight 600, with Noto Sans CJK SC Medium for Chinese glyphs.
- Caption body: Space Grotesk, weight 400.
- Crystal labels and navigation: Space Grotesk, weight 500.
- Metadata and caption headings: Space Grotesk, weight 500 with restrained tracking.

## Source and license

- Author repository: https://github.com/floriankarsten/space-grotesk
- Pinned source commit: `03507d024a01282884232081fc6011c09ff4e849`
- Original font: `fonts/woff2/SpaceGrotesk[wght].woff2`
- Font SHA-256: `8e085aa438094f11487a836652edd5c054fa6a96f63fc7c282105ee3a4b08c07`
- License: SIL Open Font License 1.1; full copyright and license retained in `OFL-Space-Grotesk.txt`.
- Copyright 2020 The Space Grotesk Project Authors.

The binary has only been renamed for a stable URL. It has not been subsetted or modified.

## Chinese greeting subset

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

## Replacing with supplied brand fonts

Add the approved font files and their license here, update `@font-face` in `src/styles/global.css`, then update `site.fonts` in `src/config/site.ts` and the preloads in `index.html`. Mark `temporary: false` only after the user confirms the formal font. Main loads the configured display and CJK families before sampling both greetings.

Copy is centralized in `site.captions`. `site.profile.introduction` is an explicit editable placeholder, not a published biography; visible captions use only STAR and the supplied blog, project, and social identities.
