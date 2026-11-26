import { HalfFloatType, Vector2, type Camera, type Scene, type WebGLRenderer } from 'three';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  VignetteEffect,
} from 'postprocessing';

/**
 * 基于 pmndrs/postprocessing 的单次合并后期管线：
 * - Selective Bloom：白昼强度为 0（保证宣纸与雕塑锐利不泛灰），日蚀与深空平滑点亮鎏金日冕与星辉
 * - Chromatic Aberration：仅在滚动高速滑动或日蚀爆发瞬间产生极细微光学色散
 * - Film Grain + Soft Vignette：极克制的电影胶片颗粒感
 */
export class PostPipeline {
  private readonly composer: EffectComposer;
  private readonly bloom: BloomEffect;
  private readonly chromatic: ChromaticAberrationEffect;
  private readonly vignette: VignetteEffect;
  private readonly offset = new Vector2(0, 0);

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    this.composer = new EffectComposer(renderer, {
      frameBufferType: HalfFloatType,
      multisampling: 0,
    });
    const renderPass = new RenderPass(scene, camera);

    this.bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 0.96,
      luminanceSmoothing: 0.24,
      intensity: 0.0,
      radius: 0.68,
    });

    this.chromatic = new ChromaticAberrationEffect({
      offset: this.offset,
      radialModulation: true,
      modulationOffset: 0.35,
    });

    const noise = new NoiseEffect({
      blendFunction: BlendFunction.OVERLAY,
    });
    noise.blendMode.opacity.value = 0.024;

    this.vignette = new VignetteEffect({
      eskil: false,
      offset: 0.34,
      darkness: 0.28,
    });

    const effectPass = new EffectPass(camera, this.bloom, this.chromatic, noise, this.vignette);
    this.composer.addPass(renderPass);
    this.composer.addPass(effectPass);
  }

  resize(width: number, height: number): void {
    this.composer.setSize(width, height, false);
  }

  render(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    enabled: boolean,
    bloomEnabled: boolean,
    eclipse: number,
    sparkBurst: number,
    scrollVelocity: number,
  ): void {
    if (!enabled) {
      renderer.render(scene, camera);
      return;
    }

    // 白昼完全压住 Bloom，进入日蚀和星空平滑释放电影辉光
    const targetBloom = bloomEnabled ? (eclipse * 0.58 + sparkBurst * 0.52) : 0;
    this.bloom.intensity = targetBloom;

    // 色散只在日蚀爆发与高速滑过星海时微现，静止时归零保锐度
    const caAmount = Math.min(0.0028, sparkBurst * 0.0018 + Math.abs(scrollVelocity) * 0.00055 * eclipse);
    this.offset.set(caAmount, caAmount * 0.55);

    this.vignette.darkness = 0.22 + eclipse * 0.28;
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
  }
}
