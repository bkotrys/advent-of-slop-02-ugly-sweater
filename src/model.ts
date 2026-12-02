// A reluctant low-poly person in a sweater, and the walk they do.
import * as THREE from 'three';
import { glow } from './glow';
import { type Rng, chance, pick, range } from './rng';
import { COLS, ROWS, type SweaterDesign, knitBump } from './sweater';
import type { Persona } from './text';

export const START_Z = -11;
export const POSE_Z = 2.6;
const HIP_Y = 0.92;
/** The body is wider than it is deep. */
const DEPTH = 0.8;

const SKIN = ['#f1c9a5', '#d9a074', '#a86f48', '#7a4a2b', '#f6d7c0', '#c68a5e'];
const HAIR = ['#2a1a10', '#6b3d14', '#d8b25a', '#9a9a9a', '#b3331e', '#111111'];
const PANTS = ['#2b3350', '#3a3a3a', '#5a4630', '#1f4a3a', '#6b2030', '#c9b48a'];
const LED = [0xff2b2b, 0x2bff5a, 0x3b7bff, 0xffd21f, 0xff4fd8];

// The sweater in profile, hem to neck: radius, then height above the waist. Baggy at the bottom, round at the shoulder.
const OUTLINE: [number, number][] = [
  [0.268, -0.045],
  [0.292, 0],
  [0.3, 0.1],
  [0.296, 0.3],
  [0.286, 0.45],
  [0.275, 0.6],
  [0.24, 0.67],
  [0.16, 0.715],
  [0.09, 0.735],
];
const PROFILE = new THREE.SplineCurve(OUTLINE.map(([r, y]) => new THREE.Vector2(r, y))).getSpacedPoints(30);

/** A sleeve section that shows only part of the sleeve knitting, so two sections make one sleeve. */
function tube(top: number, bottom: number, length: number, v0: number, v1: number): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(top, bottom, length, 16, 1, true);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  return geo;
}

const G = {
  sphere: new THREE.SphereGeometry(1, 20, 14),
  cap: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(1, 1, 14),
  torso: new THREE.LatheGeometry(PROFILE, 40, Math.PI, Math.PI * 2),
  upperArm: tube(0.09, 0.078, 0.29, 0.5, 1),
  foreArm: tube(0.078, 0.066, 0.28, 0.1, 0.5),
  cuff: tube(0.07, 0.07, 0.05, 0, 0.1),
  flop: tube(0.066, 0.088, 0.34, 0, 0.1),
  thigh: new THREE.CylinderGeometry(0.085, 0.07, 0.46, 12),
  shin: new THREE.CylinderGeometry(0.068, 0.055, 0.42, 12),
  neck: new THREE.CylinderGeometry(0.06, 0.07, 0.16, 12),
  collar: new THREE.TorusGeometry(0.095, 0.036, 10, 24),
  turtle: new THREE.CylinderGeometry(0.082, 0.098, 0.11, 20),
  ring: new THREE.TorusGeometry(1, 0.14, 6, 16),
};
const BUMP_BODY = knitBump(COLS, ROWS);
const BUMP_SLEEVE = knitBump(24, 44);

const STYLE_NAMES = ['strut', 'shuffle', 'power', 'robot', 'sneak'] as const;
const POSE_NAMES = ['tada', 'tpose', 'hips', 'dab', 'guns', 'spin', 'shrug', 'flex', 'fright'] as const;
export type Style = (typeof STYLE_NAMES)[number];
export type Pose = (typeof POSE_NAMES)[number];
export const isStyle = (s: string | null): s is Style => STYLE_NAMES.includes(s as Style);
export const isPose = (s: string | null): s is Pose => POSE_NAMES.includes(s as Pose);

interface StyleDef {
  speed: number;
  freq: number;
  leg: number;
  knee: number;
  arm: number;
  sway: number;
  lean: number;
  bob: number;
  /** How the arms hang when they are not swinging: out from the body, forward, bent, folded in. */
  out: number;
  ax: number;
  elbow: number;
  inward: number;
}

