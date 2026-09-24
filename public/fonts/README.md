# V1.3 typography

Space Grotesk is an open-source **temporary choice**, not the official AXIS-STAR brand typeface. The user has not supplied final brand fonts.

The unmodified variable WOFF2 is self-hosted here. The website makes no external font requests.

- Canvas particle greeting: `'Amiri', 'LXGW WenKai TC', 'KaiTi', Georgia, serif`, requested weight 500. The two self-hosted sources are Regular faces mapped to CSS weights 400–500; they are not variable-weight fonts.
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

## Canvas greeting subsets

- Source: [Google Fonts](https://github.com/google/fonts/tree/b5efa9c32e8f9b63005f5cdb1ad5527a77d2cd04/ofl), pinned commit `b5efa9c32e8f9b63005f5cdb1ad5527a77d2cd04`.
- Originals: `ofl/amiri/Amiri-Regular.ttf`, `ofl/lxgwwenkaitc/LXGWWenKaiTC-Regular.ttf`.
- Upstream authors: [Amiri](https://github.com/aliftype/amiri), [LXGW WenKai TC](https://github.com/lxgw/LxgwWenkaiTC).
- SIL OFL 1.1 and copyright notices are retained in `OFL-Amiri.txt` and `OFL-LXGW-WenKai-TC.txt`; original font name-table attribution is preserved.
- `amiri-greeting.woff2`: 2,488 bytes, SHA-256 `8bf547911e14f1b2e2cd22a5ed21b35e16201762bbba1f710a206ad37151098f`.
- `wenkai-greeting.woff2`: 4,084 bytes, SHA-256 `879351569385992f2db1486acf180b43a18b948e322b53c7f94d301297449ef4`.

Generated with FontTools 4.61.0 and Brotli from the pinned original:

```powershell
python -m fontTools.subset Amiri-Regular.ttf --text='Hello, I am STAR你好，我是' --flavor=woff2 --output-file=amiri-greeting.woff2 --layout-features='*' --name-IDs='*'
python -m fontTools.subset LXGWWenKaiTC-Regular.ttf --text='Hello, I am STAR你好，我是' --flavor=woff2 --output-file=wenkai-greeting.woff2 --layout-features='*' --name-IDs='*'
```

These files are deliberately limited to the configured greetings. When changing copy in either language, regenerate both subsets with every required character, retain attribution/license, and verify actual glyphs. No remote font is fetched by visitors. The superseded V1.2 Noto subset is removed.

## Replacing with supplied brand fonts

Add the approved font files and their license here, update `@font-face` in `src/styles/global.css`, then update `site.fonts` in `src/config/site.ts` and the preloads in `index.html`. Mark `temporary: false` only after the user confirms the formal font. ParticleGreeting requests `site.fonts.greeting` before sampling; fonts.ready races a 1.5-second timeout and late-loaded fonts trigger resampling.

Copy is centralized in `site.captions`. `site.profile.introduction` is an explicit editable placeholder, not a published biography; visible captions use only STAR and the supplied blog, project, and social identities.
