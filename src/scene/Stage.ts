import {
  AmbientLight,
  DirectionalLight,
  PMREMGenerator,
  Scene,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { QualityManager } from '../config/quality';
import { bell, smoother, timeline } from '../config/timeline';
import { CameraDirector } from '../director/CameraDirector';
import { GpuTimer } from '../performance/GpuTimer';
import { ClassicalTemple, type TempleEnvironmentTextures } from './ClassicalTemple';
import { AxisEmblem3D } from './AxisEmblem3D';
import { SeraphSculpture } from './SeraphSculpture';
import { DavidStage } from './DavidStage';
import { EclipseHands } from './EclipseHands';
import { CosmicParticles } from './CosmicParticles';
import { StarfieldGallery } from './StarfieldGallery';
import { ConstellationStage } from './ConstellationStage';
import { PostPipeline } from './PostPipeline';

export interface StageAssets {
  temple: TempleEnvironmentTextures;
  davidGeometry: BufferGeometry;
  davidNormal: Texture;
  davidAo: Texture;
  seraphGeometry: BufferGeometry;
  seraphAlbedo: Texture;
  seraphNormal: Texture;
  seraphRoughness: Texture;
  adamLeft: Texture;
  adamRight: Texture;
  gallery: Texture[];
  davidParticles: Float32Array;
  handsParticles: Float32Array;
}

/**
 * AXIS-STAR V2.2 无界互动电影舞台：
 * - 两段式加载揭幕同步 3D 升腾推镜与灯光点亮
 * - 第一、二幕支持 360° 自由拖曳相机公转环视两尊真 3D 雕塑
 * - 胜利女神 -> 大卫真 3D 粒子旋涡形变 + 巴洛克黄金时刻穿云绕飞
 */
export class Stage {
  readonly scene = new Scene();
  readonly cameraDirector = new CameraDirector();
  readonly temple: ClassicalTemple;
  readonly emblem: AxisEmblem3D;
  readonly seraph: SeraphSculpture;
  readonly david: DavidStage;
  readonly hands: EclipseHands;
  readonly particles: CosmicParticles;
  readonly gallery: StarfieldGallery;
  readonly constellation: ConstellationStage;
  readonly post: PostPipeline;
  readonly gpu?: GpuTimer;

  private readonly envTarget;
  private readonly keyLight: DirectionalLight;
  private readonly fillLight: DirectionalLight;
  private readonly rimLight: DirectionalLight;
  private readonly ambientLight: AmbientLight;

  pointerStrength = 0;
  private pointerSpringVel = 0;
  private readonly pointerWorld = new Vector3();
  private readonly pointerDir = new Vector3();
  private readonly pointerProj = new Vector3();
  private readonly pointerVel = new Vector2();

  constructor(
    readonly renderer: WebGLRenderer,
    readonly quality: QualityManager,
    assets: StageAssets,
    debug = false,
  ) {
    const envScene = new RoomEnvironment();
    const pmrem = new PMREMGenerator(renderer);
    this.envTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.22;
    envScene.dispose();
    pmrem.dispose();

    // 卡拉瓦乔式低环境光人文雕塑明暗布光：压低环境散射、强调高侧主光雕琢与暖金轮廓逆光
    this.ambientLight = new AmbientLight(0xe8d4b8, 0.13);
    this.keyLight = new DirectionalLight(0xffe9c7, 1.62);
    this.keyLight.position.set(-5.2, 5.6, 4.2);
    this.fillLight = new DirectionalLight(0xbecae0, 0.26);
    this.fillLight.position.set(5.4, 1.0, 2.6);
    this.rimLight = new DirectionalLight(0xffc366, 1.72);
    this.rimLight.position.set(2.4, 4.6, -5.2);
    this.scene.add(this.ambientLight, this.keyLight, this.fillLight, this.rimLight);

    this.temple = new ClassicalTemple(assets.temple);
    this.emblem = new AxisEmblem3D();
    this.seraph = new SeraphSculpture(
      assets.seraphGeometry,
      assets.seraphAlbedo,
      assets.seraphNormal,
      assets.seraphRoughness,
    );
    this.david = new DavidStage(assets.davidGeometry, assets.davidNormal, assets.davidAo);
    this.hands = new EclipseHands(assets.adamLeft, assets.adamRight);
    this.particles = new CosmicParticles(
      assets.seraphGeometry,
      assets.davidParticles,
      assets.handsParticles,
      quality.settings.particleCount,
    );
    this.gallery = new StarfieldGallery(assets.gallery);
    this.constellation = new ConstellationStage();

    this.scene.add(
      this.temple.backdrop,
      this.temple.group,
      this.emblem.group,
      this.seraph.group,
      this.david.group,
      this.hands.group,
      this.particles.object,
      this.gallery.group,
      this.constellation.group,
    );

    this.post = new PostPipeline(renderer, this.scene, this.cameraDirector.camera);
    if (debug) {
      this.gpu = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
    }
    this.resize();
  }

  resize(): void {
    const q = this.quality.settings;
    this.renderer.setPixelRatio(q.dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.cameraDirector.resize();
    this.post.resize(window.innerWidth, window.innerHeight);
    this.particles.setCount(q.particleCount);
  }

  focusGallery(index: number): void {
    const target = this.gallery.setFocused(index);
    this.cameraDirector.setFocusTarget(target);
  }

  setHoveredLink(index: number): void {
    const [bx, by] = this.constellation.setHoveredLink(index);
    this.cameraDirector.setLinkBias(bx, by);
  }

  hitTestGallery(ndcX: number, ndcY: number): number {
    return this.gallery.hitTest(ndcX, ndcY, this.cameraDirector.camera);
  }

  update(
    progress: number,
    time: number,
    dt: number,
    scrollVelocity: number,
    pointerX: number,
    pointerY: number,
    pointerVelX: number,
    pointerVelY: number,
    pointerActive: boolean,
    overDom: boolean,
    reducedMotion: boolean,
    revealProgress = 1,
  ): void {
    const q = this.quality.settings;
    const cam = this.cameraDirector.camera;

    this.cameraDirector.update(
      progress,
      dt,
      pointerX,
      pointerY,
      scrollVelocity,
      reducedMotion,
      q.mobile,
      revealProgress,
    );

    // 压暗环境光与补光，用高对比度卡拉瓦乔侧光+暖金轮廓逆光雕琢大理石人文质感
    const revealLight = 0.30 + 0.70 * smoother(0.0, 1.0, revealProgress);
    const eclipse = smoother(timeline.eclipse[0], timeline.eclipse[1], progress);
    const davidStageWeight = bell(0.22, 0.28, 0.42, 0.50, progress);
    const morphWave = bell(0.165, 0.218, 0.245, 0.288, progress);

    this.keyLight.intensity = (1.62 - davidStageWeight * 0.16) * (1 - eclipse * 0.72) * revealLight;
    this.keyLight.position.set(
      -5.2 + (reducedMotion ? 0 : pointerX * 1.4) - davidStageWeight * 1.5,
      5.6 + (reducedMotion ? 0 : pointerY * 0.8) + davidStageWeight * 0.6,
      4.2 - davidStageWeight * 1.2,
    );
    this.fillLight.intensity = (0.26 - davidStageWeight * 0.08) * (1 - eclipse * 0.75) * revealLight;
    this.rimLight.intensity = 1.72 + (1 - revealLight) * 1.0 + davidStageWeight * 0.35 + morphWave * 0.65 + eclipse * 1.45;
    this.ambientLight.intensity = (0.13 - davidStageWeight * 0.04) * (1 - eclipse * 0.75) * revealLight;
    this.scene.environmentIntensity = (0.22 - davidStageWeight * 0.06) * (1 - eclipse * 0.55) * revealLight;

    // 计算黑洞指针引力场世界坐标
    this.pointerProj.set(pointerX, pointerY, 0.5).unproject(cam);
    this.pointerDir.copy(this.pointerProj).sub(cam.position).normalize();
    this.pointerWorld.copy(cam.position).addScaledVector(this.pointerDir, 8.5);
    this.pointerVel.set(pointerVelX, pointerVelY);

    // 更新五幕子系统
    this.temple.update(cam, progress, time, pointerX, pointerY, reducedMotion, q.mobile, q.cloudQuality, q.postProcessing);
    this.emblem.update(progress, time, reducedMotion, q.mobile, revealProgress);
    this.seraph.update(progress, time, pointerX, reducedMotion, q.mobile, revealProgress);
    this.david.update(progress, time, reducedMotion, q.mobile);
    this.hands.update(progress, time, pointerX, pointerY, reducedMotion, q.mobile);
    this.gallery.update(
      progress,
      time,
      dt,
      scrollVelocity,
      cam,
      pointerX,
      pointerY,
      pointerActive,
      overDom,
      reducedMotion,
      q.mobile,
    );
    this.constellation.update(progress, time, dt, q.dpr, reducedMotion);

    const cosmosReady = smoother(0.58, 0.65, progress);
    const gate = !q.mobile && !reducedMotion && pointerActive && !overDom
      && this.gallery.hoveredIndex < 0 && this.gallery.focusedIndex < 0;
    const desiredStrength = gate ? cosmosReady * 0.92 : 0;

    const omega = 12;
    const rem = this.pointerStrength - desiredStrength;
    const corr = (this.pointerSpringVel + omega * rem) * dt;
    const decay = Math.exp(-omega * dt);
    this.pointerStrength = desiredStrength + (rem + corr) * decay;
    this.pointerSpringVel = (this.pointerSpringVel - omega * corr) * decay;
    if (!gate && this.pointerStrength < 0.002) {
      this.pointerStrength = 0;
      this.pointerSpringVel = 0;
    }

    this.particles.update(
      progress,
      time,
      q.dpr,
      q.mobile,
      reducedMotion,
      scrollVelocity,
      this.david.currentX,
      this.pointerWorld,
      this.pointerStrength,
      this.pointerVel,
    );

    const sparkBurst = Math.max(
      bell(0.495, 0.545, 0.562, 0.625, progress),
      morphWave * 0.35,
    );
    this.gpu?.begin();
    this.post.render(this.renderer, this.scene, cam, q.postProcessing, q.bloom, eclipse, sparkBurst, scrollVelocity);
    this.gpu?.end();
  }

  dispose(): void {
    this.temple.dispose();
    this.emblem.dispose();
    this.seraph.dispose();
    this.david.dispose();
    this.hands.dispose();
    this.particles.dispose();
    this.gallery.dispose();
    this.constellation.dispose();
    this.post.dispose();
    this.envTarget.dispose();
    this.gpu?.dispose();
    this.scene.clear();
    this.renderer.dispose();
  }
}
