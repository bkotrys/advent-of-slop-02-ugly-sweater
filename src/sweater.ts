// Knits one ugly sweater: a grid of stitches drawn to a canvas, plus the list of things sewn on top.
import * as THREE from 'three';
import { type Rng, chance, int, pick } from './rng';
import { CARE, FIBRES, SLOGANS, SWEATER_A, SWEATER_B, type Slogan } from './text';

export const COLS = 80;
export const ROWS = 56;
const S = 12; // pixels per stitch

export type Feature =
  | 'lights'
  | 'pompoms'
  | 'tinsel'
  | 'googly'
  | 'nose'
  | 'bells'
  | 'oddsleeve'
  | 'longsleeve'
  | 'typo';

export type MotifId = 'reindeer' | 'tree' | 'snowman' | 'cat' | 'dino' | 'fishbone' | 'heart' | 'wifi';

interface Motif {
  id: MotifId;
  label: string;
  rows: string[];
  eyes: [number, number][];
  nose?: [number, number];
}

// '#' light, 'x' dark, 'o' second accent, '+' first accent, '.' nothing.
const MOTIFS: Motif[] = [
  {
    id: 'reindeer',
    label: 'reindeer, five legs',
    rows: [
      '.........x.x.x',
      '..........xxx.',
      '..........##..',
      '.........####o',
      '.........###..',
      '#.......###...',
      '.##########...',
      '..#########...',
      '..#########...',
      '..#.#.#.#.#...',
      '..#.#.#.#.#...',
      '..#.#.#.#.#...',
    ],
    eyes: [[11, 3]],
    nose: [13, 3],
  },
  {
    id: 'tree',
    label: 'tree, slightly on fire',
    rows: [
      '.....o.....',
      '.....+.....',
      '....+++....',
      '...+++++...',
      '....+++....',
      '...++o++...',
      '..+++++++..',
      '...+++++...',
      '..+o+++++..',
      '.+++++++o+.',
      '+++++++++++',
      '.....x.....',
      '.....x.....',
    ],
    eyes: [
      [4, 6],
      [6, 6],
    ],
  },
  {
    id: 'snowman',
    label: 'snowman, melting',
    rows: [
      '....xxx....',
      '....xxx....',
      '...xxxxx...',
      '....###....',
      '...#x#x#...',
      '...##o##...',
      '....###....',
      '...#####...',
      '..###x###..',
      '..###x###..',
      '.#########.',
      '###########',
      '###########',
    ],
    eyes: [
      [4, 4],
      [6, 4],
    ],
    nose: [5, 5],
  },
  {
    id: 'cat',
    label: 'cat, judging you',
    rows: [
      '#.........#',
      '##.......##',
      '###########',
      '###########',
      '##x#####x##',
      '###########',
      '#####o#####',
      '###x#x#x###',
      '####xxx####',
      '.#########.',
    ],
    eyes: [
      [2, 4],
      [8, 4],
    ],
    nose: [5, 6],
  },
  {
    id: 'dino',
    label: 'dinosaur in a hat',
    rows: [
      '.......oo....',
      '......oooo#..',
      '.....#######.',
      '.....##x####.',
      '.....#######.',
      '.....####....',
      '....#####xx..',
      '#..######....',
      '##.#######...',
      '##########...',
      '.########....',
      '..######.....',
      '..##..##.....',
      '..###.###....',
    ],
    eyes: [[7, 3]],
  },
  {
    id: 'fishbone',
    label: 'fish, already eaten',
    rows: [
      '.........#...',
      '#...#.#.#.##.',
      '##..#.#.#.#x#',
      '.###########.',
      '##..#.#.#.###',
      '#...#.#.#.##.',
      '.........#...',
    ],
    eyes: [[11, 2]],
  },
  {
    id: 'heart',
    label: 'heart, broken',
    rows: [
      '.oo.....oo.',
      'oooo...oooo',
      'oooo.x.oooo',
      'ooooo.xoooo',
      'oooo.xooooo',
      '.oooo.xooo.',
      '..oo.xooo..',
      '...oo.oo...',
      '....ooo....',
      '.....o.....',
    ],
    eyes: [
      [2, 2],
      [8, 2],
    ],
  },
  {
    id: 'wifi',
    label: 'Wi-Fi, no signal',
    rows: [
      '..#######..',
      '.#.......#.',
      '#..#####..#',
      '..#.....#..',
      '....###....',
      '...#...#...',
      '.....o.....',
      '.....o.....',
    ],
    eyes: [
      [3, 5],
      [7, 5],
    ],
  },
];

