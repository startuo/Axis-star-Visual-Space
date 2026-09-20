# Validation

Build the production output with `npm run build`, run `npm run preview -- --port 4173`, then use `node scripts/qa.mjs`. The script uses a separate headless Chromium/Edge profile and only visits the local site. `QA_URL`, `QA_BROWSER`, and comma-separated `QA_WIDTHS` environment variables can override the defaults.

The script captures all five acts plus the opening at 320, 375, 390, 768, 1440, 1920, and 2560 CSS pixels. It checks native forward/reverse scrolling, orientation progress preservation, horizontal overflow, link destinations, 44px crystal targets, footer wordmark, keyboard Tab/Enter, reduced-motion links, and forced WebGL fallback. Results and screenshots are saved under `output/playwright/`.

Frame samples are browser rAF cadence, not GPU timing. Headless results depend on the browser's selected GPU backend and do not establish physical-phone or target-device performance. The final report should state measured results and their environment rather than promise a universal frame rate.

## Adaptive workload

Initial presets: high desktop 52,000 points, medium 34,000, low 22,000, mobile 10,000–14,000. DPR is capped at 2 desktop / 1.35 mobile. Hardware hints select a starting point; a time-weighted moving average controls subsequent adaptation. After a four-second warmup and 2.5 seconds of sustained slow frames, the manager lowers one setting, then waits five seconds before another change.

Order: particle draw count down to 16,000 desktop / 8,000 mobile; DPR down to 1; expensive glass off; simple crystal material; shimmer off. Settings change in place and quality does not oscillate upward. Resize can constrain work further but does not reallocate particle buffers. Every narrative act remains present.

## Manual visual review

Inspect screenshots for recognizable continents, readable spatial STAR type, continuous Earth/galaxy/logo progression, supplied AXIS silhouette, faceted crystals, unclipped mobile labels, and the actual supplied footer wordmark. Pixel screenshots alone cannot prove GPU occlusion or allocation stability; also review shader and resource lifecycle code. Rendering must use one global Points instance, no per-frame geometry/material creation, and one owner-managed rAF lifecycle with hidden-document pause and teardown.

## Verified result · 2026-09-20

- `npm run build`: passed, strict TypeScript zero errors, no bundle-size warning. Application JS 35.53 kB and separately cached Three.js engine 495.33 kB (minified, before gzip).
- `npm run test:browser`: passed against the production preview, Edge 153.0.4234.32, separate headless profile. All seven viewport widths passed: 320, 375, 390, 768, 1440, 1920, 2560.
- Forward and reverse scroll, stop-scroll idle, resize/orientation, original footer image, viewport bounds, and seven anchors passed. The resource counts did not grow between forward and reverse traversal.
- All seven crystal anchors were activated by pointer and Enter, and all seven footer anchors by pointer: 21 successful destination activations. Navigation was intercepted locally; this checks the links, not availability of each third-party service.
- A real asset request was held by the test to inspect the original-logo loading state, then released. No fake loading duration was added to the site.
- Both the explicit fallback route and an actual WebGL2 `getContext()` failure preserved both brand images and seven links.
- Reduced-motion forward/reverse Act 04 screenshots had identical SHA-256 hashes. Browser interaction testing ended with zero console warnings and errors.
- rAF cadence during the crystal scene: 164.9–165.0 fps, median 6.1 ms, p95 6.2 ms on this desktop test environment. These are browser frame intervals, not hardware-independent GPU timings or physical-phone results.
- Visually inspected the actual rendered Earth, STAR, galaxy, AXIS constellation, footer, loading, and portrait layouts. Original brand files and copied assets have matching SHA-256 hashes.

Reproducible evidence: `output/playwright/report.json`, `output/playwright/interactions.json`, and the viewport/act PNGs beside them. Final font replacement and physical-mobile GPU verification remain follow-up items.
