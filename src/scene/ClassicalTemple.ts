import {
  AdditiveBlending,
  DataTexture,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  Texture,
  UnsignedByteType,
  Vector2,
  type PerspectiveCamera,
} from 'three';
import { bell, smooth, smoother, timeline } from '../config/timeline';
import cloudsFrag from './shaders/clouds.frag.glsl?raw';

const PASSTHROUGH_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GODRAYS_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    // 模拟罗马万神殿穹顶天窗斜射入暗殿的温暖金色体积丁达尔光束
    vec2 p = vUv;
    float diag = (p.x - 0.52) * 0.78 - (p.y - 0.95) * 0.42;
    float ray1 = pow(max(0.0, sin(diag * 12.0 + uTime * 0.12) * 0.5 + 0.5), 4.0);
    float ray2 = pow(max(0.0, sin(diag * 23.0 - uTime * 0.08 + 1.4) * 0.5 + 0.5), 6.0);
    float beam = (ray1 * 0.65 + ray2 * 0.35);
    float radial = smoothstep(0.02, 0.52, p.y) * smoothstep(0.95, 0.12, length(p - vec2(0.52, 0.92)));
    float a = beam * radial * uOpacity * 0.22;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(0.96, 0.78, 0.46), a);
  }
`;

const VITRUVIAN_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uLinearize;
  varying vec2 vUv;
  void main() {
    vec3 tex = texture2D(uMap, vUv).rgb;
    float lum = dot(tex, vec3(0.299, 0.587, 0.114));
    // 严格只提取深色钢笔墨线，零纸底微雾
    float ink = smoothstep(0.56, 0.20, lum);
    vec2 d = (vUv - 0.5) * 2.0;
    float feather = smoothstep(0.86, 0.34, length(d));
    float a = ink * feather * uOpacity;
    if (a < 0.004) discard;
    vec3 col = vec3(0.86, 0.70, 0.44);
    col = mix(col, pow(col, vec3(2.2)), uLinearize);
    gl_FragColor = vec4(col, a);
  }
`;

const BAROQUE_CLOUD_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uWarmLift;
  uniform float uLinearize;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.01) discard;
    // 将亮白巴洛克油画云重调色为卡拉瓦乔暗调油画包浆云海：深褐云底 + 暖琥珀烛光云巅
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    vec3 shadowCol = vec3(0.095, 0.074, 0.056);
    vec3 midCol = vec3(0.275, 0.215, 0.155);
    vec3 crestCol = vec3(0.54, 0.43, 0.30) * uWarmLift;
    vec3 glazed = mix(shadowCol, midCol, smoothstep(0.22, 0.68, lum));
    glazed = mix(glazed, crestCol, smoothstep(0.68, 0.98, lum));
    glazed = mix(glazed, pow(max(glazed, vec3(0.0)), vec3(2.2)), uLinearize);
    gl_FragColor = vec4(glazed, tex.a * uOpacity);
  }
