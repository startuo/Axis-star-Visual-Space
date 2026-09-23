# AXIS-STAR V1.1 architecture

Vite, strict TypeScript and Three.js. A fixed WebGL2 stage follows a native 700svh scroll track. One owner-managed requestAnimationFrame loop updates damped progress, pointer, scene, projected links, captions and footer. Hidden documents pause rendering; HMR disposes listeners, GPU resources and UI. Runtime assets are local.

## Scene and particle data

Universe owns the camera, global particle system, STAR particle system, Earth depth surface, crystals, environment map and opening glass pass. The perspective camera has a 42-degree field of view and backs away in portrait. Earth radius is approximately 2.15 world units.

ParticleUniverse uses one THREE.Points with precomputed scatter, Earth, galaxy and supplied AXIS logo targets. The vertex shader interpolates immutable buffers. About 1.7% of the same population becomes crystal inclusions. Seven shared matrix uniforms keep inclusions attached to rotating crystals. Hover glow uses a reusable Float32Array and delta-aware damping.

StarTitle adds one Points object. After the configured display font loads, a temporary 2D canvas samples S, T, A and R once. Deterministic, interleaved targets preserve every letter when drawRange falls. Canvas pixels never become a WebGL texture. GPU uniforms control scatter, formation, orbit and exit; Earth writes real depth to occlude particles behind it. STAR shares the global particle fragment shader and pointer chunk. Earth particle brightness is reduced during the STAR hold to separate glyph strokes from continents.

## Interaction and timeline

src/config/timeline.ts owns transitions and act boundaries: .19, .39, .58 and .88. Crystal interaction runs .73–.905 and exits during the footer transition. All transforms derive from scroll progress, so reverse scrolling follows the same path.

PointerController supplies damped normalized coordinates and bounded velocity. Universe unprojects them onto a world plane; shaders convert that position to view space with depth compensation. A bounded local field applies tangential motion, radial attraction and core/ring lighting without changing target buffers. Influence decays on departure and weakens near STAR/AXIS. Touch, reduced motion, DOM controls and crystal hover/focus suppress it. Camera parallax also stops in touch/reduced modes.

CrystalConstellation owns seven meshes, hit testing and projected screen coordinates. CrystalLinkLayer renders semantic anchors from those coordinates and the same interaction window. Focus takes priority over hover. Mobile projection reserves room for labels and a 24px bottom margin. All URLs, names and five caption pairs come from src/config/site.ts.

Display, body and label fonts are separate CSS tokens, currently using a self-hosted, explicitly temporary Space Grotesk font. The original Axis wordmark remains an image in the footer. Missing personal biography is an editable config placeholder, never fabricated visitor copy.

## Workload and lifecycle

QualityManager adjusts existing draw ranges, DPR, glass, crystal material and shimmer after sustained slow frames. STAR follows the global count at 27%, capped at 14,000 desktop / 4,200 mobile. Both Points reuse buffers and the main lifecycle; no per-letter loops or per-frame geometry allocation.

The opening glass pass is bypassed when fully open. Debug mode alone allocates a four-query GpuTimer pool using EXT_disjoint_timer_query_webgl2, polls without blocking and discards disjoint intervals. Unsupported timing is null. CPU submission and browser rAF cadence remain separate measurements.

Reduced motion uses fixed compositions and opacity transitions. WebGL2 creation failure, asset failure or context loss disposes the scene and exposes the original brand images with seven links. Test coverage and measured performance are documented in docs/qa.md.