// Base, first accent, second accent, light, dark.
const PALETTES: string[][] = [
  ['#c21f2e', '#0e6b3a', '#f2c21b', '#fff6e0', '#17324d'],
  ['#0e6b3a', '#c21f2e', '#ff8ad1', '#fff6e0', '#3b1d0f'],
  ['#7a3fb0', '#f28c1b', '#27c9b8', '#fdf3d0', '#2a1040'],
  ['#c9a36b', '#7b4a1e', '#e84a1f', '#fff6e0', '#3a2a1a'],
  ['#ff5fa8', '#27b34a', '#ffe135', '#ffffff', '#5b1040'],
  ['#1f57c2', '#d8d8d8', '#e8232f', '#ffffff', '#0b1d45'],
  ['#b5c918', '#d1178a', '#18b5c9', '#fffbe0', '#2f3505'],
  ['#e8611c', '#5a2d82', '#39d353', '#fff1d6', '#3d1505'],
];

const FONT: Record<string, string> = {
  A: '010101111101101',
  B: '110101110101110',
  C: '011100100100011',
  D: '110101101101110',
  E: '111100110100111',
  F: '111100110100100',
  G: '011100101101011',
  H: '101101111101101',
  I: '111010010010111',
  J: '001001001101010',
  K: '101101110101101',
  L: '100100100100111',
  M: '101111111101101',
  N: '110101101101101',
  O: '010101101101010',
  P: '110101110100100',
  Q: '010101101110011',
  R: '110101110101101',
  S: '011100010001110',
  T: '111010010010010',
  U: '101101101101111',
  V: '101101101101010',
  W: '101101111111101',
  X: '101101010101101',
  Y: '101101010010010',
  Z: '111001010100111',
  '!': '010010010000010',
  '?': '110001010000010',
};

const BANDS: ((x: number, y: number, h: number) => boolean)[] = [
  (x, y) => (x + y) % 6 === 0 || (x - y + 600) % 6 === 0,
  (x, y, h) => Math.abs((x % 8) - 4) + Math.abs(y - (h - 1) / 2) <= 2,
  (x, y) => ((x >> 1) + (y >> 1)) % 2 === 0,
  (x, y) => x % 4 === 0 && y % 2 === 0,
  (x, y) => (x + (y % 2) * 2) % 4 < 2 && y % 3 !== 2,
];

function shade(hex: string, f: number): string {
  return `#${new THREE.Color(hex).multiplyScalar(f).getHexString()}`;
}

