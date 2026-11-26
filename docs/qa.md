# Validation

Build the production output with `npm run build`, run `npm run preview -- --port 4173`, then use `npm run test:browser`. The scripts use a separate headless Chromium/Edge profile and only visit the local site. `QA_URL`, `QA_BROWSER`, and comma-separated `QA_WIDTHS` environment variables can override the defaults. Performance is measured separately with `npm run test:performance`; `QA_PROFILE` accepts `desktop`, `laptop`, or `mobile`.

The script captures all five acts plus the opening at 320, 375, 390, 768, 1440, 1920, and 2560 CSS pixels. It checks native forward/reverse scrolling, orientation progress preservation, horizontal overflow, link destinations, 44px crystal targets, footer wordmark, keyboard Tab/Enter, reduced-motion links, and forced WebGL fallback. Results and screenshots are saved under `output/playwright/`.

Frame samples are browser rAF cadence, not GPU timing. Headless results depend on the browser's selected GPU backend and do not establish physical-phone or target-device performance. The final report should state measured results and their environment rather than promise a universal frame rate.

## Adaptive workload

Initial presets: high desktop 52,000 points, medium 34,000, low 22,000, mobile 10,000–14,000. DPR is capped at 2 desktop / 1.35 mobile. Hardware hints select a starting point; a time-weighted moving average controls subsequent adaptation. After a four-second warmup and 2.5 seconds of sustained slow frames, the manager lowers one setting, then waits five seconds before another change.

Order: particle draw count down to 16,000 desktop / 8,000 mobile; DPR down to 1; expensive glass off; simple crystal material; shimmer off. Settings change in place and quality does not oscillate upward. Resize can constrain work further but does not reallocate particle buffers. Every narrative act remains present.

## Manual visual review

Inspect screenshots for recognizable continents, readable spatial greeting type, continuous Earth/galaxy/logo progression, supplied AXIS silhouette, faceted crystals, unclipped mobile labels, and the actual supplied footer wordmark. Pixel screenshots alone cannot prove GPU occlusion or allocation stability; also review shader and resource lifecycle code. V1.2 uses one global Points instance, one bilingual greeting Points instance and one small ambient Points instance. There must be no per-frame geometry/material creation, with one owner-managed rAF lifecycle, hidden-document pause, and teardown.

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

## V1.1 regression coverage

`node scripts/qa.mjs` now checks STAR at progress .325 as actual `THREE.Points`, its desktop/mobile particle budget, five configured captions, self-hosted font loading with external requests blocked, updated blog labels shared by crystal/footer, and crystal text bounds/minimum font sizes at all seven viewport sizes. It preserves the forward/reverse, idle, memory-count, orientation, reduced-motion, and fallback checks.

`node scripts/qa-interactions.mjs` checks Earth/galaxy pointer influence, attenuation during STAR and AXIS, smooth restoration after leaving, immediate suppression for crystal hover/focus, mobile and reduced-motion suppression, the .73–.905 crystal interaction window, all 21 anchor activations, real WebGL failure, and missing GPU timer extension reporting `null` rather than fabricated timings.

`node scripts/qa-performance.mjs` records 360 frames for STAR and rapid pointer movement with continuous scrolling. It reports rAF cadence, CPU frame submission time, and GPU `TIME_ELAPSED` independently. The debug GPU helper polls a pool of four queries without blocking; disjoint intervals are discarded, unsupported extension yields unknown values, and queries are disposed at teardown. Mocked lifecycle checks verified the four-query cap, unavailable-result behavior, disjoint invalidation, unsupported/null results, and idempotent disposal.

### Preserved V1 baseline

Captured before replacing V1 output: Edge 153.0.4234.48, NVIDIA RTX 3060 Laptop through ANGLE D3D11, 1440×900, DPR 1, 52,000 global particles. STAR: 161.0 fps rAF cadence, GPU mean 0.198 ms / p95 0.394 ms. Rapid pointer+scroll: 165.0 fps, GPU mean 0.087 ms / p95 0.103 ms. These are local device observations, not physical-phone or universal performance guarantees. V1 timing wraps its existing frame callback; V1.1 timing wraps the scene render. Both queries measure GPU commands, independently of CPU frame interval.

Baseline evidence is preserved in `output/playwright/v1-baseline-performance.json`; the script refuses to overwrite it. V1.1 measurements go to `output/playwright/v1.1-performance.json`. V1.1 final build and browser results are recorded after the integrated upgrade is ready.

## Verified V1.1 result · 2026-09-23

