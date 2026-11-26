import { Color, MeshPhysicalMaterial, type Texture } from 'three';

export interface MarbleUniforms {
  uDissolve: { value: number };
  uEclipse: { value: number };
  uTime: { value: number };
  uFade: { value: number };
}

export interface MarbleMaterialOptions {
  map?: Texture | null;
  normalMap?: Texture | null;
  aoMap?: Texture | null;
  aoMapIntensity?: number;
  roughnessMap?: Texture | null;
  color?: number;
  roughness?: number;
  normalScale?: number;
  dissolveHeightSpan?: number;
}

/**
 * 博物馆级卡拉拉大理石物理材质（带 onBeforeCompile 3D 表面日蚀鎏金逆光 + 逐层风化溶解 Shader）：
 * - 白昼：温润微透光大理石（sheen 次表面暖感 + 高精法线 + AO 缝隙阴影）
 * - 日蚀：转为深邃鎏金逆光雕塑，并按真实 3D 表面坐标从外廓/发顶向内逐层风化并燃起金尘燃烧边界
 */
export function createMarbleSculptureMaterial(opts: MarbleMaterialOptions): {
  material: MeshPhysicalMaterial;
  uniforms: MarbleUniforms;
} {
  const uniforms: MarbleUniforms = {
    uDissolve: { value: 0 },
    uEclipse: { value: 0 },
    uTime: { value: 0 },
    uFade: { value: 1 },
  };

  const material = new MeshPhysicalMaterial({
    color: new Color(opts.color ?? 0xeee8df),
    map: opts.map ?? null,
    normalMap: opts.normalMap ?? null,
    aoMap: opts.aoMap ?? null,
    aoMapIntensity: opts.aoMapIntensity ?? 0.85,
    roughnessMap: opts.roughnessMap ?? null,
    roughness: opts.roughness ?? 0.64,
    metalness: 0.02,
    clearcoat: 0.05,
    clearcoatRoughness: 0.62,
    sheen: 0.24,
    sheenRoughness: 0.78,
    sheenColor: new Color(0xf3e4ca),
    transparent: true,
    opacity: 1,
  });

  if (opts.normalScale !== undefined) {
    material.normalScale.set(opts.normalScale, opts.normalScale);
  }

  const heightSpan = (opts.dissolveHeightSpan ?? 3.4).toFixed(2);

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = uniforms.uDissolve;
    shader.uniforms.uEclipse = uniforms.uEclipse;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFade = uniforms.uFade;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vMarbleLocalPos;
         varying vec3 vMarbleViewNormal;
         varying vec3 vMarbleViewPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vMarbleLocalPos = position;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vMarbleViewPos = -mvPosition.xyz;
         vMarbleViewNormal = normalize(normalMatrix * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uDissolve;
         uniform float uEclipse;
         uniform float uTime;
         uniform float uFade;
         varying vec3 vMarbleLocalPos;
         varying vec3 vMarbleViewNormal;
         varying vec3 vMarbleViewPos;

         float mHash(vec3 p) {
           p = fract(p * 0.3183099 + 0.1);
           p *= 17.0;
           return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
         }
         float mNoise(vec3 x) {
           vec3 i = floor(x);
           vec3 f = fract(x);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(mix(mHash(i + vec3(0,0,0)), mHash(i + vec3(1,0,0)), f.x),
                 mix(mHash(i + vec3(0,1,0)), mHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mHash(i + vec3(0,0,1)), mHash(i + vec3(1,0,1)), f.x),
                 mix(mHash(i + vec3(0,1,1)), mHash(i + vec3(1,1,1)), f.x), f.y),
             f.z
           );
         }`,
      )
      .replace(
        '#include <dithering_fragment>',
        `
         // 1. 精致暖金轮廓逆光（暗调人文博物馆中赋予大理石雕塑卢浮宫级边缘光）
         vec3 vDir = normalize(vMarbleViewPos);
         vec3 nDir = normalize(vMarbleViewNormal);
         float fresnel = pow(clamp(1.0 - abs(dot(vDir, nDir)), 0.0, 1.0), 2.6);
         vec3 goldRim = vec3(1.15, 0.85, 0.44) * fresnel * (0.16 + uEclipse * 0.86);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.28, 0.25, 0.30), uEclipse * 0.78);
         gl_FragColor.rgb += goldRim;

         // 2. 真实 3D 表面风化溶解 / 逆向结晶凝聚（从外廓与发顶逐层演化 + 熔金燃烧边线触发 Selective Bloom）
         if (uDissolve > 0.001) {
           float n3 = mNoise(vMarbleLocalPos * 4.2 + vec3(0.0, -uTime * 0.25, 0.0)) * 0.65
                    + mNoise(vMarbleLocalPos * 9.5) * 0.35;
           float radial = clamp(length(vMarbleLocalPos.xy) / (${heightSpan} * 0.55), 0.0, 1.0);
           float heightFactor = clamp(0.5 - vMarbleLocalPos.y / ${heightSpan}, 0.0, 1.0);
           float field = (1.0 - radial * 0.62) * 0.55 + heightFactor * 0.20 + n3 * 0.45;
           float cut = uDissolve * 1.30;
           if (field < cut - 0.05) discard;
           float seamEnv = sin(clamp(uDissolve, 0.0, 1.0) * 3.14159265);
           float edgeGlow = exp(-pow((field - cut) * 14.5, 2.0)) * seamEnv;
           gl_FragColor.rgb += vec3(1.28, 0.86, 0.34) * edgeGlow * 1.15;
         }

         gl_FragColor.a *= uFade;
         if (gl_FragColor.a < 0.01) discard;
         #include <dithering_fragment>`,
      );
  };

  material.customProgramCacheKey = () => `axis-marble-${heightSpan}`;
  return { material, uniforms };
}
