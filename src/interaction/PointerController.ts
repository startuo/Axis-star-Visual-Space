export class PointerController {
  x = 0;
  y = 0;
  active = false;
  private targetX = 0;
  private targetY = 0;
  private readonly finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  private readonly onMove = (event: PointerEvent): void => {
    if (!this.finePointer.matches || event.pointerType === 'touch') return;
    this.active = true;
    this.targetX = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth) * 2 - 1));
    this.targetY = Math.max(-1, Math.min(1, 1 - (event.clientY / window.innerHeight) * 2));
  };
  private readonly onLeave = (): void => {
    this.active = false;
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
    const amount = 1 - Math.exp(-5 * Math.min(Math.max(dt, 0), 0.1));
    this.x += (this.targetX - this.x) * amount;
    this.y += (this.targetY - this.y) * amount;
  }

  dispose(): void {
    window.removeEventListener('pointermove', this.onMove);
    document.documentElement.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('blur', this.onLeave);
    this.finePointer.removeEventListener('change', this.onLeave);
  }
}
