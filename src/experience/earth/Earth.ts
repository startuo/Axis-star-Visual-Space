import { AdditiveBlending, Mesh, Scene, ShaderMaterial, SphereGeometry } from 'three';
import { smooth, timeline } from '../../config/timeline';

const vertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vPosition = p.xyz;
    gl_Position = projectionMatrix * p;
  }
`;

/** A quiet, real depth surface lets the globe occlude both its far-side dust and STAR. */
export class Earth {
  private readonly body: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly atmosphere: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(scene: Scene) {
    this.body = new Mesh(new SphereGeometry(2.143, 72, 48), new ShaderMaterial({
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          float grain = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
          if (uOpacity < grain) discard;
          float light = max(0.0, dot(normalize(vNormal), normalize(vec3(-0.5, 0.55, 1.0))));
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(-vPosition))), 4.0);
          gl_FragColor = vec4(vec3(0.013 + light * 0.012 + rim * 0.028), 1.0);
        }
      `,
      uniforms: { uOpacity: { value: 0 } }, depthWrite: true, depthTest: true,
    }));
    this.body.name = 'Earth depth surface';
    this.body.renderOrder = 0;
    this.atmosphere = new Mesh(new SphereGeometry(2.205, 72, 48), new ShaderMaterial({
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          float facing = abs(dot(normalize(vNormal), normalize(-vPosition)));
          float rim = pow(1.0 - facing, 5.5);
          gl_FragColor = vec4(vec3(0.82, 0.84, 0.86), rim * uOpacity * 0.16);
        }
      `,
      uniforms: { uOpacity: { value: 0 } }, transparent: true, depthWrite: false,
      depthTest: true, blending: AdditiveBlending,
    }));
    this.atmosphere.name = 'Earth silver atmospheric edge';
    this.atmosphere.renderOrder = 1;
    scene.add(this.body, this.atmosphere);
  }

  update(progress: number, _time: number, reducedMotion: boolean, _mobile: boolean): void {
    const appearance = reducedMotion ? smooth(0, timeline.earth[1] * 0.78, progress) : smooth(timeline.earth[1] * 0.5, timeline.earth[1], progress);
    const departure = 1 - smooth(timeline.galaxy[0], timeline.galaxy[0] + (timeline.galaxy[1] - timeline.galaxy[0]) * 0.6, progress);
    const opacity = appearance * departure;
    this.body.visible = opacity > 0.001;
    this.atmosphere.visible = opacity > 0.001;
    this.body.material.uniforms.uOpacity.value = opacity;
    this.atmosphere.material.uniforms.uOpacity.value = opacity;
    this.body.scale.setScalar(reducedMotion ? 1 : 0.97 + 0.03 * appearance);
  }

  dispose(): void {
    this.body.removeFromParent(); this.atmosphere.removeFromParent();
    this.body.geometry.dispose(); this.body.material.dispose();
    this.atmosphere.geometry.dispose(); this.atmosphere.material.dispose();
  }
}
