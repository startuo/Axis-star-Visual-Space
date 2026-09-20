import { CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, SRGBColorSpace } from 'three';
import { site } from '../../config/site';
import { smooth } from '../../config/timeline';

type Letter = Mesh<PlaneGeometry, MeshBasicMaterial>;

export class StarTitle {
  private readonly group = new Group();
  private readonly letters: Letter[] = [];
  private disposed = false;

  constructor(scene: Scene) {
    this.group.name = 'STAR spatial typography';
    this.group.visible = false;
    for (const character of site.personalName) {
      const texture = this.makeTexture(character);
      const mesh = new Mesh(new PlaneGeometry(2.25, 2.6), new MeshBasicMaterial({
        map: texture, color: 0xf6f6f4, transparent: true, opacity: 0,
        depthTest: true, depthWrite: false, alphaTest: 0.012, toneMapped: false,
      }));
      mesh.name = `STAR letter ${character}`;
      mesh.renderOrder = 3;
      this.letters.push(mesh);
      this.group.add(mesh);
    }
    scene.add(this.group);
    // A final user-supplied font only needs to change site.fonts.display.
    void document.fonts.ready.then(() => {
      if (this.disposed) return;
      this.letters.forEach((letter, i) => {
        letter.material.map?.dispose();
        letter.material.map = this.makeTexture(site.personalName[i]);
        letter.material.needsUpdate = true;
      });
    });
  }

  private makeTexture(character: string): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('A 2D canvas is required for STAR typography.');
    context.clearRect(0, 0, 1024, 1024);
    context.font = `400 850px ${site.fonts.display}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#ffffff';
    context.fillText(character, 512, 560);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }

  update(progress: number, time: number, reducedMotion: boolean, mobile: boolean): void {
    const opacity = smooth(0.205, 0.252, progress) * (1 - smooth(0.345, 0.393, progress));
    this.group.visible = opacity > 0.001;
    if (!this.group.visible) return;
    const arrival = reducedMotion ? 1 : smooth(0.211, 0.299, progress);
    const exit = reducedMotion ? 0 : smooth(0.34, 0.40, progress);
    for (let i = 0; i < this.letters.length; i++) {
      const letter = this.letters[i];
      const side = i - 1.5;
      const outer = i === 0 || i === 3;
      const spacing = mobile ? 1.12 : 1.78;
      const finalDepth = mobile ? (outer ? 2.25 : 2.64) : (outer ? -0.12 : 2.66);
      letter.position.set(
        side * spacing + (1 - arrival) * (outer ? side * 0.1 : -0.18),
        0.16 + (1 - arrival) * 0.55 + exit * 0.3 + (reducedMotion ? 0 : Math.sin(time * 0.18 + i * 0.2) * 0.008),
        -2.8 + (finalDepth + 2.8) * arrival - exit * 1.6,
      );
      const scale = mobile ? 0.66 : 1;
      letter.scale.setScalar(scale * (0.96 + arrival * 0.04));
      letter.rotation.y = reducedMotion ? 0 : (1 - arrival) * side * -0.16;
      letter.material.opacity = opacity * (outer ? 0.90 : 1.0);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.group.removeFromParent();
    for (const letter of this.letters) {
      letter.geometry.dispose(); letter.material.map?.dispose(); letter.material.dispose();
    }
    this.group.clear();
  }
}
