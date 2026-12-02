// A reluctant low-poly person in a sweater, and the walk they do.
import * as THREE from 'three';
import { type Rng, chance, pick, range } from './rng';
import { COLS, ROWS, type SweaterDesign } from './sweater';
import type { Persona } from './text';

export const START_Z = -11;
export const POSE_Z = 2.6;
const TORSO_H = 0.72;
const HIP_Y = 0.92;

const SKIN = ['#f1c9a5', '#d9a074', '#a86f48', '#7a4a2b', '#f6d7c0', '#c68a5e'];
const HAIR = ['#2a1a10', '#6b3d14', '#d8b25a', '#9a9a9a', '#b3331e', '#111111'];
const PANTS = ['#2b3350', '#3a3a3a', '#5a4630', '#1f4a3a', '#6b2030', '#c9b48a'];
const LED = [0xff2b2b, 0x2bff5a, 0x3b7bff, 0xffd21f, 0xff4fd8];

const G = {
  sphere: new THREE.SphereGeometry(1, 18, 14),
  cap: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(1, 1, 14),
  torso: new THREE.CylinderGeometry(0.25, 0.29, TORSO_H, 32, 1, false, Math.PI),
  sleeve: new THREE.CylinderGeometry(0.088, 0.072, 0.56, 14),
  longSleeve: new THREE.CylinderGeometry(0.088, 0.1, 0.84, 14),
  leg: new THREE.CylinderGeometry(0.08, 0.065, 0.86, 12),
  neck: new THREE.CylinderGeometry(0.06, 0.07, 0.14, 10),
  collar: new THREE.TorusGeometry(0.1, 0.038, 8, 20),
  ring: new THREE.TorusGeometry(1, 0.14, 6, 16),
};

type Style = 'strut' | 'shuffle' | 'power' | 'robot' | 'sneak';
type Pose = 'tada' | 'tpose' | 'dab' | 'guns' | 'spin' | 'shrug' | 'fright';

const STYLES: Record<Style, { speed: number; freq: number; leg: number; arm: number; sway: number; lean: number; bob: number; out: number; armX: number }> = {
  strut: { speed: 2.3, freq: 7, leg: 0.55, arm: 0.5, sway: 0.13, lean: 0, bob: 0.03, out: 0.12, armX: 0 },
  shuffle: { speed: 1.6, freq: 10, leg: 0.2, arm: 0.06, sway: 0.03, lean: 0.28, bob: 0.01, out: 0.05, armX: -0.1 },
  power: { speed: 2.9, freq: 8.5, leg: 0.75, arm: 0.95, sway: 0.08, lean: -0.1, bob: 0.05, out: 0.35, armX: 0 },
  robot: { speed: 1.9, freq: 6, leg: 0.5, arm: 0.5, sway: 0, lean: 0, bob: 0, out: 0.05, armX: -0.5 },
  sneak: { speed: 1.7, freq: 5, leg: 0.8, arm: 0.15, sway: 0.05, lean: 0.2, bob: 0.09, out: 0.5, armX: -1.1 },
};

interface ArmPose {
  lx: number;
  lo: number;
  rx: number;
  ro: number;
}

const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mix = THREE.MathUtils.lerp;

/** A point on the sweater: angle around the body (0 is the front) and height above the waist. */
function surf(theta: number, y: number, out = 0): THREE.Vector3 {
  const r = mix(0.29, 0.25, y / TORSO_H) + out;
  return new THREE.Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r * 0.8);
}
const cellTheta = (c: number): number => ((c + 0.5) / COLS - 0.5) * Math.PI * 2;
const cellY = (r: number): number => TORSO_H * (1 - (r + 0.5) / ROWS);

export class Walker {
  readonly group = new THREE.Group();
  state: 'enter' | 'pose' | 'exit' | 'gone' = 'enter';
  readonly pose: Pose;
  onArrive: (() => void) | undefined;
  onTrip: (() => void) | undefined;

  private readonly mats: THREE.Material[] = [];
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly leds: { mat: THREE.MeshBasicMaterial; base: THREE.Color; k: number }[] = [];
  private readonly pupils: THREE.Mesh[] = [];
  private readonly tinsel: THREE.Mesh[] = [];
  private noseMat: THREE.MeshStandardMaterial | undefined;

  private readonly style: Style;
  private z: number;
  private phase = 0;
  private walkW = 1;
  private poseW = 0;
  private poseT = 0;
  private facing = 0;
  private tripAt: number;
  private tripT = 0;
  private flinchT = 0;
  private readonly wobble: number;