const STYLES: Record<Style, StyleDef> = {
  strut: { speed: 2.3, freq: 7, leg: 0.5, knee: 0.9, arm: 0.5, sway: 0.14, lean: 0, bob: 0.03, out: 0.14, ax: 0, elbow: 0.25, inward: 0 },
  // Arms folded over the sweater. It does not help.
  shuffle: { speed: 1.6, freq: 10, leg: 0.2, knee: 0.3, arm: 0.05, sway: 0.03, lean: 0.26, bob: 0.01, out: 0.12, ax: -0.3, elbow: 1.2, inward: 0.9 },
  power: { speed: 2.9, freq: 8.5, leg: 0.7, knee: 1.2, arm: 0.9, sway: 0.08, lean: -0.08, bob: 0.05, out: 0.3, ax: 0, elbow: 1.0, inward: 0 },
  robot: { speed: 1.9, freq: 6, leg: 0.45, knee: 0.5, arm: 0.5, sway: 0, lean: 0, bob: 0, out: 0.06, ax: 0, elbow: 1.57, inward: 0 },
  sneak: { speed: 1.7, freq: 5, leg: 0.75, knee: 1.4, arm: 0.1, sway: 0.05, lean: 0.22, bob: 0.09, out: 0.3, ax: -0.5, elbow: 1.8, inward: 0.2 },
};

// Shoulder: x swings forward (negative) and back, y turns a raised arm forward, o lifts it out from the body.
// Elbow: e bends the forearm forward, i folds it in toward the body.
const ARM_KEYS = ['lx', 'ly', 'lo', 'le', 'li', 'rx', 'ry', 'ro', 're', 'ri'] as const;
type ArmPose = Record<(typeof ARM_KEYS)[number], number>;
const REST: ArmPose = { lx: 0, ly: 0, lo: 0, le: 0, li: 0, rx: 0, ry: 0, ro: 0, re: 0, ri: 0 };

const mix = THREE.MathUtils.lerp;
const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
function blend(a: ArmPose, b: Partial<ArmPose>, k: number): ArmPose {
  const out = { ...a };
  for (const key of ARM_KEYS) {
    const to = b[key];
    if (to !== undefined) out[key] = mix(a[key], to, k);
  }
  return out;
}

