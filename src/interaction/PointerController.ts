export class PointerController {
  x = 0;
  y = 0;
  active = false;
  velocityX = 0;
  velocityY = 0;
  overLink = false;
  private targetX = 0;
  private targetY = 0;
  private readonly finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  private readonly onMove = (event: PointerEvent): void => {
    if (!this.finePointer.matches || event.pointerType === 'touch') return;
    this.active = true;
    this.overLink = event.target instanceof Element && Boolean(event.target.closest('a, button, input, textarea, select'));
    this.targetX = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth) * 2 - 1));
    this.targetY = Math.max(-1, Math.min(1, 1 - (event.clientY / window.innerHeight) * 2));
  };
  private readonly onLeave = (): void => {
    this.active = false;
    this.overLink = false;
    this.targetX = 0;
    this.targetY = 0;
  };

  constructor() {
    window.addEventListener('pointermove', this.onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', this.onLeave, { passive: true });
    window.addEventListener('blur', this.onLeave);
    this.finePointer.addEventListener('change', this.onLeave);
  }

  update(dt: number): void {
    const step = Math.min(Math.max(dt, .001), .1);
    const amount = 1 - Math.exp(-11 * step);
    const previousX = this.x, previousY = this.y;
    this.x += (this.targetX - this.x) * amount;
    this.y += (this.targetY - this.y) * amount;
    const velocityDamping = 1 - Math.exp(-9 * step);
    this.velocityX += (Math.max(-6, Math.min(6, (this.x - previousX) / step)) - this.velocityX) * velocityDamping;
    this.velocityY += (Math.max(-6, Math.min(6, (this.y - previousY) / step)) - this.velocityY) * velocityDamping;
  }

  dispose(): void {
    window.removeEventListener('pointermove', this.onMove);
    document.documentElement.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('blur', this.onLeave);
    this.finePointer.removeEventListener('change', this.onLeave);
  }
}