`;

export interface TempleEnvironmentTextures {
  paper: Texture;
  baroqueCloud: Texture;
  classicalPiranesi: Texture;
  classicalLouvre: Texture;
  classicalPantheon?: Texture;
  frescoVitruvian: Texture;
  frescoCellarius?: Texture;
}

interface CloudLayerSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  baseOpacity: number;
  warmLift: number;
  flipX?: boolean;
  speed: number;
}

const CLOUD_LAYERS: readonly CloudLayerSpec[] = [
  // 远中景暗调油画巴洛克云峰（深棕云影托举雕塑，保留宏大纵深层次）
  { x: -4.2, y: -1.35, z: -5.2, w: 7.8, h: 5.5, baseOpacity: 0.78, warmLift: 1.05, flipX: false, speed: 0.07 },
  { x: 4.5, y: -1.22, z: -5.9, w: 8.2, h: 5.8, baseOpacity: 0.74, warmLift: 1.00, flipX: true, speed: -0.06 },
  { x: 0.30, y: -2.75, z: -2.8, w: 9.8, h: 4.8, baseOpacity: 0.84, warmLift: 0.92, flipX: false, speed: 0.05 },
  // 前景深暗云纱（大卫 140° 绕飞与粒子穿云时掠过镜头底角）
  { x: -3.5, y: -2.15, z: 2.35, w: 5.2, h: 3.1, baseOpacity: 0.42, warmLift: 0.74, flipX: true, speed: 0.11 },
  { x: 3.8, y: -1.98, z: 2.55, w: 5.4, h: 3.2, baseOpacity: 0.38, warmLift: 0.72, flipX: false, speed: -0.09 },
];

/**
 * V2.3 五层暗调人文古典博物馆神殿：
 * - Layer 1: 皮拉内西《万神殿内景》巨柱穹顶 + 卢浮宫大画廊油画包浆 -> 帕尼尼万神殿藻井 + 1660 鎏金星图
 * - Layer 2: 达·芬奇《维特鲁威人》古典金笔手稿 3D 空间浮影
 * - Layer 3-5: 5 层卡拉瓦乔暗调油画包浆巴洛克云海 + 万神殿天窗体积丁达尔光束
 */
export class ClassicalTemple {
  readonly group = new Group();
  readonly backdrop: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly cloudMeshes: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  private readonly vitruvianPlate: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly godRays: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly blankCelTexture: DataTexture;
  private readonly blankSkyTexture: DataTexture;

  constructor(textures: TempleEnvironmentTextures) {
    textures.paper.wrapS = RepeatWrapping;
    textures.paper.wrapT = RepeatWrapping;
    textures.paper.colorSpace = SRGBColorSpace;
    textures.baroqueCloud.colorSpace = SRGBColorSpace;
    textures.classicalPiranesi.colorSpace = SRGBColorSpace;
    textures.classicalLouvre.colorSpace = SRGBColorSpace;
    textures.frescoVitruvian.colorSpace = SRGBColorSpace;

    // 未加载完第二幕/深空贴图前的 1x1 占位纹理（零杂色闪烁）
    this.blankCelTexture = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat, UnsignedByteType);
    this.blankCelTexture.needsUpdate = true;
    this.blankSkyTexture = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat, UnsignedByteType);
    this.blankSkyTexture.needsUpdate = true;

    if (textures.classicalPantheon) textures.classicalPantheon.colorSpace = SRGBColorSpace;
    if (textures.frescoCellarius) textures.frescoCellarius.colorSpace = SRGBColorSpace;

    this.backdrop = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: PASSTHROUGH_VERT,
        fragmentShader: cloudsFrag,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uPaper: { value: textures.paper },
          uPiranesi: { value: textures.classicalPiranesi },
          uLouvre: { value: textures.classicalLouvre },
          uPantheon: { value: textures.classicalPantheon ?? textures.classicalPiranesi },
          uCellarius: { value: textures.frescoCellarius ?? this.blankCelTexture },
          uMilkyWay: { value: this.blankSkyTexture },
          uTime: { value: 0 },
          uEclipse: { value: 0 },
          uCosmosProgress: { value: 0 },
          uDavidBlend: { value: 0 },
          uMorphAmber: { value: 0 },
          uLinearize: { value: 1 },
          uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
          uPointer: { value: new Vector2() },
          uCloudSteps: { value: 5 },
        },
      }),
    );
    this.backdrop.renderOrder = -100;
    this.backdrop.frustumCulled = false;

    // 达·芬奇《维特鲁威人》金笔手稿浮影
    this.vitruvianPlate = new Mesh(
      new PlaneGeometry(4.4, 5.9),
      new ShaderMaterial({
        vertexShader: PASSTHROUGH_VERT,
        fragmentShader: VITRUVIAN_FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: {
          uMap: { value: textures.frescoVitruvian },
          uOpacity: { value: 0.24 },
          uLinearize: { value: 1 },
        },
      }),
    );
    this.vitruvianPlate.position.set(-2.95, 0.38, -4.8);
    this.vitruvianPlate.rotation.y = 0.22;
    this.vitruvianPlate.renderOrder = -12;
    this.group.add(this.vitruvianPlate);

    // 5 层暗调油画包浆巴洛克云海
    for (let i = 0; i < CLOUD_LAYERS.length; i++) {
      const spec = CLOUD_LAYERS[i];
      const geo = new PlaneGeometry(spec.w, spec.h);
      const mat = new ShaderMaterial({
        vertexShader: PASSTHROUGH_VERT,
        fragmentShader: BAROQUE_CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          uMap: { value: textures.baroqueCloud },
          uOpacity: { value: spec.baseOpacity },
          uWarmLift: { value: spec.warmLift },
          uLinearize: { value: 1 },
        },
      });
      const mesh = new Mesh(geo, mat);
      mesh.position.set(spec.x, spec.y, spec.z);
      if (spec.flipX) mesh.scale.x = -1;
      mesh.renderOrder = spec.z > 0 ? 7 : -6 + i;
      this.cloudMeshes.push(mesh);
      this.group.add(mesh);
    }

    // 万神殿天窗暖金体积光束
    this.godRays = new Mesh(
      new PlaneGeometry(12.5, 9.6),
      new ShaderMaterial({
        vertexShader: PASSTHROUGH_VERT,
        fragmentShader: GODRAYS_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1 },
        },
      }),
    );
    this.godRays.position.set(0.15, 0.65, -2.5);
    this.godRays.renderOrder = 5;
    this.group.add(this.godRays);
  }

  update(
    camera: PerspectiveCamera,
    progress: number,
    time: number,
    pointerX: number,
    pointerY: number,
    reducedMotion: boolean,
    mobile: boolean,
    cloudSteps: number,
    postProcessing = true,
  ): void {
    const backDist = 66;
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * backDist;
    const halfW = halfH * camera.aspect;
    this.backdrop.position.copy(camera.position);
    this.backdrop.quaternion.copy(camera.quaternion);
    this.backdrop.translateZ(-backDist);
    this.backdrop.scale.set(halfW * 2.1, halfH * 2.1, 1);

    const eclipse = smoother(timeline.eclipse[0], timeline.eclipse[1], progress);
    const cosmosProgress = smoother(0.56, 1.0, progress);
    const davidBlend = smoother(0.19, 0.28, progress);
    const morphAmber = bell(0.165, 0.215, 0.245, 0.288, progress);
    const lin = postProcessing ? 1 : 0;
    const bu = this.backdrop.material.uniforms;
    bu.uTime.value = reducedMotion ? 0 : time;
    bu.uEclipse.value = eclipse;
    bu.uCosmosProgress.value = cosmosProgress;
    bu.uDavidBlend.value = davidBlend;
    bu.uMorphAmber.value = morphAmber;
    bu.uLinearize.value = lin;
    bu.uAspect.value = camera.aspect;
    bu.uPointer.value.set(pointerX, pointerY);
    bu.uCloudSteps.value = cloudSteps;

    const dayVisibility = 1 - smooth(timeline.eclipse[0] - 0.03, timeline.eclipse[0] + 0.07, progress);
    this.group.visible = dayVisibility > 0.005;
    if (!this.group.visible) return;

    const t = reducedMotion ? 0 : time;
    this.vitruvianPlate.material.uniforms.uOpacity.value = dayVisibility * (1 - davidBlend * 0.72) * (mobile ? 0.14 : 0.24);
    this.vitruvianPlate.material.uniforms.uLinearize.value = lin;
    this.vitruvianPlate.position.x = -2.95 + Math.sin(t * 0.15) * 0.08;

    for (let i = 0; i < this.cloudMeshes.length; i++) {
      const spec = CLOUD_LAYERS[i];
      const mesh = this.cloudMeshes[i];
      const sweepBoost = spec.z > 0 ? morphAmber * (spec.speed > 0 ? 1.15 : -1.15) : 0;
      const driftX = Math.sin(t * 0.14 + i * 1.7) * 0.35 + spec.speed * (progress * 4.5) + sweepBoost;
      const driftY = Math.cos(t * 0.11 + i * 2.1) * 0.10;
      mesh.position.set(spec.x * (mobile ? 0.62 : 1) + driftX, spec.y + driftY, spec.z);
      mesh.lookAt(camera.position.x * 0.35, spec.y, camera.position.z + 6.0);
      mesh.material.uniforms.uOpacity.value = spec.baseOpacity * dayVisibility * (mobile && spec.z > 0 ? 0.55 : 1) * (1 - morphAmber * 0.24);
      mesh.material.uniforms.uLinearize.value = lin;
    }

    this.godRays.material.uniforms.uTime.value = t;
    this.godRays.material.uniforms.uOpacity.value = dayVisibility;
    this.godRays.lookAt(camera.position);
  }

  attachDeferred(pantheon?: Texture, cellarius?: Texture, milkyWay?: Texture): void {
    const u = this.backdrop.material.uniforms;
    if (pantheon) {
      pantheon.colorSpace = SRGBColorSpace;
      u.uPantheon.value = pantheon;
    }
    if (cellarius) {
      cellarius.colorSpace = SRGBColorSpace;
      u.uCellarius.value = cellarius;
    }
    if (milkyWay) {
      milkyWay.colorSpace = SRGBColorSpace;
      u.uMilkyWay.value = milkyWay;
    }
  }

  dispose(): void {
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    this.vitruvianPlate.geometry.dispose();
    this.vitruvianPlate.material.dispose();
    for (const m of this.cloudMeshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.godRays.geometry.dispose();
    this.godRays.material.dispose();
    this.blankCelTexture.dispose();
    this.blankSkyTexture.dispose();
  }
}