  constructor(
    readonly design: SweaterDesign,
    readonly persona: Persona,
    rng: Rng,
    startZ = START_Z,
  ) {
    this.z = startZ;
    this.style = pick(rng, ['strut', 'strut', 'shuffle', 'power', 'robot', 'sneak'] as const);
    this.pose = pick(rng, ['tada', 'tpose', 'dab', 'guns', 'spin', 'shrug', 'fright'] as const);
    this.tripAt = chance(rng, 0.35) ? range(rng, Math.max(startZ + 1, -7), -0.5) : Infinity;
    this.wobble = persona.tall === true ? 0.12 : 0;
    this.build(rng);
    this.group.position.set(0.4, 0.5, this.z);
    this.group.traverse((o) => {
      o.castShadow = true;
    });
  }

  private mat(color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
    this.mats.push(m);
    return m;
  }

  private add(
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
    parent.add(m);
    return m;
  }

  private build(rng: Rng): void {
    const d = this.design;
    const p = this.persona;
    const skin = this.mat(pick(rng, SKIN), { roughness: 0.7 });
    const pants = this.mat(pick(rng, PANTS));
    const shoes = this.mat(pick(rng, ['#111111', '#f4f4f4', '#6b2a12', '#d11a2a']));
    const dark = this.mat('#15110f');
    const hairMat = this.mat(pick(rng, HAIR));
    const body = this.mat('#ffffff', { map: d.body, roughness: 1 });
    const sleeveL = this.mat('#ffffff', { map: d.sleeveL, roughness: 1 });
    const sleeveR = this.mat('#ffffff', { map: d.sleeveR, roughness: 1 });
    const trim = this.mat(d.palette[1] as string, { roughness: 1 });

    this.group.scale.setScalar(p.tall === true ? 1.14 : range(rng, 0.9, 1.03));
    this.group.add(this.hips);
    this.hips.position.y = HIP_Y;

    for (const [leg, side] of [
      [this.legL, -1],
      [this.legR, 1],
    ] as const) {
      leg.position.set(side * 0.11, 0, 0);
      this.add(leg, G.leg, pants, [0, -0.43, 0]);
      this.add(leg, G.box, shoes, [0, -0.885, 0.05], [0.12, 0.07, 0.24]);
      this.hips.add(leg);
    }

    this.hips.add(this.torso);
    this.add(this.torso, G.torso, body, [0, TORSO_H / 2, 0], [1, 1, 0.8]);
    this.add(this.torso, G.collar, trim, [0, TORSO_H + 0.01, 0]).rotation.x = Math.PI / 2;
    this.add(this.torso, G.neck, skin, [0, TORSO_H + 0.06, 0]);

    const long = d.features.has('longsleeve');
    for (const [arm, side, mat] of [
      [this.armL, -1, sleeveL],
      [this.armR, 1, sleeveR],
    ] as const) {
      arm.position.set(side * 0.31, TORSO_H - 0.09, 0);
      this.add(arm, G.sphere, mat, [0, 0, 0], 0.1);
      if (long && side === 1) {
        this.add(arm, G.longSleeve, mat, [0, -0.42, 0]);
      } else {
        this.add(arm, G.sleeve, mat, [0, -0.28, 0]);
        this.add(arm, G.sphere, skin, [0, -0.6, 0], 0.062);
      }
      this.torso.add(arm);
    }

    // Head.
    this.head.position.y = TORSO_H + 0.25;
    this.torso.add(this.head);
    this.add(this.head, G.sphere, skin, [0, 0, 0], [0.16, 0.175, 0.16]);
    this.add(this.head, G.sphere, skin, [0, -0.015, 0.16], 0.022);
    const mood = pick(rng, ['worried', 'worried', 'dead', 'smug'] as const);
    for (const side of [-1, 1]) {
      this.add(this.head, G.sphere, dark, [side * 0.055, 0.025, 0.148], 0.018);
      const brow = this.add(this.head, G.box, dark, [side * 0.055, 0.07, 0.15], [0.055, 0.012, 0.012]);
      brow.rotation.z = mood === 'worried' ? -side * 0.35 : mood === 'smug' ? side * 0.15 : 0;
    }
    const mouth = this.add(this.head, G.box, dark, [0, -0.07, 0.15], [0.06, 0.012, 0.012]);
    if (mood === 'smug') mouth.rotation.z = 0.25;
    if (mood === 'worried') mouth.scale.x = 0.035;

    if (p.santa === true) {
      const red = this.mat('#c21f2e');
      const white = this.mat('#fbfbf4', { roughness: 1 });
      this.add(this.head, G.cap, red, [0, 0.04, 0], 0.172);
      const tip = this.add(this.head, G.cone, red, [0.07, 0.24, -0.03], [0.1, 0.24, 0.1]);
      tip.rotation.z = -0.7;
      this.add(this.head, G.sphere, white, [0.17, 0.29, -0.03], 0.04);
      this.add(this.head, G.ring, white, [0, 0.05, 0], 0.165).rotation.x = Math.PI / 2;
      this.add(this.head, G.sphere, white, [0, -0.12, 0.09], [0.13, 0.13, 0.09]);
    } else {
      const hair = pick(rng, ['bald', 'short', 'short', 'bun', 'long', 'beanie'] as const);
      if (hair !== 'bald') {
        const capMat = hair === 'beanie' ? this.mat(d.palette[2] as string, { roughness: 1 }) : hairMat;
        const cap = this.add(this.head, G.cap, capMat, [0, 0.03, -0.012], hair === 'beanie' ? 0.178 : 0.17);
        cap.rotation.x = -0.28;
        if (hair === 'bun') this.add(this.head, G.sphere, hairMat, [0, 0.19, -0.06], 0.065);
        if (hair === 'long') this.add(this.head, G.sphere, hairMat, [0, -0.07, -0.09], [0.165, 0.2, 0.1]);
        if (hair === 'beanie') this.add(this.head, G.sphere, trim, [0, 0.21, -0.07], 0.05);
      }
      if (chance(rng, 0.3)) {
        const frame = this.mat('#1a1a1a', { metalness: 0.4 });
        for (const side of [-1, 1]) this.add(this.head, G.ring, frame, [side * 0.055, 0.025, 0.155], 0.035);
        this.add(this.head, G.box, frame, [0, 0.03, 0.155], [0.04, 0.008, 0.008]);
      }
      if (chance(rng, 0.28)) this.add(this.head, G.box, hairMat, [0, -0.042, 0.153], [0.085, 0.022, 0.02]);
    }

    this.decorate(rng);
  }

