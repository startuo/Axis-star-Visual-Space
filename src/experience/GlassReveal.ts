import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';

export class GlassReveal {
  private readonly target = new WebGLRenderTarget(1, 1, { depthBuffer: true });
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material = new ShaderMaterial({
    uniforms: { tScene: { value: this.target.texture }, uOpen: { value: 0 }, uResolution: { value: new Vector2(1, 1) }, uSimple: { value: 0 } },
    depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tScene;
      uniform float uOpen;
      uniform float uSimple;
      uniform vec2 uResolution;
      varying vec2 vUv;
      void main(){
        vec2 q=vUv-.5;
        q.x*=uResolution.x/uResolution.y;
        float maxRadius=length(vec2(.5*uResolution.x/uResolution.y,.5));
        float radius=mix(.015,maxRadius+.22,uOpen);
        float distanceToEdge=length(q)-radius;
        float rim=exp(-abs(distanceToEdge)*48.);
        vec2 direction=normalize(q+vec2(.0001));
        vec2 uv=vUv+direction*rim*.016*(1.-uOpen);
        vec2 blur=vec2(3.)/uResolution*(1.-uOpen);
        vec3 col=texture2D(tScene,uv).rgb;
        if(uSimple<.5){
          col=col*.4+(texture2D(tScene,uv+blur).rgb+texture2D(tScene,uv-blur).rgb+texture2D(tScene,uv+vec2(blur.x,-blur.y)).rgb+texture2D(tScene,uv+vec2(-blur.x,blur.y)).rgb)*.15;
        }
        float aperture=1.-smoothstep(-.09,.13,distanceToEdge);
        col=mix(texture2D(tScene,vUv).rgb*.45+vec3(.0108),col,aperture);
        col+=vec3(rim*.045*(1.-uOpen));
        gl_FragColor=vec4(col,1.);
      }`,
  });
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.material);
  constructor() { this.scene.add(this.quad); }
  resize(width: number, height: number, dpr: number): void {
    this.target.setSize(Math.round(width * dpr), Math.round(height * dpr));
    this.material.uniforms.uResolution.value.set(width * dpr, height * dpr);
  }
  render(renderer: WebGLRenderer, scene: Scene, camera: Camera, open: number, simple: boolean): void {
    if (open > .997) { renderer.render(scene, camera); return; }
    this.material.uniforms.uOpen.value = open;
    this.material.uniforms.uSimple.value = simple ? 1 : 0;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
  dispose(): void { this.target.dispose(); this.quad.geometry.dispose(); this.material.dispose(); }
}
