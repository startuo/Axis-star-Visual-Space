import { PerspectiveCamera } from 'three';

export class CameraRig {
  readonly camera = new PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 120);
  private distance = 10;

  constructor() { this.resize(); }

  resize(): void {
    this.camera.aspect = innerWidth / innerHeight;
    // Preserve a six-world-unit horizontal frame in portrait, not a cropped desktop frame.
    this.distance = Math.max(10, 3.05 / (Math.tan(21 * Math.PI / 180) * this.camera.aspect));
    this.camera.updateProjectionMatrix();
  }

  update(x: number, y: number, reduced: boolean, touch: boolean): void {
    const factor = reduced || touch ? 0 : 1;
    this.camera.position.set(x * 0.23 * factor, y * 0.13 * factor, this.distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }
}
