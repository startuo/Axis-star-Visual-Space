# AXIS-STAR V1.3 architecture

Vite, strict TypeScript and Three.js, with a Canvas 2D greeting. A fixed WebGL2 stage follows a native 700svh scroll track. The main loop updates damped progress, pointer, scene, projected links, captions and footer. ParticleGreeting owns a visibility-gated rAF only while its Canvas is visible in Act 02. Hidden documents pause both; HMR disposes listeners, observers, GPU resources and UI. Runtime assets are local.

## Scene and particle data

Universe owns the camera, global particle system, ambient Points, Earth depth surface, crystals, environment map and opening glass pass. The perspective camera has a 42-degree field of view and backs away in portrait. Earth radius is approximately 2.15 world units.

ParticleUniverse uses one THREE.Points with precomputed scatter, Earth, galaxy and supplied AXIS logo targets. The vertex shader interpolates immutable buffers. About 1.7% of the same population becomes crystal inclusions. Seven shared matrix uniforms keep inclusions attached to rotating crystals. Hover glow uses a reusable Float32Array and delta-aware damping.

ParticleGreeting replaces the old three-dimensional glyph Points with a screen-plane Canvas 2D title, as requested for V1.3. Each phrase is rendered into a separate offscreen mask at weight 500 using the centralized Amiri / LXGW WenKai TC / KaiTi / Georgia / serif stack. Text scales to at most 92% of its container width. Samples use alpha > 40, with 2px desktop / 1px narrow-screen steps. One particle array has max(A.length, B.length) members; target correspondence is index modulo each target count.

Language A is Chinese, language B English. Canvas pointer entry sets the global morph target to one, departure to zero. A 0.07 exponential approach (normalized to 60Hz) feeds each seed's 0–0.25 phase offset and easeInOut interpolation. Position damping is 0.55 at 60Hz. A 110px mouse repulsion field uses `(1-d/R) * (0.3+0.7*depth) * 24`; seeded sine/cosine wobble has 1.6–2.2px amplitude. Opacity is 0.35+0.65*depth; particles at most 2.1px are squares, larger particles circles. Narrow layouts use smaller dots to keep strokes distinct.

Entry uses immutable scatter positions, 0–420ms seed delays and a 900ms easeOutCubic gather. Both act reentry and IntersectionObserver reentry reset the clock. Intersection/act exit and hidden documents cancel rAF. Reduced motion directly paints language A without wobble, repulsion or an animation loop. ResizeObserver rebuilds and paints synchronously even when paused. Font loading races fonts.ready against 1.5 seconds; late fonts trigger resampling without restarting the entry clock. A real sr-only h1 contains both phrases and becomes visible if Canvas 2D is unavailable. Canvas imagery is aria-hidden. The new title has no WebGL orbit/depth occlusion; the Earth itself remains three-dimensional.

AmbientStars owns a small immutable population separate from narrative targets. Its view-space depths range from −16 to −48, with restrained drift and shimmer. It remains active through every act, dims slightly at the footer and uses 16% of the main pointer field strength. Earth rotation advances at 0.045 rad/s rather than 0.006; reduced motion uses a fixed rotation.

## Interaction and timeline

src/config/timeline.ts owns transitions and act boundaries: .22, .42, .62 and .88. Crystal interaction remains .73–.905 and exits during the footer transition. Narrative transforms derive from scroll progress, so reverse scrolling follows the same path.

IntroController owns a separate three-second entry clock after assets are ready: logo/stars at 0–.6 seconds, receding logo/aperture at .6–1.2, convergence from 1.2 seconds and completion at 3. The same global particle buffer forms Earth; no second universe is created. Render progress waits at zero while the native scroll target continues updating. Early scrolling advances the intro clock at 9×, then damped narrative progress takes over. Completion is stored in sessionStorage; same-tab revisits, restored scroll positions and reduced motion skip the intro. Storage failure is harmless. Intro rendering shares the single loop and hidden-document pause.

PointerController supplies damped normalized coordinates and bounded velocity. Universe unprojects them onto a world plane; shaders convert that position to view space with depth compensation. A bounded local field applies tangential motion, radial attraction and core/ring lighting without changing target buffers. Influence decays on departure and weakens near STAR/AXIS. Touch, reduced motion, DOM controls and crystal hover/focus suppress it. Camera parallax also stops in touch/reduced modes.

CrystalConstellation owns seven meshes, hit testing and projected screen coordinates. CrystalLinkLayer renders semantic anchors from those coordinates and the same interaction window. Focus takes priority over hover. Mobile projection reserves room for labels and a 24px bottom margin. All URLs, names and five caption pairs come from src/config/site.ts.

Display, body and label fonts remain Space Grotesk. The greeting has its own configured font stack and self-hosted Amiri / LXGW WenKai TC subsets (6,572 bytes combined). Sources and licenses are in public/fonts/README.md. Changed greeting copy requires regenerating the subsets. The original Axis wordmark remains an image in the footer. Missing personal biography is an editable config placeholder, never fabricated visitor copy.

## Workload and lifecycle

QualityManager adjusts WebGL draw ranges, DPR, glass, crystal material and shimmer after sustained slow frames. Ambient particles follow at 4.5%, capped at 1,800 desktop / 650 mobile. Canvas title count follows the two sampled masks exactly, independent of WebGL drawRange; its dimensions, sample spacing and DPR cap of 2 bound the workload. Initialization/resizing may allocate arrays, but per-particle drawing does not allocate new target objects or arrays.

The opening glass pass is bypassed when fully open. Debug mode alone allocates a four-query GpuTimer pool using EXT_disjoint_timer_query_webgl2, polls without blocking and discards disjoint intervals. Unsupported timing is null. This timer and the performance script's primary-loop CPU submission cover WebGL, not Canvas 2D. Browser frame cadence observes the combined page workload.

Reduced motion uses fixed compositions and opacity transitions. WebGL2 creation failure, asset failure or context loss disposes the scene and exposes the original brand images with seven links. Test coverage and measured performance are documented in docs/qa.md.