- Production build passed: strict TypeScript zero errors; application JS 48.08 kB, CSS 8.45 kB, Three.js chunk 495.18 kB before gzip. Version 1.1.0; no new runtime dependency.
- All seven viewport widths passed the integrated regression: 320, 375, 390, 768, 1440, 1920 and 2560. After adjusting mobile bottom spacing and landscape crystal positions, the four mobile/tablet widths were rerun with zero failures, including per-label hit testing after rotation and at least 24px bottom spacing. Screenshots verified true particle STAR, readable continents, spiral arms, original AXIS silhouette and five captions.
- Interaction suite passed with zero warnings/errors and all 21 crystal-pointer/crystal-keyboard/footer activations. Earth/galaxy attraction becomes weaker during STAR/AXIS, drops to zero on crystal hover/focus, and restores below 0.005 on departure. Touch and reduced-motion disable it. The .735–.902 test points stay clickable; .725/.91 do not. Reduced-motion reverse screenshots match exactly.
- Real WebGL2 failure preserves both original images and seven links. Missing GPU timing support correctly returns false/null/0. Local fonts load with remote requests blocked. All three original brand PNGs still match their source SHA-256 hashes.
- Short landscape checks at 667×375, 844×390 and 640×320 preserve all seven footer links and the complete signature; their centers hit the intended anchors. The footer switches to a two-column brand/navigation composition to avoid clipping while keeping the original image and content structure.

### GPU measurements

Edge 153.0.4234.48, NVIDIA RTX 3060 Laptop via ANGLE D3D11, 1440×900, DPR 1. Each scenario samples 360 frames; query results arrive asynchronously. STAR uses 52,000 global + 14,000 glyph particles. Normal pages do not enable the timer.

| Scenario | GPU mean | GPU p95 | CPU submission mean | rAF cadence |
| --- | ---: | ---: | ---: | ---: |
| STAR | 0.104 ms | 0.116 ms | 0.450 ms | 159.2 fps |
| First pointer + scroll traversal | 0.387 ms | 2.912 ms | 0.746 ms | 152.7 fps |
| Repeated pointer + scroll traversal | 0.381 ms | 2.757 ms | 0.237 ms | 165.0 fps |

All three scenarios had 6.2 ms rAF p95 and no browser errors. The first traversal has a lower mean cadence than its repeat; initial material/resource work and browser scheduling are possible contributors, not proven causes. The stress sweep reaches progress .70, where V1.1 has already introduced transmissive crystals; its GPU workload is higher than the preserved V1 sweep. These samples do not isolate pointer cost or prove an across-device speedup. STAR GPU timing is lower than the preserved baseline on this machine, while the stress GPU mean is higher. Physical-phone performance remains unverified.

Evidence: `output/playwright/v1.1-seven-sizes.json` (full regression), `report.json` (mobile refinement regression), `interactions.json`, `landscape-footer.json`, `v1.1-performance.json`, plus the matching screenshots. The font remains an explicitly temporary, self-hosted Space Grotesk selection pending a formal brand font; no personal biography was invented.

## Verified V1.2 result · 2026-09-24

- Production build passed strict TypeScript: application JS 51.96 kB, CSS 8.60 kB, shared Three.js 495.18 kB before gzip. No runtime package added. Chinese font subset adds 4,848 bytes.
- All seven widths passed: 320, 375, 390, 768, 1440, 1920, 2560. Fixed stage, captions, full greeting, native/reverse seeking, orientation, crystal label bounds/hit targets, bottom spacing, footer and local-only font/asset requests were checked. Screenshot review confirmed the full English phrase even at 320 CSS pixels.
- Interaction tests passed all 21 destination activations, visible keyboard focus, skip-to-links, .73–.905 crystal window, hover/focus gravity suppression and recovery. Reduced-motion reverse screenshots remained identical. Actual WebGL2 failure retained both brand images and seven links; unsupported GPU timer returned unknown values.
- `qa-v1.2.mjs` captured entry at .3/.9/1.7/2.6 seconds. First intro measured 3.02 seconds after assets were ready. Early wheel input fast-forwarded it in .35 seconds, preserved the target and settled to that target. A same-session reload skipped it.
- English → Chinese → English proximity transitions passed. Both use the same Points buffer: geometry/texture counts stayed constant across morphing. Local CJK font loaded. Ambient count remained nonzero in every act; touch kept English with zero gravity and 630 background points. Screenshots verified Chinese glyphs, the far-side occluded arc, gathering Earth and the stable globe.
- All three brand PNGs still match their original SHA-256 hashes. New code reuses uniform vectors and immutable buffers, shares one render loop and disposes the added ambient geometry/material. Buffer-count checks support resource stability; they are not a browser heap-allocation profile.

### V1.2 performance measurements

All profiles run **on the same physical NVIDIA RTX 3060 Laptop GPU**, ANGLE D3D11, Edge 153.0.4234.48. Desktop is 1440×900/DPR 1/high quality (52,000 main + 14,000 greeting + 1,800 ambient). Laptop profile is 1366×768/DPR 1 with emulated 4-core/4-GB hints selecting low quality (22,000 + 5,940 + 990). Mobile is 390×844/touch/DPR capped at 1.35 (14,000 + 3,780 + 630), with gravity disabled. These configurations do not establish performance on a second laptop or a physical phone.