function renderStitches(grid: Uint8Array, cols: number, rows: number, palette: string[], rng: Rng): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = cols * S;
  canvas.height = rows * S;
  const g = canvas.getContext('2d');
  if (g === null) throw new Error('No 2D canvas');
  const gaps = palette.map((p) => shade(p, 0.5));
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      g.fillStyle = gaps[grid[x + y * cols] ?? 0] as string;
      g.fillRect(x * S, y * S, S, S);
    }
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = S * 0.36;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      g.strokeStyle = palette[grid[x + y * cols] ?? 0] as string;
      const px = x * S;
      const py = y * S;
      g.beginPath();
      g.moveTo(px + S * 0.2, py + S * 0.05);
      g.lineTo(px + S * 0.5, py + S * 0.85);
      g.lineTo(px + S * 0.8, py + S * 0.05);
      g.stroke();
    }
  }
  // Fuzz, because this is acrylic.
  g.lineWidth = 1;
  for (let i = 0; i < cols * rows * 0.6; i++) {
    const px = rng() * canvas.width;
    const py = rng() * canvas.height;
    g.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + (rng() - 0.5) * 9, py + (rng() - 0.5) * 9);
    g.stroke();
  }
  return canvas;
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** One stitch as a height map, tiled over the sweater so the knitting catches the light. */
let stitchTile: HTMLCanvasElement | undefined;
export function knitBump(cols: number, rows: number): THREE.CanvasTexture {
  if (stitchTile === undefined) {
    stitchTile = document.createElement('canvas');
    stitchTile.width = stitchTile.height = 32;
    const g = stitchTile.getContext('2d');
    if (g === null) throw new Error('No 2D canvas');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 32, 32);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [width, grey] of [
      [14, '#3a3a3a'],
      [10, '#8a8a8a'],
      [5, '#ffffff'],
    ] as const) {
      g.lineWidth = width;
      g.strokeStyle = grey;
      g.beginPath();
      g.moveTo(6.4, 1.6);
      g.lineTo(16, 27.2);
      g.lineTo(25.6, 1.6);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(stitchTile);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(cols, rows);
  tex.anisotropy = 8;
  return tex;
}

function sleeveCanvas(palette: string[], odd: boolean, rng: Rng): HTMLCanvasElement {
  const cols = 24;
  const rows = 44;
  const grid = new Uint8Array(cols * rows);
  const stripe = int(rng, 3, 7);
  const order = odd ? [2, 2, 3, 2] : [0, 1, 0, 3];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let c = order[Math.floor(y / stripe) % order.length] ?? 0;
      if (odd && (x + y * 3) % 7 === 0) c = 4;
      if (y >= rows - 5) c = x % 2 === 0 ? 1 : 4;
      grid[x + y * cols] = c;
    }
  }
  return renderStitches(grid, cols, rows, palette, rng);
}

export interface SweaterDesign {
  name: string;
  composition: string;
  care: string;
  palette: string[];
  motif: MotifId;
  motifLabel: string;
  slogan: Slogan;
  features: Set<Feature>;
  /** Stitch positions (column, row) of things sewn on the front motif. */
  eyes: [number, number][];
  nose: [number, number];
  canvas: HTMLCanvasElement;
  body: THREE.CanvasTexture;
  sleeveL: THREE.CanvasTexture;
  sleeveR: THREE.CanvasTexture;
  dispose(): void;
}

