import { clamp, smooth } from '../config/timeline';

/** Independent entry clock; scroll progress is never rewritten to play the intro. */
export class IntroController {
  elapsed = 0;
  active = true;
  constructor(skip: boolean) {
    try { skip ||= sessionStorage.getItem('axis-intro-v1.2') === 'done'; } catch { /* Storage is optional. */ }
    if (skip) { this.elapsed = 3; this.active = false; }
  }
  get formation(): number { return this.active ? 1 - Math.pow(1 - clamp((this.elapsed - 1.2) / 1.8), 1.25) : 1; }
  get openness(): number { return this.active ? smooth(.6, 2.5, this.elapsed) : 1; }
  update(dt: number, takeover: boolean, reduced: boolean): void {
    if (!this.active) return;
    this.elapsed = reduced ? 3 : Math.min(3, this.elapsed + dt * (takeover ? 9 : 1));
    if (this.elapsed < 3) return;
    this.active = false;
    try { sessionStorage.setItem('axis-intro-v1.2', 'done'); } catch { /* Storage is optional. */ }
  }
}
