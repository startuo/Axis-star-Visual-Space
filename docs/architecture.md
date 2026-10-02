# AXIS-STAR V1.2 architecture

Vite, strict TypeScript and Three.js. A fixed WebGL2 stage follows a native 700svh scroll track. One owner-managed requestAnimationFrame loop updates damped progress, pointer, scene, projected links, captions and footer. Hidden documents pause rendering; HMR disposes listeners, GPU resources and UI. Runtime assets are local.

## Scene and particle data

Universe owns the camera, global particle system, bilingual greeting Points, ambient Points, Earth depth surface, crystals, environment map and opening glass pass. The perspective camera has a 42-degree field of view and backs away in portrait. Earth radius is approximately 2.15 world units.

ParticleUniverse uses one THREE.Points with precomputed scatter, Earth, galaxy and supplied AXIS logo targets. The vertex shader interpolates immutable buffers. About 1.7% of the same population becomes crystal inclusions. Seven shared matrix uniforms keep inclusions attached to rotating crystals. Hover glow uses a reusable Float32Array and delta-aware damping.

StarTitle uses one Points object for both “Hello, I am STAR” and “你好，我是 STAR”. After both local fonts load, a temporary 2D canvas samples the complete phrases once. Targets are sorted by horizontal position and selected with a low-discrepancy sequence, preserving every glyph when drawRange falls and limiting cross-screen movement during language morphing. Canvas pixels never become a WebGL texture. GPU uniforms interpolate language, formation, orbit and exit. Glyph coordinates map onto an arc around the Earth; its real depth surface occludes the far side. Pointer proximity is a projected ellipse with damped language interpolation; leaving restores English. Touch and reduced motion keep English. The greeting shares the global particle fragment shader and pointer chunk. Earth particles dim during the greeting hold to separate strokes from continents.

AmbientStars owns a small immutable population separate from narrative targets. Its view-space depths range from −16 to −48, with restrained drift and shimmer. It remains active through every act, dims slightly at the footer and uses 16% of the main pointer field strength. Earth rotation advances at 0.045 rad/s rather than 0.006; reduced motion uses a fixed rotation.

## Interaction and timeline

src/config/timeline.ts owns transitions and act boundaries: .22, .42, .62 and .88. Crystal interaction remains .73–.905 and exits during the footer transition. Narrative transforms derive from scroll progress, so reverse scrolling follows the same path.

IntroController owns a separate three-second entry clock after assets are ready: logo/stars at 0–.6 seconds, receding logo/aperture at .6–1.2, convergence from 1.2 seconds and completion at 3. The same global particle buffer forms Earth; no second universe is created. Render progress waits at zero while the native scroll target continues updating. Early scrolling advances the intro clock at 9×, then damped narrative progress takes over. Completion is stored in sessionStorage; same-tab revisits, restored scroll positions and reduced motion skip the intro. Storage failure is harmless. Intro rendering shares the single loop and hidden-document pause.

PointerController supplies damped normalized coordinates and bounded velocity. Universe unprojects them onto a world plane; shaders convert that position to view space with depth compensation. A bounded local field applies tangential motion, radial attraction and core/ring lighting without changing target buffers. Influence decays on departure and weakens near STAR/AXIS. Touch, reduced motion, DOM controls and crystal hover/focus suppress it. Camera parallax also stops in touch/reduced modes.

CrystalConstellation owns seven meshes, hit testing and projected screen coordinates. CrystalLinkLayer renders semantic anchors from those coordinates and the same interaction window. Focus takes priority over hover. Mobile projection reserves room for labels and a 24px bottom margin. All URLs, names and five caption pairs come from src/config/site.ts.

Display, body and label fonts are separate CSS tokens, currently using self-hosted, explicitly temporary Space Grotesk plus a 4.8 kB Noto Sans CJK subset for the Chinese greeting. Both sources and licenses are recorded in public/fonts/README.md. New Chinese copy requires regenerating the subset. The original Axis wordmark remains an image in the footer. Missing personal biography is an editable config placeholder, never fabricated visitor copy.

## Workload and lifecycle

QualityManager adjusts existing draw ranges, DPR, glass, crystal material and shimmer after sustained slow frames. Greeting particles follow the global count at 27%, capped at 14,000 desktop / 4,200 mobile. Ambient particles follow at 4.5%, capped at 1,800 desktop / 650 mobile. All three Points reuse buffers and the main lifecycle; no per-letter update loops or per-frame arrays, vectors or geometry allocations are added.

The opening glass pass is bypassed when fully open. Debug mode alone allocates a four-query GpuTimer pool using EXT_disjoint_timer_query_webgl2, polls without blocking and discards disjoint intervals. Unsupported timing is null. CPU submission and browser rAF cadence remain separate measurements.

Reduced motion uses fixed compositions and opacity transitions. WebGL2 creation failure, asset failure or context loss disposes the scene and exposes the original brand images with seven links. Test coverage and measured performance are documented in docs/qa.md.