Each scenario records 360 frames; GPU queries are asynchronous and separate from CPU submission and rAF cadence. Stress moves the pointer continuously while sweeping scroll progress .18–.70, including the beginning of crystal formation. Warm stress repeats that traversal. Crystal hover stability and link activation are covered separately by the interaction suite.

| Profile / scenario | GPU mean | GPU p95 | CPU submission mean | rAF cadence |
| --- | ---: | ---: | ---: | ---: |
| Desktop / greeting | 0.101 ms | 0.113 ms | 0.248 ms | 131.4 fps |
| Desktop / first stress | 0.326 ms | 2.973 ms | 0.700 ms | 123.1 fps |
| Desktop / warm stress | 0.324 ms | 2.726 ms | 0.279 ms | 131.5 fps |
| Laptop config / greeting | 0.051 ms | 0.059 ms | 0.253 ms | 131.0 fps |
| Laptop config / first stress | 0.246 ms | 2.494 ms | 0.688 ms | 125.1 fps |
| Laptop config / warm stress | 0.258 ms | 2.673 ms | 0.260 ms | 130.1 fps |
| Mobile emulation / greeting | 0.036 ms | 0.045 ms | 0.222 ms | 131.4 fps |
| Mobile emulation / first stress | 0.233 ms | 2.340 ms | 0.574 ms | 126.2 fps |
| Mobile emulation / warm stress | 0.048 ms | 0.211 ms | 0.224 ms | 131.8 fps |

No browser errors or adaptive quality reductions occurred in these samples. rAF p95 was 8.1–8.2 ms. Current cadence differs from earlier sessions; the measurements do not isolate browser scheduling or prove a V1-to-V1.2 speedup. GPU greeting cost is close to the previous local measurement, while the stress traversal has different act boundaries/workload. Physical-mobile GPU testing and the final brand font remain outstanding.

Evidence: `output/playwright/v1.2-seven-sizes.json`, `v1.2-interactions.json`, `v1.2/report.json`, `v1.2-{desktop,laptop,mobile}-performance.json` and matching screenshots. Reports/screenshots are local ignored artifacts; this document preserves the measured results in version control.

## Verified font and pointer refinement · 2026-10-03

- Production build and strict TypeScript passed. Application JS 54.61 kB, CSS 9.21 kB, shared Three.js 495.18 kB before gzip; no missing font warnings or new runtime dependency.
- `python scripts/generate-fonts.py` produced four valid WOFF2 files with retained attribution/OFL, source/output hashes and real weights: WenKai 400, Amiri 400/700, Inter variable 100–900. Headings request CSS 500 and match WenKai's real 400 face without synthetic bold. See `public/fonts/README.md` and `manifest.json`.
- `npm run test:browser` passed all seven widths (320, 375, 390, 768, 1440, 1920, 2560), all 21 link activations, keyboard interaction, intro, bilingual morphing, reverse scrolling, reduced motion, orientation and actual WebGL-failure fallback. Browser errors/failures were empty. Original brand-image hashes remain unchanged.
- `npm run test:fonts-pointer` held font responses past the 1.5-second startup limit and then released them. All four faces loaded; one late resample changed attribute versions from [0, 0] to [1, 1] while geometry/texture counts stayed 5/2. WebGL2 transform feedback executed the production pointer GLSL and verified core repulsion, outer attraction, zero influence outside the radius, mobile/reduced-motion suppression and the displacement cap. No browser errors or failures.
- Screenshot inspection covered Earth, English and Chinese greetings, galaxy, AXIS, footer and the complete greeting at 320 CSS pixels. The greeting remains a WebGL Points object; Canvas2D is only used for initialization/font-arrival glyph masks.
- Open Design Local Codex run `910239b3-e009-4159-aa09-07148967342b` ended when its daemon restarted, with no platform artifact. Local source repair, font generation and the checks above were completed in the current chat. The quota follow-up automation is paused. No Git commit, push or external deployment.

### Local desktop performance

Edge 154.0.4258.48, NVIDIA RTX 3060 Laptop / ANGLE D3D11, 1440×900, DPR 1, high quality. Each scenario records 360 frames; GPU timer queries are separate from CPU submission and rAF cadence.

| Scenario | GPU mean | GPU p95 | CPU submission mean | rAF cadence |
| --- | ---: | ---: | ---: | ---: |
| Greeting | 0.103 ms | 0.114 ms | 0.171 ms | 165.0 fps |
| First pointer + scroll traversal | 0.248 ms | 2.223 ms | 0.733 ms | 153.1 fps |
| Repeated pointer + scroll traversal | 0.218 ms | 2.169 ms | 0.206 ms | 165.0 fps |

All three runs had 6.2 ms rAF p95 and no browser errors. These local measurements do not establish a cross-device speedup or physical-phone performance; physical-mobile GPU acceptance remains outstanding.

Evidence: `output/playwright/report.json`, `interactions.json`, `v1.2/report.json`, `fonts-pointer/report.json`, `v1.2-desktop-performance.json` and their screenshots. The prior desktop measurement was retained as `v1.2-desktop-performance-before-2026-10-03.json`.
