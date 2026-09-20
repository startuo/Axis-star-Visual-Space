import { AmbientLight, DirectionalLight, PMREMGenerator, Scene, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { QualityManager } from '../config/quality';
import { smooth } from '../config/timeline';
import { CameraRig } from './CameraRig';
import { CrystalConstellation } from './CrystalConstellation';
import { GlassReveal } from './GlassReveal';
import { ParticleUniverse } from './particles/ParticleUniverse';
import { Earth } from './earth/Earth';
import { StarTitle } from './star/StarTitle';

export class Universe {
  readonly scene = new Scene();
  readonly rig = new CameraRig();
  readonly crystals = new CrystalConstellation();
  readonly particles: ParticleUniverse;
  readonly earth: Earth;
  readonly star: StarTitle;
  private readonly glass = new GlassReveal();
  private readonly environment;
  private readonly touchQuery = matchMedia('(pointer: coarse)');

  constructor(readonly renderer: WebGLRenderer, readonly quality: QualityManager, logo: Float32Array, earth: Float32Array) {
    this.particles = new ParticleUniverse(logo, earth, quality.settings.count);
    this.particles.setCrystalMatrices(this.crystals.meshes.map(mesh => mesh.matrixWorld));
    this.scene.add(this.particles.object, this.crystals.object);
    this.earth = new Earth(this.scene);
    this.star = new StarTitle(this.scene);
    const environmentScene = new RoomEnvironment();
    const pmrem = new PMREMGenerator(renderer);
    this.environment = pmrem.fromScene(environmentScene, .025);
    this.scene.environment = this.environment.texture;
    environmentScene.dispose();
    pmrem.dispose();
    this.scene.add(new AmbientLight(0xffffff, .7));
    const key = new DirectionalLight(0xffffff, 3.2);
    key.position.set(-4, 5, 5);
    const fill = new DirectionalLight(0xe3e7ea, 1.9);
    fill.position.set(5, -1, 2);
    this.scene.add(key, fill);
    this.resize();
  }

  resize(): void {
    const q = this.quality.settings;
    this.renderer.setPixelRatio(q.dpr);
    this.renderer.setSize(innerWidth, innerHeight);
    this.rig.resize();
    this.glass.resize(innerWidth, innerHeight, Math.min(q.dpr, 1.25));
    this.particles.setCount(q.count);
  }

  update(progress: number, time: number, dt: number, x: number, y: number, pointerActive: boolean, reduced: boolean, entrance: number): void {
    const mobile = innerWidth < 800 || this.touchQuery.matches;
    const q = this.quality.settings;
    this.rig.update(x, y, reduced, mobile);
    this.particles.update(progress, time, reduced, mobile, q.dpr);
    this.particles.setShimmer(q.shimmer);
    this.earth.update(progress, time, reduced, mobile);
    this.star.update(progress, time, reduced, mobile);
    // Portrait crystal positions use the vertical negative space around a smaller symbol.
    this.particles.object.scale.setScalar(mobile ? 1 - .24 * smooth(.73, .80, progress) : 1);
    this.crystals.update(progress, time, dt, reduced, mobile, q.simpleCrystals, this.rig.camera, x, y, pointerActive);
    this.particles.setHover(this.crystals.hoverPosition, this.crystals.active >= 0 ? .06 : 0);
    const open = reduced ? 1 : Math.min(smooth(0, 1.65, entrance), .72 + .28 * smooth(0, .037, progress));
    this.glass.render(this.renderer, this.scene, this.rig.camera, open, !q.glass || mobile);
  }

  dispose(): void {
    this.particles.dispose(); this.earth.dispose(); this.star.dispose();
    this.crystals.dispose(); this.glass.dispose(); this.environment.dispose();
    this.scene.clear(); this.renderer.dispose();
  }
}
