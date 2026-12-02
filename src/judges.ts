// The panel: Grandma, Chairman Meow and Uncle Gary, their table, and how they score.
import * as THREE from 'three';
import { type Rng, chance, pick, range } from './rng';
import type { SweaterDesign } from './sweater';
import { CAT_LINES, GRANDMA_LINES, UNCLE_LINES, VERDICTS } from './text';

export interface Verdict {
  scores: { text: string; n: number; line: string }[];
  total: number;
  verdict: string;
}

export function judge(d: SweaterDesign, rng: Rng): Verdict {
  const keys = [...d.features, d.motif] as string[];
  const special = <T>(table: Record<string, readonly T[]>): T => {
    const hits = keys.flatMap((k) => table[k] ?? []);
    return hits.length > 0 && chance(rng, 0.65) ? pick(rng, hits) : pick(rng, table.generic ?? []);
  };
  const g = special<string>(GRANDMA_LINES);
  const eleven = g.startsWith('Eleven');
  const c = special(CAT_LINES);
  const u = special(UNCLE_LINES);
  const scores = [
    { text: eleven ? '11' : '10', n: eleven ? 11 : 10, line: g },
    { text: c[0], n: c[1], line: c[2] },
    { text: String(u[0]), n: u[0], line: u[1] },
  ];
  const total = scores.reduce((sum, s) => sum + s.n, 0);
  const verdict = (VERDICTS.find(([min]) => total >= min) ?? VERDICTS[VERDICTS.length - 1])?.[1] ?? '';
  return { scores, total, verdict };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (g === null) throw new Error('No 2D canvas');
  draw(g);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const sphere = new THREE.SphereGeometry(1, 18, 14);
const box = new THREE.BoxGeometry(1, 1, 1);
const cone = new THREE.ConeGeometry(1, 1, 12);
const std = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number] | number = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  if (typeof scale === 'number') m.scale.setScalar(scale);
  else m.scale.set(...scale);
  m.castShadow = true;
  parent.add(m);
  return m;
}

interface Paddle {
  pivot: THREE.Group;
  g: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  up: number;
  vel: number;
  target: number;
}

const TABLE_Y = 0.85;
const SEATS = [-1.1, 0, 1.1];

export class JudgePanel {
  readonly group = new THREE.Group();
  onGlass: ((count: number) => void) | undefined;
  glasses = 0;
  /** Metres of scarf Grandma has made during this show. */
  scarf = 1.4;

  private readonly paddles: Paddle[] = [];
  private readonly roots: THREE.Group[] = [];
  private readonly needles: THREE.Mesh[] = [];
  private readonly hands: THREE.Mesh[] = [];
  private readonly tail: THREE.Group[] = [];
  private readonly catHead = new THREE.Group();
  private readonly paw: THREE.Mesh;
  private readonly glass: THREE.Mesh;
  private readonly uncleHead = new THREE.Group();
  private readonly scarfHang: THREE.Mesh;
  private readonly scarfFloor: THREE.Mesh;
  private readonly scarfTex: THREE.CanvasTexture[] = [];
  private glassState: 'idle' | 'push' | 'fall' | 'gone' = 'idle';
  private glassT = 7;
  private glassV = 0;
  private readonly react = [0, 0, 0];
  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
    const g = this.group;
    g.position.set(3.25, 0, 2.3);
    g.rotation.y = -0.62;

