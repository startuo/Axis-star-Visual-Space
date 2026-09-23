import {
  EdgesGeometry, Group, OctahedronGeometry, LineBasicMaterial, LineSegments,
  Mesh, MeshPhysicalMaterial, Raycaster, Vector2, Vector3,
  type Camera, type Intersection, type Object3D,
} from 'three';
import { smooth, timeline } from '../config/timeline';

const DESKTOP = [
  [-3.65, 1.82, .45], [-4.22, -.20, -.5], [-2.78, -2.08, .3],
  [.95, -2.72, -.7], [3.64, -1.39, .6], [4.08, .93, -.1], [2.59, 2.38, -.65],
];
const PORTRAIT = [
  [-1.68, 3.45, .2], [1.35, 3.10, -.2], [-2.03, .54, .1],
  [1.99, -.63, -.25], [-1.45, -2.83, .2], [1.43, -3.25, -.15], [.15, -4.7, .1],
];

export class CrystalConstellation {
  readonly object = new Group();
  readonly points = Array.from({ length: 7 }, () => ({ x: 0, y: 0, visible: false }));
  readonly hoverPosition = new Vector3();
  readonly meshes: Mesh<OctahedronGeometry, MeshPhysicalMaterial>[] = [];
  private readonly outlines: LineSegments<EdgesGeometry, LineBasicMaterial>[] = [];
  private readonly scales = [.34, .40, .31, .35, .38, .33, .40];
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly projected = new Vector3();
  private readonly hits: Intersection<Object3D>[] = [];
  private readonly hoverScales = new Float32Array(7).fill(1);
  private labelActive = -1;
  active = -1;

  constructor() {
    for (let i = 0; i < 7; i++) {
      const geometry = new OctahedronGeometry(1, 0);
      const attr = geometry.getAttribute('position');
      for (let j = 0; j < attr.count; j++) {
        const x = attr.getX(j), y = attr.getY(j), z = attr.getZ(j);
        const distort = 1 + .12 * Math.sin(x * 7 + y * 5 + z * 3 + i);
        attr.setXYZ(j, x * distort * .85 + Math.max(y, 0) * .15, y * distort * (1.6 + i % 3 * .2), z * distort * .71);
      }
      geometry.computeVertexNormals();
      const material = new MeshPhysicalMaterial({
        color: 0x4b5054, metalness: .65, roughness: .045, transmission: .78,
        thickness: .7, ior: 1.48, transparent: true, opacity: 0,
        envMapIntensity: 1.35, clearcoat: 1, clearcoatRoughness: .04,
        flatShading: true, depthWrite: false,
      });
      const mesh = new Mesh(geometry, material);
      mesh.rotation.set(.2 + i * .29, i * .7, -.4 + i * .16);
      mesh.userData.index = i;
      const edge = new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({ color: 0xb5bdc1, transparent: true, opacity: 0 }));
      mesh.add(edge);
      this.meshes.push(mesh);
      this.outlines.push(edge);
      this.object.add(mesh);
    }
  }

  setActive(index: number): void { this.labelActive = index; }

  update(progress: number, time: number, dt: number, reduced: boolean, mobile: boolean, simple: boolean, camera: Camera, px: number, py: number, pointerActive: boolean): void {
    const appear = smooth(...timeline.crystals, progress);
    const leave = smooth(...timeline.crystalExit, progress);
    const alpha = appear * (1 - leave);
    const interactive = progress >= timeline.crystalInteractive[0] && progress < timeline.crystalInteractive[1];
    this.object.visible = alpha > .001;
    const compactLandscape = mobile && innerWidth > innerHeight && innerHeight <= 550;
    const layout = mobile ? PORTRAIT : DESKTOP;
    const halfHeight = camera.position.z * Math.tan(21 * Math.PI / 180);
    // Reserve the label's lower half, 24px safe space and a little idle-motion room.
    const bottomReserve = (innerWidth <= 700 ? 94 : 120) * halfHeight * 2 / innerHeight;
    const verticalScale = mobile ? Math.min(1, (halfHeight - Math.max(1.02, bottomReserve)) / 4.7) : 1;
    const idle = reduced ? 0 : time;
    for (let i = 0; i < 7; i++) {
      const mesh = this.meshes[i];
      const position = layout[i];
      const expansion = reduced ? 1 : 1 + (1 - appear) * .3 + leave * .45;
      mesh.position.set(position[0] * expansion, position[1] * verticalScale * expansion + (reduced ? 0 : Math.sin(time * .28 + i * 1.4) * .055), position[2]);
      if (compactLandscape) {
        const row = Math.floor(i / 2);
        const firstRow = Math.max(95, innerHeight * .28);
        const pixelY = i === 6 ? innerHeight - 68 : firstRow + row * (innerHeight - 88 - firstRow) / 2;
        const ndcX = i === 6 ? 0 : (i % 2 ? .68 : -.68);
        const depthScale = (camera.position.z - position[2]) / camera.position.z;
        mesh.position.set(ndcX * halfHeight * innerWidth / innerHeight * depthScale * expansion,
          (1 - pixelY / innerHeight * 2) * halfHeight * depthScale * expansion, position[2]);
      }
      mesh.rotation.set(.2 + i * .29 + idle * .025, i * .7 + idle * (.024 + i * .002), -.4 + i * .16 + Math.sin(idle * .15 + i) * .05);
      this.hoverScales[i] += ((this.active === i ? 1.085 : 1) - this.hoverScales[i]) * (1 - Math.exp(-10 * dt));
      mesh.scale.setScalar(this.scales[i] * (compactLandscape ? .68 : mobile ? .85 : 1) * this.hoverScales[i]);
      mesh.material.opacity = alpha * .91;
      const transmission = simple ? 0 : .78;
      if ((mesh.material.transmission === 0) !== (transmission === 0)) mesh.material.needsUpdate = true;
      mesh.material.transmission = transmission;
      mesh.material.emissive.setScalar(.002 + (this.hoverScales[i] - 1) / .085 * .045);
      this.outlines[i].material.opacity = alpha * (.32 + (this.hoverScales[i] - 1) / .085 * .4);
      mesh.updateMatrixWorld();
      this.projected.copy(mesh.position).project(camera);
      this.points[i].x = (this.projected.x * .5 + .5) * innerWidth;
      this.points[i].y = (-this.projected.y * .5 + .5) * innerHeight;
      this.points[i].visible = interactive && this.projected.z < 1;
    }
    this.active = interactive ? this.labelActive : -1;
    if (interactive && this.labelActive < 0 && pointerActive) {
      this.pointer.set(px, py);
      this.raycaster.setFromCamera(this.pointer, camera);
      this.hits.length = 0;
      this.raycaster.intersectObjects(this.meshes, false, this.hits);
      if (this.hits.length) this.active = this.hits[0].object.userData.index as number;
    }
    if (this.active >= 0) this.hoverPosition.copy(this.meshes[this.active].position);
  }

  dispose(): void {
    for (let i = 0; i < 7; i++) {
      this.meshes[i].geometry.dispose(); this.meshes[i].material.dispose();
      this.outlines[i].geometry.dispose(); this.outlines[i].material.dispose();
    }
  }
}