  private decorate(rng: Rng): void {
    const d = this.design;
    const f = d.features;
    if (f.has('lights')) {
      const n = 20;
      for (let i = 0; i < n; i++) {
        const base = new THREE.Color(LED[i % LED.length]);
        const mat = new THREE.MeshBasicMaterial({ color: base });
        this.mats.push(mat);
        this.leds.push({ mat, base, k: i });
        const pos = surf((i / n) * Math.PI * 2, 0.5 + (i % 2) * 0.1, 0.012);
        this.add(this.torso, G.sphere, mat, [pos.x, pos.y, pos.z], 0.022);
      }
    }
    if (f.has('pompoms')) {
      for (let i = 0; i < 8; i++) {
        const mat = this.mat(pick(rng, d.palette), { roughness: 1 });
        const pos = surf(range(rng, -1.1, 1.1), range(rng, 0.1, 0.62), 0.02);
        this.add(this.torso, G.sphere, mat, [pos.x, pos.y, pos.z], range(rng, 0.035, 0.06));
      }
    }
    if (f.has('tinsel')) {
      const gold = this.mat('#ffd76a', { metalness: 0.9, roughness: 0.25, emissive: '#5a4300' });
      const silver = this.mat('#e8f1ff', { metalness: 0.9, roughness: 0.2, emissive: '#2a3340' });
      for (let i = 0; i < 44; i++) {
        const pos = surf((i / 44) * Math.PI * 2, 0.03, 0.012);
        const bit = this.add(this.torso, G.box, i % 2 === 0 ? gold : silver, [pos.x, pos.y - 0.06, pos.z], [0.014, range(rng, 0.09, 0.17), 0.004]);
        bit.rotation.y = rng() * 3;
        this.tinsel.push(bit);
      }
    }
    if (f.has('googly')) {
      const white = this.mat('#ffffff', { roughness: 0.3 });
      const black = this.mat('#050505', { roughness: 0.3 });
      for (const [c, r] of d.eyes) {
        const theta = cellTheta(c);
        const pos = surf(theta, cellY(r), 0.005);
        const eye = this.add(this.torso, G.sphere, white, [pos.x, pos.y, pos.z], [0.05, 0.05, 0.022]);
        eye.rotation.y = theta;
        const pupil = this.add(this.torso, G.sphere, black, [pos.x, pos.y, pos.z], [0.024, 0.024, 0.012]);
        pupil.userData.home = surf(theta, cellY(r), 0.024);
        pupil.rotation.y = theta;
        this.pupils.push(pupil);
      }
    }
    if (f.has('nose')) {
      const [c, r] = d.nose;
      this.noseMat = this.mat('#ff1a1a', { emissive: '#ff0000', emissiveIntensity: 1, roughness: 0.3 });
      const pos = surf(cellTheta(c), cellY(r), 0.02);
      this.add(this.torso, G.sphere, this.noseMat, [pos.x, pos.y, pos.z], 0.05);
    }
    if (f.has('bells')) {
      const gold = this.mat('#f2c21b', { metalness: 0.85, roughness: 0.3 });
      for (let i = 0; i < 9; i++) {
        const pos = surf(-1.2 + i * 0.3, 0.07, 0.025);
        this.add(this.torso, G.sphere, gold, [pos.x, pos.y, pos.z], 0.03);
      }
    }
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  leave(): void {
    if (this.state === 'enter' || this.state === 'pose') this.state = 'exit';
  }

  flinch(): void {
    this.flinchT = 0.6;
  }

  update(dt: number, t: number): void {
    const s = this.state === 'exit' ? STYLES.power : STYLES[this.style];
    let moving = 0;
    if (this.state === 'enter') {
      moving = 1;
      this.z += s.speed * (this.tripT > 0 ? 0.2 : 1) * dt;
      if (this.z > this.tripAt) {
        this.tripAt = Infinity;
        this.tripT = 0.95;
        this.onTrip?.();
      }
      if (this.z >= POSE_Z) {
        this.z = POSE_Z;
        this.state = 'pose';
        this.onArrive?.();
      }
      this.group.position.x = 0.4 * (1 - smooth(-3, 1.5, this.z));
    } else if (this.state === 'pose') {
      this.poseT += dt;
    } else if (this.state === 'exit') {
      this.facing = Math.min(Math.PI, this.facing + dt * 4.5);
      if (this.facing > 1.6) {
        moving = 1;
        this.z -= 3.3 * dt;
        this.group.position.x = mix(this.group.position.x, -0.5, 1 - Math.exp(-dt * 3));
      }
      if (this.z < START_Z - 1.5) this.state = 'gone';
    }
    this.group.position.z = this.z;

    this.walkW = mix(this.walkW, moving, 1 - Math.exp(-dt * 8));
    this.poseW = mix(this.poseW, this.state === 'pose' ? 1 : 0, 1 - Math.exp(-dt * 6));
    this.phase += dt * s.freq * moving;
    const w = this.walkW;
    let swing = Math.sin(this.phase);
    if (this.style === 'robot' && this.state === 'enter') swing = Math.round(swing * 1.5) / 1.5;

    // Legs and hips.
    const knees = this.pose === 'fright' ? Math.sin(t * 38) * 0.05 * this.poseW : 0;
    this.legL.rotation.x = swing * s.leg * w + knees;
    this.legR.rotation.x = -swing * s.leg * w - knees;
    this.hips.position.y = HIP_Y + Math.abs(Math.cos(this.phase)) * s.bob * w;
    this.hips.rotation.z = swing * s.sway * w + Math.sin(t * 2.2) * this.wobble;
    this.torso.rotation.z = -swing * s.sway * 0.6 * w - Math.sin(t * 2.2 + 1) * this.wobble * 1.4;
    this.torso.rotation.x = s.lean * w;
    this.torso.rotation.y = swing * 0.12 * w;
    this.head.rotation.set(s.lean * 0.6 * w, Math.sin(t * 0.7 + this.phase * 0.1) * 0.15, 0);

    // Arms: the walk, blended into the pose.
    const walk: ArmPose = {
      lx: -swing * s.arm + s.armX,
      lo: s.out,
      rx: swing * s.arm + s.armX,
      ro: s.out,
    };
    const pose = this.poseArms(t);
    const k = this.poseW;
    let lx = mix(walk.lx * w, pose.lx, k);
    let lo = mix(walk.lo, pose.lo, k);
    let rx = mix(walk.rx * w, pose.rx, k);
    let ro = mix(walk.ro, pose.ro, k);

    // The pose turns the whole person so the back gets its moment too.
    let yaw = 0;
    const pt = this.poseT;
    if (this.pose === 'tpose') yaw = pt * 0.9;
    else if (this.pose === 'spin') yaw = smooth(0.8, 3.6, pt) * Math.PI * 2 + Math.sin(pt * 0.9) * 0.3;
    else if (this.pose === 'fright') yaw = Math.sin(pt * 0.5) * 0.15;
    else yaw = Math.sin(pt * 0.9) * 0.5;
    if (this.pose === 'fright') this.group.position.x += Math.sin(t * 43) * 0.004 * k;
    if (this.pose === 'dab') this.head.rotation.x += 0.55 * k;
    if (this.pose === 'shrug') this.torso.position.y = Math.max(0, Math.sin(pt * 3)) * 0.03 * k;
    this.group.rotation.y = this.facing + yaw * k;

    if (this.tripT > 0) {
      this.tripT -= dt;
      const tk = Math.sin((1 - Math.max(0, this.tripT) / 0.95) * Math.PI);
      this.torso.rotation.x += tk * 0.95;
      this.hips.position.y -= tk * 0.12;
      const flail = Math.sin(t * 30) * 0.7;
      lx = mix(lx, -1.6 + flail, tk);
      rx = mix(rx, -1.6 - flail, tk);
      lo = mix(lo, 0.9, tk);
      ro = mix(ro, 0.9, tk);
    }
    if (this.flinchT > 0) {
      this.flinchT -= dt;
      const fk = Math.sin((1 - Math.max(0, this.flinchT) / 0.6) * Math.PI);
      this.torso.rotation.x -= fk * 0.3;
      lx = mix(lx, -2.3, fk);
      rx = mix(rx, -2.3, fk);
      lo = mix(lo, 0.2, fk);
      ro = mix(ro, 0.2, fk);
    }
    this.armL.rotation.set(lx, 0, -lo);
    this.armR.rotation.set(rx, 0, ro);

    // Things that are sewn on.
    for (const led of this.leds) {
      const on = Math.sin(t * 5 + led.k * 2.1) > -0.2;
      led.mat.color.copy(led.base).multiplyScalar(on ? 1 : 0.12);
    }
    for (const pupil of this.pupils) {
      const home = pupil.userData.home as THREE.Vector3;
      const jig = 0.4 + w * 1.4;
      pupil.position.set(
        home.x + Math.sin(t * 9 + home.y * 40) * 0.012 * jig,
        home.y - 0.008 + Math.cos(t * 11 + home.x * 30) * 0.012 * jig,
        home.z,
      );
    }
    for (let i = 0; i < this.tinsel.length; i++) {
      const bit = this.tinsel[i] as THREE.Mesh;
      bit.rotation.y += dt * (1 + (i % 5));
      bit.rotation.x = Math.sin(t * 6 + i) * 0.25 * (0.3 + w);
    }
    if (this.noseMat) this.noseMat.emissiveIntensity = 0.5 + Math.max(0, Math.sin(t * 4)) * 1.5;
  }

  private poseArms(t: number): ArmPose {
    const pt = this.poseT;
    switch (this.pose) {
      case 'tada':
        return { lx: 0, lo: 2.35 + Math.sin(pt * 7) * 0.08, rx: 0, ro: 2.35 - Math.sin(pt * 7) * 0.08 };
      case 'tpose':
        return { lx: 0, lo: Math.PI / 2, rx: 0, ro: Math.PI / 2 };
      case 'dab':
        return { lx: -0.3, lo: 2.2, rx: -1.35, ro: -0.95 };
      case 'guns': {
        const a = Math.max(0, Math.sin(pt * 6)) * 0.25;
        const b = Math.max(0, -Math.sin(pt * 6)) * 0.25;
        return { lx: -1.45 - a, lo: 0.12, rx: -1.45 - b, ro: 0.12 };
      }
      case 'spin':
        return { lx: 0, lo: 0.75, rx: 0, ro: 0.75 };
      case 'shrug':
        return { lx: -0.35, lo: 0.6, rx: -0.35, ro: 0.6 };
      case 'fright':
        return { lx: Math.sin(t * 40) * 0.03, lo: 0.04, rx: -Math.sin(t * 40) * 0.03, ro: 0.04 };
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.mats) m.dispose();
    this.design.dispose();
  }
}
