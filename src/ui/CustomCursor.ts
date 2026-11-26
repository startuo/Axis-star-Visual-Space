import type { CursorMode } from '../interaction/PointerController';

/**
 * 桌面端克制自定义光学光标：
 * 悬停画廊卡片变形为 VIEW 呼吸圆环，悬停按钮/外链轻度磁吸，触屏自动禁用。
 */
export class CustomCursor {
  private x = -100;
  private y = -100;
  private readonly label: HTMLSpanElement | null;
  private mode: CursorMode = 'default';

  constructor(private readonly el: HTMLElement) {
    this.label = el.querySelector<HTMLSpanElement>('.cursor-label');
  }

  update(clientX: number, clientY: number, active: boolean, mode: CursorMode, dt: number): void {
    const visible = active;
    this.el.dataset.visible = String(visible);
    if (!visible) return;

    const factor = 1 - Math.exp(-18 * Math.min(Math.max(dt, 0.001), 0.1));
    if (this.x < -50) {
      this.x = clientX;
      this.y = clientY;
    } else {
      this.x += (clientX - this.x) * factor;
      this.y += (clientY - this.y) * factor;
    }

    if (mode !== this.mode) {
      this.mode = mode;
      this.el.dataset.mode = mode;
      if (this.label) this.label.textContent = mode === 'view' ? 'VIEW' : '';
    }
    this.el.style.transform = `translate3d(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }

  dispose(): void {
    this.el.dataset.visible = 'false';
  }
}
