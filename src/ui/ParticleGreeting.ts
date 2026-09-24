import { site } from '../config/site';
import { clamp, smooth, timeline } from '../config/timeline';
import { createRandom } from '../experience/particles/targets';

type Target = { x: number; y: number };
type Particle = { x: number; y: number; sx: number; sy: number; seed: number; depth: number; size: number };

/** A single Canvas population; visibility owns its animation clock, not scroll speed. */
export class ParticleGreeting {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private targetsA: Target[] = [];
  private targetsB: Target[] = [];
  private particles: Particle[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame = 0;
  private last = 0;
  private visible = false;
  private active = false;
  private initialized = false;
  private disposed = false;
  private pointerX = 0;
  private pointerY = 0;
  private fontTimeout = 0;
  morph = 0;
  hovered = false;
  elapsed = 0;
  frames = 0;
  entries = 0;
  paints = 0;
  get count(): number { return this.particles.length; }
  get counts(): [number, number] { return [this.targetsA.length, this.targetsB.length]; }
  get running(): boolean { return this.frame !== 0; }
  get enabled(): boolean { return this.active; }

  constructor(private readonly canvas: HTMLCanvasElement, private readonly fallback: HTMLHeadingElement) {
    this.ctx = canvas.getContext('2d');
    fallback.textContent = `${site.greeting.chinese} / ${site.greeting.english}`;
    canvas.addEventListener('pointerenter', this.onPointer);
    canvas.addEventListener('pointermove', this.onPointer);
    canvas.addEventListener('pointerleave', this.onLeave);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.motion.addEventListener('change', this.onMotion);
    this.resizeObserver = new ResizeObserver(() => this.rebuild());
    this.resizeObserver.observe(canvas);
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      const next = entry.isIntersecting && entry.intersectionRatio > 0;
      if (next === this.visible) return;
      this.visible = next;
      if (next && this.active) this.resetEntry();
      this.sync();
    });
    this.intersectionObserver.observe(canvas);
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    // Start both requests before fonts.ready; a slow font must never hold entry hostage.
    let fontsSettled = false;
    const fonts = Promise.all([
      document.fonts.load(`500 100px ${site.fonts.greeting}`, site.greeting.chinese),
      document.fonts.load(`500 100px ${site.fonts.greeting}`, site.greeting.english),
    ]).then(() => document.fonts.ready).catch(() => undefined).then(() => { fontsSettled = true; });
    await Promise.race([fonts, new Promise<void>(resolve => {
      this.fontTimeout = window.setTimeout(resolve, 1500);
    })]);
    clearTimeout(this.fontTimeout);
    if (this.disposed) return;
    this.initialized = true;
    this.rebuild();
    this.sync();
    // If timeout won, adopt late-loaded fonts without replaying the entry clock.
    if (!fontsSettled) void fonts.then(() => { if (!this.disposed) this.rebuild(); });
  }

  private sample(text: string): Target[] {
    const mask = document.createElement('canvas');
    mask.width = Math.ceil(this.width); mask.height = Math.ceil(this.height);
    const ctx = mask.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    let size = Math.min(140, this.height * .55);
    ctx.font = `500 ${size}px ${site.fonts.greeting}`;
    size *= Math.min(1, this.width * .92 / Math.max(1, ctx.measureText(text).width));
    ctx.font = `500 ${size}px ${site.fonts.greeting}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
    const metrics = ctx.measureText(text);
    const baseline = this.height / 2 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    ctx.fillText(text, this.width / 2, baseline);
    const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
    const targets: Target[] = [];
    const step = this.width < 600 ? 1 : 2;
    for (let y = 0; y < mask.height; y += step) for (let x = 0; x < mask.width; x += step) {
      if (pixels[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 40) targets.push({ x, y });
    }
    mask.width = mask.height = 0;
    return targets;
  }

  private rebuild(): void {
    if (!this.initialized || this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    this.width = rect.width; this.height = rect.height;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    this.targetsA = this.sample(site.greeting.chinese);
    this.targetsB = this.sample(site.greeting.english);
    const random = createRandom(0x43414e56);
    this.particles = Array.from({ length: Math.max(this.targetsA.length, this.targetsB.length) }, () => {
      const sx = random() * this.width, sy = random() * this.height;
      const seed = random(), depth = random();
      return { x: sx, y: sy, sx, sy, seed, depth, size: this.width < 600 ? .45 + depth * 1.2 : .65 + depth * 1.7 };
    });
    // Canvas resizing clears pixels. Reconstruct and paint even when no rAF is running.
    this.paint(0, true);
  }

  setProgress(progress: number): void {
    const opacity = smooth(timeline.star[0], timeline.star[0] + .018, progress) * (1 - smooth(...timeline.starExit, progress));
    const next = opacity > .001;
    this.canvas.style.opacity = String(opacity);
    this.canvas.style.visibility = next ? 'visible' : 'hidden';
    this.canvas.style.pointerEvents = next ? 'auto' : 'none';
    this.fallback.classList.toggle('greeting-fallback', next && !this.ctx);
    if (next === this.active) return;
    this.active = next;
    if (next) this.resetEntry();
    else this.onLeave();
    this.sync();
  }

  private resetEntry(): void {
    this.elapsed = 0; this.morph = 0; this.hovered = false; this.last = 0; this.entries++;
    for (const p of this.particles) { p.x = p.sx; p.y = p.sy; }
  }

  private readonly onPointer = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || this.motion.matches || !this.active) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = event.clientX - rect.left; this.pointerY = event.clientY - rect.top;
    this.hovered = true;
  };
  private readonly onLeave = (): void => { this.hovered = false; };
  private readonly onVisibility = (): void => { this.last = 0; this.sync(); };
  private readonly onMotion = (): void => { this.hovered = false; this.morph = 0; this.sync(); };

  private sync(): void {
    cancelAnimationFrame(this.frame); this.frame = 0; this.last = 0;
    if (this.disposed || !this.initialized || !this.ctx || !this.active || !this.visible || document.hidden) return;
    if (this.motion.matches) { this.paint(0, true); return; }
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (this.disposed || !this.active || !this.visible || document.hidden) return;
    const dt = this.last ? Math.min(50, now - this.last) : 1000 / 60;
    this.last = now; this.elapsed += dt; this.frames++;
    this.paint(dt);
    this.frame = requestAnimationFrame(this.tick);
  };

  private paint(dt: number, reconstruct = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.targetsA.length || !this.targetsB.length) return;
    const reduced = this.motion.matches;
    this.morph = reduced ? 0 : this.morph + ((this.hovered ? 1 : 0) - this.morph) * (1 - Math.pow(.93, dt / (1000 / 60)));
    const damping = 1 - Math.pow(.45, dt / (1000 / 60));
    ctx.fillStyle = '#f4f4f2';
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i], a = this.targetsA[i % this.targetsA.length], b = this.targetsB[i % this.targetsB.length];
      const phase = clamp((this.morph - p.seed * .25) / .75);
      const blend = phase < .5 ? 2 * phase * phase : 1 - Math.pow(-2 * phase + 2, 2) / 2;
      let x = a.x + (b.x - a.x) * blend, y = a.y + (b.y - a.y) * blend;
      if (!reduced) {
        const entry = 1 - Math.pow(1 - clamp((this.elapsed - p.seed * 420) / 900), 3);
        x = p.sx + (x - p.sx) * entry; y = p.sy + (y - p.sy) * entry;
        x += Math.cos(this.elapsed * .00065 + p.seed * 1.6) * (1.6 + p.seed * .6) * entry;
        y += Math.sin(this.elapsed * .0008 + p.seed * 2.2) * (1.6 + p.seed * .6) * entry;
        if (this.hovered) {
          const dx = x - this.pointerX, dy = y - this.pointerY, distance = Math.hypot(dx, dy);
          if (distance < 110) {
            const force = (1 - distance / 110) * (.3 + .7 * p.depth) * 24;
            x += (distance > .001 ? dx / distance : Math.cos(p.seed * 6.28)) * force;
            y += (distance > .001 ? dy / distance : Math.sin(p.seed * 6.28)) * force;
          }
        }
      }
      if (reconstruct || reduced) { p.x = x; p.y = y; }
      else { p.x += (x - p.x) * damping; p.y += (y - p.y) * damping; }
      ctx.globalAlpha = .35 + .65 * p.depth;
      if (p.size <= 2.1) ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1; this.paints++;
  }

  dispose(): void {
    this.disposed = true; cancelAnimationFrame(this.frame); this.frame = 0; clearTimeout(this.fontTimeout);
    this.resizeObserver.disconnect(); this.intersectionObserver.disconnect();
    this.canvas.removeEventListener('pointerenter', this.onPointer);
    this.canvas.removeEventListener('pointermove', this.onPointer);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.motion.removeEventListener('change', this.onMotion);
    this.particles = []; this.targetsA = []; this.targetsB = [];
  }
}