/** A point on the sweater: angle around the body (0 is the front) and how far up the knitting (0 hem, 1 neck). */
function surf(theta: number, v: number, out = 0): THREE.Vector3 {
  const f = THREE.MathUtils.clamp(v, 0, 1) * (PROFILE.length - 1);
  const i = Math.min(PROFILE.length - 2, Math.floor(f));
  const p = (PROFILE[i] as THREE.Vector2).clone().lerp(PROFILE[i + 1] as THREE.Vector2, f - i);
  return new THREE.Vector3(Math.sin(theta) * (p.x + out), p.y, Math.cos(theta) * (p.x + out) * DEPTH);
}
const cellTheta = (c: number): number => ((c + 0.5) / COLS - 0.5) * Math.PI * 2;
const cellV = (r: number): number => 1 - (r + 0.5) / ROWS;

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
  private readonly foreL = new THREE.Group();
  private readonly foreR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly shinL = new THREE.Group();
  private readonly shinR = new THREE.Group();
  private readonly flop = new THREE.Group();
  private readonly eyes: THREE.Group[] = [];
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
  private readonly blink: number;

  constructor(
    readonly design: SweaterDesign,
    readonly persona: Persona,
    rng: Rng,
    startZ = START_Z,
    want: { style?: Style; pose?: Pose } = {},
  ) {
    this.z = startZ;
    this.style = want.style ?? pick(rng, ['strut', 'strut', 'shuffle', 'power', 'robot', 'sneak'] as const);
    this.pose = want.pose ?? pick(rng, POSE_NAMES);
    this.tripAt = chance(rng, 0.35) ? range(rng, Math.max(startZ + 1, -7), -0.5) : Infinity;
    this.wobble = persona.tall === true ? 0.12 : 0;
    this.blink = rng();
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

  /** Acrylic: a knitted surface with a fuzzy edge where the light catches it. */
  private knit(map: THREE.Texture, bump: THREE.Texture): THREE.MeshPhysicalMaterial {
    const m = new THREE.MeshPhysicalMaterial({
      map,
      bumpMap: bump,
      bumpScale: 2,
      roughness: 0.95,
      sheen: 1,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0.14, 0.14, 0.14),
      side: THREE.DoubleSide,
    });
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
    const skin = this.mat(pick(rng, SKIN), { roughness: 0.65 });
    const pants = this.mat(pick(rng, PANTS));
    const shoes = this.mat(pick(rng, ['#111111', '#f4f4f4', '#6b2a12', '#d11a2a']), { roughness: 0.5 });
    const dark = this.mat('#15110f');
    const white = this.mat('#fbfbf4', { roughness: 0.4 });
    const hairMat = this.mat(pick(rng, HAIR));
    const body = this.knit(d.body, BUMP_BODY);
    const sleeveL = this.knit(d.sleeveL, BUMP_SLEEVE);
    const sleeveR = this.knit(d.sleeveR, BUMP_SLEEVE);
    const trim = this.mat(d.palette[1] as string, { roughness: 1 });

    this.group.scale.setScalar(p.tall === true ? 1.14 : range(rng, 0.9, 1.03));
    this.group.add(this.hips);
    this.hips.position.y = HIP_Y;
    this.add(this.hips, G.sphere, pants, [0, -0.03, 0], [0.2, 0.13, 0.155]);

    for (const [leg, shin, side] of [
      [this.legL, this.shinL, -1],
      [this.legR, this.shinR, 1],
    ] as const) {
      leg.position.set(side * 0.11, 0, 0);
      this.add(leg, G.thigh, pants, [0, -0.22, 0]);
      shin.position.y = -0.45;
      this.add(shin, G.sphere, pants, [0, 0, 0], 0.07);
      this.add(shin, G.shin, pants, [0, -0.21, 0]);
      this.add(shin, G.box, shoes, [0, -0.432, 0.03], [0.115, 0.075, 0.19]);
      this.add(shin, G.sphere, shoes, [0, -0.435, 0.125], [0.058, 0.04, 0.075]);
      leg.add(shin);
      this.hips.add(leg);
    }

    this.hips.add(this.torso);
    this.add(this.torso, G.torso, body, [0, 0, 0], [1, 1, DEPTH]);
    if (chance(rng, 0.3)) this.add(this.torso, G.turtle, trim, [0, 0.775, 0], [1, 1, DEPTH]);
    else this.add(this.torso, G.collar, trim, [0, 0.738, 0], [1, DEPTH, 1]).rotation.x = Math.PI / 2;
    this.add(this.torso, G.neck, skin, [0, 0.8, 0]);

    const long = d.features.has('longsleeve');
    for (const [arm, fore, side, mat] of [
      [this.armL, this.foreL, -1, sleeveL],
      [this.armR, this.foreR, 1, sleeveR],
    ] as const) {
      arm.position.set(side * 0.262, 0.6, 0);
      this.add(arm, G.sphere, mat, [0, 0, 0], 0.097);
      this.add(arm, G.upperArm, mat, [0, -0.145, 0]);
      fore.position.y = -0.29;
      this.add(fore, G.sphere, mat, [0, 0, 0], 0.079);
      this.add(fore, G.foreArm, mat, [0, -0.14, 0]);
      if (long && side === 1) {
        // The sleeve keeps going after the arm stops.
        this.flop.position.y = -0.27;
        this.add(this.flop, G.flop, mat, [0, -0.17, 0], [1, 1, 0.5]);
        fore.add(this.flop);
      } else {
        this.add(fore, G.cuff, mat, [0, -0.3, 0]);
        this.add(fore, G.sphere, skin, [0, -0.35, 0], [0.05, 0.062, 0.042]);
        this.add(fore, G.sphere, skin, [-side * 0.03, -0.335, 0.025], 0.022);
      }
      arm.add(fore);
      this.torso.add(arm);
    }

    // Head.
    this.head.position.y = 0.96;
    this.torso.add(this.head);
    this.add(this.head, G.sphere, skin, [0, 0, 0], [0.165, 0.18, 0.165]);
    this.add(this.head, G.sphere, skin, [0, -0.015, 0.165], 0.024);
    const mood = pick(rng, ['worried', 'worried', 'dead', 'smug'] as const);
    for (const side of [-1, 1]) {
      this.add(this.head, G.sphere, skin, [side * 0.165, -0.005, 0], [0.022, 0.038, 0.03]);
      const eye = new THREE.Group();
      eye.position.set(side * 0.06, 0.03, 0.147);
      this.add(eye, G.sphere, white, [0, 0, 0], [0.031, 0.034, 0.016]);
      this.add(eye, G.sphere, dark, [side * (mood === 'smug' ? 0.008 : -0.003), mood === 'dead' ? -0.008 : 0, 0.012], 0.015);
      this.head.add(eye);
      this.eyes.push(eye);
      const brow = this.add(this.head, G.box, dark, [side * 0.06, 0.082, 0.155], [0.06, 0.013, 0.013]);
      brow.rotation.z = mood === 'worried' ? -side * 0.35 : mood === 'smug' ? side * 0.15 : 0;
    }
    const mouth = this.add(this.head, G.box, dark, [0, -0.075, 0.155], [0.06, 0.013, 0.013]);
    if (mood === 'smug') mouth.rotation.z = 0.25;
    if (mood === 'worried') mouth.scale.x = 0.035;

    if (p.santa === true) {
      const red = this.mat('#c21f2e', { roughness: 1 });
      const fluff = this.mat('#fbfbf4', { roughness: 1 });
      this.add(this.head, G.cap, red, [0, 0.045, 0], 0.178);
      const tip = this.add(this.head, G.cone, red, [0.07, 0.25, -0.03], [0.1, 0.24, 0.1]);
      tip.rotation.z = -0.7;
      this.add(this.head, G.sphere, fluff, [0.17, 0.3, -0.03], 0.042);
      this.add(this.head, G.ring, fluff, [0, 0.055, 0], 0.17).rotation.x = Math.PI / 2;
      this.add(this.head, G.sphere, fluff, [0, -0.125, 0.09], [0.135, 0.13, 0.09]);
    } else {
      const hair = pick(rng, ['bald', 'short', 'short', 'bun', 'long', 'beanie'] as const);
      if (hair !== 'bald') {
        const capMat = hair === 'beanie' ? this.mat(d.palette[2] as string, { roughness: 1 }) : hairMat;
        const cap = this.add(this.head, G.cap, capMat, [0, 0.03, -0.012], hair === 'beanie' ? 0.185 : 0.176);
        cap.rotation.x = -0.28;
        if (hair === 'bun') this.add(this.head, G.sphere, hairMat, [0, 0.2, -0.06], 0.068);
        if (hair === 'long') this.add(this.head, G.sphere, hairMat, [0, -0.07, -0.09], [0.172, 0.21, 0.105]);
        if (hair === 'beanie') this.add(this.head, G.sphere, trim, [0, 0.22, -0.07], 0.052);
      }
      if (chance(rng, 0.3)) {
        const frame = this.mat('#1a1a1a', { metalness: 0.4 });
        for (const side of [-1, 1]) this.add(this.head, G.ring, frame, [side * 0.06, 0.03, 0.163], 0.038);
        this.add(this.head, G.box, frame, [0, 0.035, 0.163], [0.045, 0.008, 0.008]);
      }
      if (chance(rng, 0.28)) this.add(this.head, G.box, hairMat, [0, -0.045, 0.158], [0.09, 0.024, 0.02]);
    }

    this.decorate(rng);
  }

  private decorate(rng: Rng): void {
    const d = this.design;
    const f = d.features;
    if (f.has('lights')) {
      const n = 22;
      for (let i = 0; i < n; i++) {
        const base = glow(LED[i % LED.length] as number, 2.7);
        const mat = new THREE.MeshBasicMaterial({ color: base });
        this.mats.push(mat);
        this.leds.push({ mat, base, k: i });
        const pos = surf((i / n) * Math.PI * 2, 0.6 + (i % 2) * 0.1, 0.012);
        this.add(this.torso, G.sphere, mat, [pos.x, pos.y, pos.z], 0.022);
      }
    }
    if (f.has('pompoms')) {
      for (let i = 0; i < 8; i++) {
        const mat = this.mat(pick(rng, d.palette), { roughness: 1 });
        const pos = surf(range(rng, -1.1, 1.1), range(rng, 0.16, 0.72), 0.02);
        this.add(this.torso, G.sphere, mat, [pos.x, pos.y, pos.z], range(rng, 0.035, 0.06));
      }
    }
    if (f.has('tinsel')) {
      const gold = this.mat('#ffd76a', { metalness: 0.9, roughness: 0.25, emissive: '#5a4300' });
      const silver = this.mat('#e8f1ff', { metalness: 0.9, roughness: 0.2, emissive: '#2a3340' });
      for (let i = 0; i < 48; i++) {
        const pos = surf((i / 48) * Math.PI * 2, 0.03, 0.012);
        const bit = this.add(this.torso, G.box, i % 2 === 0 ? gold : silver, [pos.x, pos.y - 0.06, pos.z], [0.014, range(rng, 0.09, 0.17), 0.004]);
        bit.rotation.y = rng() * 3;
        this.tinsel.push(bit);
      }
    }
    if (f.has('googly')) {
      const white = this.mat('#ffffff', { roughness: 0.25 });
      const black = this.mat('#050505', { roughness: 0.25 });
      for (const [c, r] of d.eyes) {
        const theta = cellTheta(c);
        const pos = surf(theta, cellV(r), 0.005);
        const eye = this.add(this.torso, G.sphere, white, [pos.x, pos.y, pos.z], [0.05, 0.05, 0.022]);
        eye.rotation.y = theta;
        const pupil = this.add(this.torso, G.sphere, black, [pos.x, pos.y, pos.z], [0.024, 0.024, 0.012]);
        pupil.userData.home = surf(theta, cellV(r), 0.024);
        pupil.rotation.y = theta;
        this.pupils.push(pupil);
      }
    }
    if (f.has('nose')) {
      const [c, r] = d.nose;
      this.noseMat = this.mat('#ff1a1a', { emissive: glow('#ff2a2a', 1), emissiveIntensity: 1, roughness: 0.3 });
      const pos = surf(cellTheta(c), cellV(r), 0.02);
      this.add(this.torso, G.sphere, this.noseMat, [pos.x, pos.y, pos.z], 0.05);
    }
    if (f.has('bells')) {
      const gold = this.mat('#f2c21b', { metalness: 0.85, roughness: 0.3 });
      for (let i = 0; i < 9; i++) {
        const pos = surf(-1.2 + i * 0.3, 0.12, 0.025);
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
    const k = this.poseW;
    const pt = this.poseT;
    let swing = Math.sin(this.phase);
    const lift = Math.cos(this.phase);
    if (this.style === 'robot' && this.state === 'enter') swing = Math.round(swing * 1.5) / 1.5;

    // Legs and hips. The knee bends while its leg comes forward.
    const scared = this.pose === 'fright' ? k : 0;
    const shake = Math.sin(t * 38) * 0.05 * scared;
    this.legL.rotation.x = swing * s.leg * w + shake - 0.12 * scared;
    this.legR.rotation.x = -swing * s.leg * w - shake - 0.12 * scared;
    this.legL.rotation.z = -0.05 * scared;
    this.legR.rotation.z = 0.05 * scared;
    this.shinL.rotation.x = Math.max(0, -lift) * s.knee * w + 0.3 * scared;
    this.shinR.rotation.x = Math.max(0, lift) * s.knee * w + 0.3 * scared;
    this.hips.position.y = HIP_Y + Math.abs(lift) * s.bob * w - 0.03 * scared;
    this.hips.rotation.z = swing * s.sway * w + Math.sin(t * 2.2) * this.wobble;
    this.torso.position.y = 0;
    this.torso.rotation.z = -swing * s.sway * 0.6 * w - Math.sin(t * 2.2 + 1) * this.wobble * 1.4;
    this.torso.rotation.x = s.lean * w;
    this.torso.rotation.y = swing * 0.12 * w;
    this.head.rotation.set(s.lean * 0.6 * w, Math.sin(t * 0.7 + this.phase * 0.1) * 0.15, 0);

    // Arms: the walk, blended into the pose.
    const fwdL = Math.max(0, swing);
    const fwdR = Math.max(0, -swing);
    let arms: ArmPose = {
      lx: -swing * s.arm * w + s.ax,
      ly: 0,
      lo: s.out,
      le: s.elbow + fwdL * 0.5 * s.arm * w,
      li: s.inward,
      rx: swing * s.arm * w + s.ax,
      ry: 0,
      ro: s.out,
      re: s.elbow + fwdR * 0.5 * s.arm * w,
      ri: s.inward,
    };
    arms = blend(arms, { ...REST, ...this.poseArms(t) }, k);

    // The pose turns the whole person so the back gets its moment too.
    let yaw = 0;
    if (this.pose === 'tpose') yaw = pt * 0.9;
    else if (this.pose === 'spin') yaw = smooth(0.8, 3.6, pt) * Math.PI * 2 + Math.sin(pt * 0.9) * 0.3;
    else if (this.pose === 'fright') yaw = Math.sin(pt * 0.5) * 0.15;
    else yaw = Math.sin(pt * 0.9) * 0.5;
    if (this.pose === 'fright') this.group.position.x += Math.sin(t * 43) * 0.004 * k;
    if (this.pose === 'dab') {
      this.head.rotation.x += 0.5 * k;
      this.head.rotation.z -= 0.35 * k;
      this.torso.rotation.z += 0.22 * k;
    }
    if (this.pose === 'hips') this.hips.rotation.z += Math.sin(pt * 2.2) * 0.1 * k;
    if (this.pose === 'flex') this.torso.rotation.y += Math.sin(pt * 2.5) * 0.25 * k;
    if (this.pose === 'shrug') this.torso.position.y = Math.max(0, Math.sin(pt * 3)) * 0.03 * k;
    this.group.rotation.y = this.facing + yaw * k;

    if (this.tripT > 0) {
      this.tripT -= dt;
      const tk = Math.sin((1 - Math.max(0, this.tripT) / 0.95) * Math.PI);
      this.torso.rotation.x += tk * 0.95;
      this.hips.position.y -= tk * 0.12;
      const flail = Math.sin(t * 30) * 0.7;
      arms = blend(arms, { lx: -1.6 + flail, rx: -1.6 - flail, lo: 0.9, ro: 0.9, le: 0.3, re: 0.3, li: 0, ri: 0 }, tk);
    }
    if (this.flinchT > 0) {
      this.flinchT -= dt;
      const fk = Math.sin((1 - Math.max(0, this.flinchT) / 0.6) * Math.PI);
      this.torso.rotation.x -= fk * 0.3;
      arms = blend(arms, { lx: -1.1, rx: -1.1, lo: 0.25, ro: 0.25, le: 1.9, re: 1.9, li: 0.5, ri: 0.5, ly: 0, ry: 0 }, fk);
    }
    this.armL.rotation.set(arms.lx, arms.ly, -arms.lo);
    this.armR.rotation.set(arms.rx, arms.ry, arms.ro);
    this.foreL.rotation.set(-arms.le, 0, arms.li);
    this.foreR.rotation.set(-arms.re, 0, -arms.ri);
    this.flop.rotation.set(Math.sin(this.phase - 1.1) * 0.9 * w + Math.sin(t * 2.3) * 0.12, 0, Math.sin(t * 1.7) * 0.1);

    const blinking = (t * 0.31 + this.blink) % 1 < 0.035;
    for (const eye of this.eyes) eye.scale.y = blinking ? 0.12 : 1;

    // Things that are sewn on.
    for (const led of this.leds) {
      const on = Math.sin(t * 5 + led.k * 2.1) > -0.2;
      led.mat.color.copy(led.base).multiplyScalar(on ? 1 : 0.03);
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
    if (this.noseMat) this.noseMat.emissiveIntensity = 0.3 + Math.max(0, Math.sin(t * 4)) * 3.6;
  }

  private poseArms(t: number): Partial<ArmPose> {
    const pt = this.poseT;
    switch (this.pose) {
      case 'tada': {
        const jazz = Math.sin(pt * 14) * 0.3;
        return { lo: 2.3, ro: 2.3, le: 0.15, re: 0.15, li: jazz, ri: -jazz };
      }
      case 'tpose':
        return { lo: Math.PI / 2, ro: Math.PI / 2 };
      case 'hips':
        return { lx: 0.25, rx: 0.25, lo: 0.9, ro: 0.9, li: 1.7, ri: 1.7 };
      case 'dab':
        return { lo: 2.15, ro: -2.0, ry: 0.7, ri: 0.5 };
      case 'guns': {
        const a = Math.max(0, Math.sin(pt * 6)) * 0.35;
        const b = Math.max(0, -Math.sin(pt * 6)) * 0.35;
        return { lx: -0.35, rx: -0.35, lo: 0.25, ro: 0.25, le: 1.3 + a, re: 1.3 + b };
      }
      case 'spin':
        return { lo: 1.0, ro: 1.0, le: 0.25, re: 0.25 };
      case 'shrug':
        return { lx: -0.1, rx: -0.1, lo: 0.45, ro: 0.45, le: 1.5, re: 1.5, li: -0.7, ri: -0.7 };
      case 'flex': {
        const pump = Math.max(0, Math.sin(pt * 5)) * 0.25;
        return { lo: 1.6, ro: 1.6, li: -1.8 - pump, ri: -1.8 - pump };
      }
      case 'fright': {
        const tremble = Math.sin(t * 40) * 0.03;
        return { lx: tremble, rx: -tremble, lo: 0.05, ro: 0.05, le: 0.15, re: 0.15 };
      }
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.mats) m.dispose();
    this.design.dispose();
  }
}
