# Temporary V1.1 typography

Space Grotesk is an open-source **temporary choice**, not the official AXIS-STAR brand typeface. The user has not supplied final brand fonts.

The unmodified variable WOFF2 is self-hosted here. The website makes no external font requests.

- Display / particle STAR: Space Grotesk, weight 600.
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

## Replacing with supplied brand fonts

Add the approved font files and their license here, update `@font-face` in `src/styles/global.css`, then update `site.fonts` in `src/config/site.ts` and the preload in `index.html`. Mark `temporary: false` only after the user confirms the formal font. Main loads the configured display family at `displayWeight` before sampling STAR glyphs.

Copy is centralized in `site.captions`. `site.profile.introduction` is an explicit editable placeholder, not a published biography; visible captions use only STAR and the supplied blog, project, and social identities.