    // Table, cloth and the sign nobody reads.
    const cloth = std('#f6ecd6', { roughness: 1 });
    part(g, box, cloth, [0, TABLE_Y - 0.03, 0.05], [3.5, 0.06, 0.95]).receiveShadow = true;
    part(g, box, cloth, [0, (TABLE_Y - 0.06) / 2, 0.52], [3.5, TABLE_Y - 0.06, 0.02]);
    for (const side of [-1, 1]) part(g, box, cloth, [side * 1.75, (TABLE_Y - 0.06) / 2, 0.05], [0.02, TABLE_Y - 0.06, 0.95]);
    const sign = canvasTexture(1024, 220, (c) => {
      c.fillStyle = '#b8232f';
      c.fillRect(0, 0, 1024, 220);
      c.strokeStyle = '#f6ecd6';
      c.setLineDash([18, 12]);
      c.lineWidth = 6;
      c.strokeRect(14, 14, 996, 192);
      c.fillStyle = '#f6ecd6';
      c.textAlign = 'center';
      c.font = 'italic 700 104px Georgia, serif';
      c.fillText('The Judges', 512, 118);
      c.font = '34px Georgia, serif';
      c.fillText("all decisions are final, especially the cat's", 512, 176);
    });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.56), new THREE.MeshStandardMaterial({ map: sign, roughness: 1 }));
    signMesh.position.set(0.25, 0.42, 0.535);
    signMesh.rotation.z = -0.025;
    g.add(signMesh);

    ['GRANDMA', 'CHAIRMAN MEOW', 'UNCLE GARY'].forEach((name, i) => {
      const tex = canvasTexture(256, 64, (c) => {
        c.fillStyle = '#0f3b2d';
        c.fillRect(0, 0, 256, 64);
        c.fillStyle = '#f6ecd6';
        c.textAlign = 'center';
        c.font = `700 ${name.length > 9 ? 26 : 34}px Georgia, serif`;
        c.fillText(name, 128, 44);
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.11), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
      plate.position.set((SEATS[i] ?? 0) + [0.3, -0.3, -0.15][i]!, TABLE_Y + 0.055, 0.44);
      plate.rotation.x = -0.35;
      g.add(plate);
    });

    for (let i = 0; i < 3; i++) {
      const root = new THREE.Group();
      root.position.x = SEATS[i] ?? 0;
      root.userData.judge = i;
      g.add(root);
      this.roots.push(root);
      this.paddles.push(this.makePaddle(i));
    }
    const [grandma, cat, uncle] = this.roots as [THREE.Group, THREE.Group, THREE.Group];

    // Grandma.
    const skin = std('#f0c8a8', { roughness: 0.7 });
    const cardigan = std('#8b4aa8', { roughness: 1 });
    const grey = std('#d9d9de');
    const dark = std('#15110f');
    part(grandma, new THREE.CylinderGeometry(0.2, 0.3, 0.7, 16), cardigan, [0, 0.92, -0.3]);
    part(grandma, sphere, skin, [0, 1.42, -0.28], [0.16, 0.17, 0.16]);
    part(grandma, sphere, grey, [0, 1.47, -0.33], [0.17, 0.15, 0.16]);
    part(grandma, sphere, grey, [0, 1.62, -0.36], 0.075);
    const frame = std('#c9a23a', { metalness: 0.7, roughness: 0.3 });
    const white = std('#fbfbf4', { roughness: 0.4 });
    const ring = new THREE.TorusGeometry(0.042, 0.005, 6, 20);
    for (const side of [-1, 1]) {
      part(grandma, ring, frame, [side * 0.06, 1.44, -0.108]);
      part(grandma, sphere, white, [side * 0.06, 1.44, -0.13], [0.03, 0.032, 0.012]);
      part(grandma, sphere, dark, [side * 0.06, 1.438, -0.12], 0.013);
      const arm = part(grandma, new THREE.CylinderGeometry(0.06, 0.05, 0.4, 10), cardigan, [side * 0.2, 1.08, -0.12]);
      arm.rotation.set(-1.0, 0, side * 0.5);
      this.hands.push(part(grandma, sphere, skin, [side * 0.08, 1.02, 0.07], 0.05));
      const needle = part(grandma, new THREE.CylinderGeometry(0.007, 0.007, 0.42, 6), std('#e9e9e9', { metalness: 0.8, roughness: 0.3 }), [side * 0.04, 1.08, 0.1]);
      this.needles.push(needle);
    }
    part(grandma, box, std('#e59bb0'), [0, 1.36, -0.127], [0.07, 0.014, 0.01]);
    part(grandma, sphere, std('#e84a1f', { roughness: 1 }), [0.42, TABLE_Y + 0.09, 0.12], 0.09);
    part(grandma, sphere, std('#27c9b8', { roughness: 1 }), [0.56, TABLE_Y + 0.07, 0.27], 0.07);

    // The scarf: off the needles, over the table, down the cloth and across the gym.
    const scarfCanvas = (): THREE.CanvasTexture => {
      const tex = canvasTexture(64, 256, (c) => {
        const cols = ['#e84a1f', '#27c9b8', '#f2c21b', '#8b4aa8', '#0e6b3a', '#ff5fa8', '#fff6e0', '#1f57c2'];
        for (let i = 0; i < 16; i++) {
          c.fillStyle = cols[(i * 5) % cols.length] as string;
          c.fillRect(0, i * 16, 64, 16);
        }
        c.strokeStyle = 'rgba(0,0,0,0.25)';
        for (let y = 0; y < 256; y += 4) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(64, y);
          c.stroke();
        }
      });
      tex.wrapT = THREE.RepeatWrapping;
      this.scarfTex.push(tex);
      return tex;
    };
    const scarfMat = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ map: scarfCanvas(), roughness: 1, side: THREE.DoubleSide });
    const flat = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.5), scarfMat());
    flat.rotation.x = -Math.PI / 2;
    flat.position.set(0, TABLE_Y + 0.004, 0.28);
    grandma.add(flat);
    const hangGeo = new THREE.PlaneGeometry(0.24, 1);
    hangGeo.translate(0, -0.5, 0);
    this.scarfHang = new THREE.Mesh(hangGeo, scarfMat());
    this.scarfHang.position.set(0, TABLE_Y, 0.535);
    grandma.add(this.scarfHang);
    const floorGeo = new THREE.PlaneGeometry(0.24, 1);
    floorGeo.rotateX(-Math.PI / 2);
    floorGeo.translate(0, 0, 0.5);
    this.scarfFloor = new THREE.Mesh(floorGeo, scarfMat());
    this.scarfFloor.position.set(0, 0.012, 0.535);
    grandma.add(this.scarfFloor);

    // Chairman Meow, on the table, where he is not allowed.
    const fur = std('#e08a2e', { roughness: 1 });
    const cream = std('#fff1d6', { roughness: 1 });
    part(cat, sphere, fur, [0, TABLE_Y + 0.15, -0.08], [0.19, 0.16, 0.27]);
    part(cat, sphere, cream, [0, TABLE_Y + 0.13, 0.1], [0.11, 0.11, 0.1]);
    this.catHead.position.set(0, TABLE_Y + 0.33, 0.13);
    cat.add(this.catHead);
    part(this.catHead, sphere, fur, [0, 0, 0], [0.125, 0.11, 0.11]);
    part(this.catHead, sphere, cream, [0, -0.035, 0.085], [0.06, 0.04, 0.04]);
    part(this.catHead, sphere, std('#ff8aa0'), [0, -0.02, 0.122], 0.013);
    const eye = std('#b7ff3a', { emissive: '#3a6b00', roughness: 0.2 });
    for (const side of [-1, 1]) {
      part(this.catHead, cone, fur, [side * 0.075, 0.11, 0], [0.045, 0.09, 0.03]);
      part(this.catHead, sphere, eye, [side * 0.048, 0.02, 0.095], [0.022, 0.016, 0.012]);
      part(this.catHead, sphere, dark, [side * 0.048, 0.02, 0.105], [0.006, 0.015, 0.006]);
    }
    let link: THREE.Object3D = cat;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? TABLE_Y + 0.1 : 0.11, i === 0 ? -0.32 : 0);
      part(seg, new THREE.CylinderGeometry(0.022, 0.026, 0.12, 8), i === 3 ? cream : fur, [0, 0.055, 0]);
      link.add(seg);
      link = seg;
      this.tail.push(seg);
    }
    this.paw = part(cat, sphere, cream, [0.14, TABLE_Y + 0.03, 0.18], [0.035, 0.03, 0.05]);
    this.glass = part(
      cat,
      new THREE.CylinderGeometry(0.045, 0.036, 0.13, 14),
      new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.1 }),
      [0.36, TABLE_Y + 0.065, 0.1],
    );

    // Uncle Gary.
    const vest = std('#6b6a3a', { roughness: 1 });
    const pale = std('#e3b08e', { roughness: 0.7 });
    part(uncle, new THREE.CylinderGeometry(0.24, 0.32, 0.7, 16), vest, [0, 0.92, -0.3]);
    const arms = part(uncle, new THREE.CapsuleGeometry(0.065, 0.42, 4, 10), vest, [0, 1.06, -0.04]);
    arms.rotation.z = Math.PI / 2 + 0.08;
    this.uncleHead.position.set(0, 1.44, -0.28);
    uncle.add(this.uncleHead);
    part(this.uncleHead, sphere, pale, [0, 0, 0], [0.17, 0.18, 0.17]);
    part(this.uncleHead, sphere, pale, [0, -0.02, 0.17], 0.03);
    part(this.uncleHead, box, std('#4a3a2a'), [0, -0.06, 0.16], [0.13, 0.035, 0.03]);
    for (const side of [-1, 1]) {
      part(this.uncleHead, sphere, grey, [side * 0.15, 0.02, -0.03], [0.05, 0.09, 0.1]);
      part(this.uncleHead, sphere, white, [side * 0.06, 0.03, 0.152], [0.03, 0.028, 0.014]);
      part(this.uncleHead, sphere, dark, [side * 0.057, 0.027, 0.163], 0.013);
      part(this.uncleHead, box, std('#4a3a2a'), [side * 0.06, 0.075, 0.155], [0.07, 0.016, 0.014]).rotation.z = side * 0.4;
    }
    part(uncle, new THREE.CylinderGeometry(0.05, 0.05, 0.24, 12), std('#1f4a3a', { metalness: 0.3 }), [-0.42, TABLE_Y + 0.12, 0.05]);
    part(uncle, new THREE.CylinderGeometry(0.042, 0.05, 0.05, 12), std('#cfd4d8', { metalness: 0.8, roughness: 0.3 }), [-0.42, TABLE_Y + 0.265, 0.05]);
  }

  private makePaddle(i: number): Paddle {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const g = canvas.getContext('2d');
    if (g === null) throw new Error('No 2D canvas');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pivot = new THREE.Group();
    pivot.position.set((SEATS[i] ?? 0) + [-0.45, -0.3, 0.45][i]!, TABLE_Y, 0.3);
    part(pivot, new THREE.CylinderGeometry(0.014, 0.014, 0.34, 8), std('#c9a36b'), [0, 0.17, 0]);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide }));
    disc.position.set(0, 0.5, 0.001);
    pivot.add(disc);
    this.group.add(pivot);
    return { pivot, g, tex, up: 0, vel: 0, target: 0 };
  }

  show(i: number, text: string): void {
    const p = this.paddles[i];
    if (!p) return;
    const g = p.g;
    g.clearRect(0, 0, 160, 160);
    g.fillStyle = '#fff6e0';
    g.beginPath();
    g.arc(80, 80, 78, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = '#b8232f';
    g.beginPath();
    g.arc(80, 80, 70, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#0f3b2d';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${text.length > 2 ? 46 : 84}px Georgia, serif`;
    g.fillText(text, 80, 86);
    p.tex.needsUpdate = true;
    p.target = 1;
    this.react[i] = 1.2;
  }

  reset(): void {
    for (const p of this.paddles) p.target = 0;
  }

  /** A tomato arrived. */
  hit(i: number): void {
    this.react[i] = 1;
  }

  update(dt: number, t: number): void {
    for (let i = 0; i < 3; i++) this.react[i] = Math.max(0, (this.react[i] ?? 0) - dt);
    const [rg, rc, ru] = this.react as [number, number, number];

    this.paddles.forEach((p, i) => {
      p.vel += ((p.target - p.up) * 90 - p.vel * 11) * dt;
      p.up += p.vel * dt;
      p.pivot.position.y = TABLE_Y - (1 - p.up) * 0.75;
      p.pivot.rotation.z = Math.sin(t * (3 + i)) * 0.05 * p.up + (i === 1 ? 0.25 * p.up : 0);
      p.pivot.visible = p.up > 0.02;
    });

    // Grandma never stops knitting. Not for scores, not for tomatoes.
    this.needles.forEach((n, i) => {
      const side = i === 0 ? -1 : 1;
      n.rotation.set(-0.9 + Math.sin(t * 9 + i * Math.PI) * 0.12, 0, side * (0.75 + Math.sin(t * 9 + i * Math.PI) * 0.18));
    });
    this.hands.forEach((h, i) => {
      h.position.y = 1.02 + Math.sin(t * 9 + i * Math.PI) * 0.015;
    });
    (this.roots[0] as THREE.Group).rotation.z = Math.sin(t * 1.3) * 0.02 + Math.sin(t * 30) * 0.02 * rg;
    this.scarf += dt * 0.03;
    const made = this.scarf - 1.4;
    this.scarfHang.scale.y = Math.min(TABLE_Y - 0.01, 0.25 + made);
    this.scarfFloor.scale.z = Math.max(0.001, Math.min(2.6, made - 0.6));
    this.scarfFloor.visible = made > 0.6;
    (this.scarfTex[1] as THREE.CanvasTexture).repeat.y = this.scarfHang.scale.y * 2;
    (this.scarfTex[2] as THREE.CanvasTexture).repeat.y = this.scarfFloor.scale.z * 2;

    // The cat and the glass.
    this.tail.forEach((seg, i) => {
      seg.rotation.z = Math.sin(t * 2.4 - i * 0.7) * (0.25 + rc * 0.5);
      seg.rotation.x = i === 0 ? -0.5 : 0.25;
    });
    this.glassT -= dt;
    let look = Math.sin(t * 0.4) * 0.3 - 0.2;
    const home = 0.1;
    if (this.glassState === 'idle') {
      this.glass.scale.setScalar(Math.min(1, this.glass.scale.x + dt * 4));
      this.paw.position.set(0.14, TABLE_Y + 0.03, 0.18);
      if (this.glassT <= 0) {
        this.glassState = 'push';
        this.glassT = 3;
      }
    } else if (this.glassState === 'push') {
      const p = 1 - this.glassT / 3;
      const step = Math.floor(p * 3);
      const nudge = Math.min(1, (p * 3 - step) * 3.5);
      const slide = (step + nudge * nudge * (3 - 2 * nudge)) / 3;
      this.glass.position.z = home + slide * 0.44;
      this.paw.position.set(0.3, TABLE_Y + 0.05, this.glass.position.z - 0.07);
      // Looks at the glass, then at the audience, to be sure they are watching.
      look = p * 3 - step > 0.45 ? -0.5 : 0.9;
      if (this.glassT <= 0) {
        this.glassState = 'fall';
        this.glassV = 0;
      }
    } else if (this.glassState === 'fall') {
      this.glassV -= 9.8 * dt;
      this.glass.position.y += this.glassV * dt;
      this.glass.position.z += 0.5 * dt;
      this.glass.rotation.x += 7 * dt;
      look = 0.9;
      if (this.glass.position.y < 0.05) {
        this.glassState = 'gone';
        this.glassT = 5;
        this.glasses += 1;
        this.glass.scale.setScalar(0.001);
        this.onGlass?.(this.glasses);
      }
    } else if (this.glassT <= 0) {
      this.glass.position.set(0.36, TABLE_Y + 0.065, home);
      this.glass.rotation.set(0, 0, 0);
      this.glassState = 'idle';
      this.glassT = range(this.rng, 14, 24);
    }
    this.catHead.rotation.y += (look - this.catHead.rotation.y) * Math.min(1, dt * 6);
    this.catHead.rotation.z = Math.sin(t * 0.9) * 0.08;

    // Uncle Gary sighs on a schedule and shakes his head at scores.
    const sigh = Math.max(0, Math.sin(t * 0.55)) ** 8;
    (this.roots[2] as THREE.Group).scale.y = 1 - sigh * 0.035;
    this.uncleHead.rotation.set(sigh * 0.3, Math.sin(t * 13) * 0.35 * Math.min(1, ru), 0);
  }
}