export function makeSweater(rng: Rng, force: Feature[] = []): SweaterDesign {
  const palette = pick(rng, PALETTES);
  const grid = new Uint8Array(COLS * ROWS);
  const set = (x: number, y: number, c: number): void => {
    if (y < 0 || y >= ROWS) return;
    grid[(((x % COLS) + COLS) % COLS) + y * COLS] = c;
  };
  const band = (y0: number, y1: number, fn: (x: number, y: number) => number): void => {
    for (let y = y0; y < y1; y++) for (let x = 0; x < COLS; x++) set(x, y, fn(x, y - y0));
  };
  const stamp = (m: Motif, x0: number, y0: number): void => {
    const colour: Record<string, number> = { '#': 3, x: 4, o: 2, '+': 1 };
    m.rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const c = colour[ch];
        if (c !== undefined) set(x0 + x, y0 + y, c);
      });
    });
  };

  const top = pick(rng, BANDS);
  const bottom = pick(rng, BANDS);
  const topBg = pick(rng, [0, 4, 1]);
  band(0, 4, (x) => (x % 2 === 0 ? 1 : 4));
  band(4, 6, (x, y) => ((x + y) % 2 === 0 ? 2 : 3));
  band(6, 12, (x, y) => (top(x, y, 6) ? 3 : topBg));
  for (let i = 0; i < 60; i++) set(int(rng, 0, COLS), int(rng, 12, 34), 3);

  const motif = pick(rng, MOTIFS);
  const mw = (motif.rows[0] ?? '').length;
  const mh = motif.rows.length;
  const mx = COLS / 2 - Math.floor(mw / 2);
  const my = 12 + Math.floor((22 - mh) / 2);
  for (let y = my - 1; y <= my + mh; y++) for (let x = mx - 1; x <= mx + mw; x++) if (y >= 12 && y < 34) set(x, y, 0);
  stamp(motif, mx, my);
  // A different animal on the back. Nobody checks the back.
  const back = pick(rng, MOTIFS);
  stamp(back, -Math.floor((back.rows[0] ?? '').length / 2), 12 + Math.floor((22 - back.rows.length) / 2));

  band(34, 36, (x) => (x % 2 === 0 ? 2 : 3));
  band(36, 48, () => 4);
  const slogan = pick(rng, SLOGANS);
  slogan.lines.forEach((line, i) => {
    const y0 = slogan.lines.length === 1 ? 40 : 37 + i * 6;
    const x0 = COLS / 2 - Math.floor((line.length * 4 - 1) / 2);
    [...line].forEach((ch, k) => {
      const bits = FONT[ch];
      if (bits === undefined) return;
      for (let b = 0; b < 15; b++) if (bits[b] === '1') set(x0 + k * 4 + (b % 3), y0 + Math.floor(b / 3), 3);
    });
  });
  band(48, 52, (x, y) => (bottom(x, y, 4) ? 2 : 0));
  band(52, 56, (x) => (x % 2 === 0 ? 1 : 4));

  const features = new Set<Feature>();
  const odds: [Feature, number][] = [
    ['lights', 0.45],
    ['pompoms', 0.4],
    ['tinsel', 0.35],
    ['googly', 0.5],
    ['nose', 0.35],
    ['bells', 0.3],
    ['oddsleeve', 0.35],
    ['longsleeve', 0.25],
  ];
  for (const [f, p] of odds) if (chance(rng, p)) features.add(f);
  while (features.size < 2) features.add(pick(rng, odds)[0]);
  for (const f of force) features.add(f);
  if (slogan.typo === true) features.add('typo');

  const canvas = renderStitches(grid, COLS, ROWS, palette, rng);
  const body = texture(canvas);
  const oddPalette = pick(
    rng,
    PALETTES.filter((p) => p !== palette),
  );
  const sleeveL = texture(sleeveCanvas(palette, false, rng));
  const sleeveR = features.has('oddsleeve')
    ? texture(sleeveCanvas(oddPalette, true, rng))
    : texture(sleeveCanvas(palette, false, rng));

  const a = int(rng, 40, 80);
  const b = int(rng, 5, 96 - a);
  const fibreA = pick(rng, FIBRES);
  const fibreB = pick(
    rng,
    FIBRES.filter((f) => f !== fibreA),
  );
  const second = pick(rng, SWEATER_B);

  return {
    name: `${pick(rng, SWEATER_A)}${second.startsWith(',') ? '' : ' '}${second}`,
    composition: `${a}% acrylic, ${b}% ${fibreA}, ${100 - a - b}% ${fibreB}`,
    care: pick(rng, CARE),
    palette,
    motif: motif.id,
    motifLabel: motif.label,
    slogan,
    features,
    eyes: motif.eyes.map(([x, y]) => [mx + x, my + y]),
    nose: motif.nose ? [mx + motif.nose[0], my + motif.nose[1]] : [COLS / 2, my + Math.floor(mh / 2)],
    canvas,
    body,
    sleeveL,
    sleeveR,
    dispose() {
      body.dispose();
      sleeveL.dispose();
      sleeveR.dispose();
    },
  };
}
