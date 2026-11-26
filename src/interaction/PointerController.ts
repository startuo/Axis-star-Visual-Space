export type CursorMode = 'default' | 'view' | 'link';

/**
 * 轻量桌面指针状态控制器：提供丝滑阻尼坐标与移动速度，驱动微视差与深空黑洞引力场
 */
export class PointerController {
  x = 0;
  y = 0;
  clientX = window.innerWidth * 0.5;
  clientY = window.innerHeight * 0.5;
  active = false;
  velocityX = 0;
  velocityY = 0;
  overInteractiveDom = false;
  mode: CursorMode = 'default';

  private targetX = 0;
  private targetY = 0;
  private readonly finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  private readonly onMove = (event: PointerEvent): void => {
    if (!this.finePointer.matches || event.pointerType === 'touch') return;
    this.active = true;
    this.clientX = event.clientX;
    this.clientY = event.clientY;
    this.overInteractiveDom = event.target instanceof Element
      && Boolean(event.target.closest('a, button, [role="button"], #gallery-overlay[data-open="true"], #footer-scene[data-active="true"]'));
    this.targetX = Math.max(-1, Math.min(1, (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1));
    this.targetY = Math.max(-1, Math.min(1, 1 - (event.clientY / Math.max(1, window.innerHeight)) * 2));
  };

  private readonly onLeave = (): void => {
    this.active = false;
    this.overInteractiveDom = false;
    this.targetX = 0;
    this.targetY = 0;
    this.mode = 'default';
  };

  constructor() {
    window.addEventListener('pointermove', this.onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', this.onLeave, { passive: true });
    window.addEventListener('blur', this.onLeave);
    this.finePointer.addEventListener('change', this.onLeave);
  }

  get isFine(): boolean {
    return this.finePointer.matches;
  }

  update(dt: number): void {
    const step = Math.min(Math.max(dt, 0.001), 0.1);
    const amount = 1 - Math.exp(-12 * step);
    const prevX = this.x;
    const prevY = this.y;
    this.x += (this.targetX - this.x) * amount;
    this.y += (this.targetY - this.y) * amount;

    const velDamp = 1 - Math.exp(-9 * step);
    const vx = Math.max(-6, Math.min(6, (this.x - prevX) / step));
    const vy = Math.max(-6, Math.min(6, (this.y - prevY) / step));
    this.velocityX += (vx - this.velocityX) * velDamp;
    this.velocityY += (vy - this.velocityY) * velDamp;
  }

  dispose(): void {
    window.removeEventListener('pointermove', this.onMove);
    document.documentElement.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('blur', this.onLeave);
    this.finePointer.removeEventListener('change', this.onLeave);
  }
}
