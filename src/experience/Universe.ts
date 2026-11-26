import { AmbientLight, DirectionalLight, PMREMGenerator, Scene, Vector2, Vector3, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { QualityManager } from '../config/quality';
import { smooth, timeline } from '../config/timeline';
import { CameraRig } from './CameraRig';
import { CrystalConstellation } from './CrystalConstellation';
import { GlassReveal } from './GlassReveal';
import { ParticleUniverse } from './particles/ParticleUniverse';
import { Earth } from './earth/Earth';
import { StarTitle } from './star/StarTitle';
import { GpuTimer } from '../performance/GpuTimer';
import { AmbientStars } from './AmbientStars';

export class Universe {
  readonly scene = new Scene();
  readonly rig = new CameraRig();
  readonly crystals = new CrystalConstellation();
  readonly particles: ParticleUniverse;
  readonly earth: Earth;
  readonly star: StarTitle;
  readonly ambient: AmbientStars;
  private readonly glass = new GlassReveal();
  private readonly environment;
  private readonly touchQuery = matchMedia('(pointer: coarse)');
  readonly pointerPosition = new Vector3();
  readonly pointerVelocity = new Vector2();
  readonly pointerRadius = .74;
  readonly gpu?: GpuTimer;
  pointerStrength = 0;
  private pointerResponseVelocity = 0;
  private readonly pointerDirection = new Vector3();
  private readonly projectedPointer = new Vector3();

  constructor(readonly renderer: WebGLRenderer, readonly quality: QualityManager, logo: Float32Array, earth: Float32Array, debug = false) {
    this.particles = new ParticleUniverse(logo, earth, quality.settings.count);
    this.particles.setCrystalMatrices(this.crystals.meshes.map(mesh => mesh.matrixWorld));
    this.scene.add(this.particles.object, this.crystals.object);
    this.earth = new Earth(this.scene);
    this.star = new StarTitle(this.scene);
    this.ambient = new AmbientStars(this.scene);
    if (debug) this.gpu = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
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
    this.star.setCount(q.count);
  }

  update(progress: number, time: number, dt: number, x: number, y: number, pointerActive: boolean, reduced: boolean, openness: number, velocityX = 0, velocityY = 0, overLink = false, formation = 1): void {
    const mobile = innerWidth < 800 || this.touchQuery.matches;
    const q = this.quality.settings;
    this.rig.update(x, y, reduced, mobile);
    // Keep the field in world space; both Points shaders project it with their own view transform.
    const planeDepth = 2.1 * (1 - smooth(...timeline.galaxy, progress));
    this.projectedPointer.set(x, y, .5).unproject(this.rig.camera);
    this.pointerDirection.copy(this.projectedPointer).sub(this.rig.camera.position).normalize();
    const distance = (planeDepth - this.rig.camera.position.z) / this.pointerDirection.z;
    this.pointerPosition.copy(this.rig.camera.position).addScaledVector(this.pointerDirection, distance);
    this.pointerVelocity.set(velocityX, velocityY);
    this.crystals.update(progress, time, dt, reduced, mobile, q.simpleCrystals, this.rig.camera, x, y, pointerActive);
    const hero = smooth(...timeline.starFormation, progress) * (1 - smooth(...timeline.starExit, progress));
    const logoState = smooth(...timeline.logo, progress);
    const gate = !mobile && !reduced && pointerActive && !overLink && this.crystals.active < 0;
    const sceneStrength = .42 + .58 * smooth(...timeline.galaxy, progress);
    const field = gate ? sceneStrength * (1 - hero * .35) * (1 - logoState * .91) * (1 - smooth(.875, .905, progress)) : 0;
    // Exact critically damped spring: inertial onset/recovery, stable across frame rates.
    const omega = 13;
    const remaining = this.pointerStrength - field;
    const correction = (this.pointerResponseVelocity + omega * remaining) * dt;
    const decay = Math.exp(-omega * dt);
    this.pointerStrength = field + (remaining + correction) * decay;
    this.pointerResponseVelocity = (this.pointerResponseVelocity - omega * correction) * decay;
    // Accessibility modes and link interaction suppress the field immediately.
    if (mobile || reduced || overLink || this.crystals.active >= 0) {
      this.pointerStrength = 0;
      this.pointerResponseVelocity = 0;
    }
    this.particles.object.scale.setScalar(mobile ? 1 - .24 * smooth(.65, .715, progress) : 1);
    this.particles.update(progress, time, reduced, mobile, q.dpr, formation);
    this.particles.object.visible = formation > .001;
    this.particles.setShimmer(q.shimmer);
    this.particles.setPointer(this.pointerPosition, this.pointerStrength, this.pointerRadius, this.pointerVelocity);
    this.particles.setActiveCrystal(this.crystals.active);
    this.earth.update(progress, time, reduced, mobile, formation);
    this.star.update(progress, time, reduced, mobile);
    this.star.setShimmer(q.shimmer);
    this.star.interact(x, y, pointerActive && !overLink, this.rig.camera, dt, reduced, mobile);
    this.star.setPointer(this.pointerPosition, this.pointerStrength * .8, this.pointerRadius, this.pointerVelocity);
    this.ambient.update(time, reduced, mobile, q.dpr, q.count, q.shimmer, smooth(...timeline.footer, progress), this.pointerPosition, this.pointerStrength, this.pointerVelocity);
    this.particles.setHover(this.crystals.hoverPosition, this.crystals.active >= 0 ? .06 : 0);
    const open = reduced ? 1 : openness;
    this.gpu?.begin();
    this.glass.render(this.renderer, this.scene, this.rig.camera, open, !q.glass || mobile);
    this.gpu?.end();
  }

  dispose(): void {
    this.particles.dispose(); this.earth.dispose(); this.star.dispose(); this.ambient.dispose();
    this.crystals.dispose(); this.glass.dispose(); this.environment.dispose();
    this.gpu?.dispose();
    this.scene.clear(); this.renderer.dispose();
  }
}
