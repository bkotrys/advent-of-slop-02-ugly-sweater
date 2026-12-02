// Community Hall B: a school gym with a runway in it.
import * as THREE from 'three';
import { glow } from './glow';
import { type Rng, chance, pick, range } from './rng';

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

export interface Stage {
  /** Things a tomato can land on. */
  solids: THREE.Object3D[];
  key: THREE.SpotLight;
  /** The gym scoreboard shows the last final score. */
  score(text: string): void;
  update(t: number, dt: number, excitement: number): void;
}

const FESTIVE = ['#e23b3b', '#2fbf5b', '#ffd23f', '#f4f4f4', '#3b7bff', '#ff6fb5'];
const WARM = '#ffd9a0';
/** A lit sign: bright, but it must stay readable. */
const SIGN = 1.5;

export function buildStage(scene: THREE.Scene, rng: Rng, calm: boolean): Stage {
  scene.background = new THREE.Color('#0b0a12');
  scene.fog = new THREE.Fog('#0b0a12', 24, 52);
  const solids: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();

  // Every small bulb in the hall is one instance of the same sphere.
  // mode 0: chase along the runway. 1: twinkle. 2: marquee around the curtain.
  const bulbs: { p: THREE.Vector3; c: THREE.Color; size: number; mode: 0 | 1 | 2; k: number }[] = [];
  const bulb = (p: THREE.Vector3, c: string, size: number, mode: 0 | 1 | 2, k: number): void => {
    bulbs.push({ p, c: glow(c), size, mode, k });
  };
  /** A point on a string hung between two hooks. */
  const hang = (a: THREE.Vector3, b: THREE.Vector3, sag: number, s: number): THREE.Vector3 =>
    a.clone().lerp(b, s).add(new THREE.Vector3(0, -sag * 4 * s * (1 - s), 0));
  const wireMat = new THREE.LineBasicMaterial({ color: '#1a1a1a' });
  const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number): void => {
    const pts = Array.from({ length: 25 }, (_, i) => hang(a, b, sag, i / 24));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  };

  // Gym floor: varnished boards, court lines included.
  const floorTex = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = '#a8763c';
    g.fillRect(0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x += 16) {
      const tone = rng();
      g.fillStyle = tone < 0.5 ? `rgba(70,40,12,${0.05 + tone * 0.25})` : `rgba(255,214,150,${(tone - 0.5) * 0.3})`;
      g.fillRect(x, 0, 16, 1024);
      g.fillStyle = 'rgba(50,28,8,0.4)';
      g.fillRect(x, 0, 1, 1024);
      for (let y = Math.floor(rng() * 200); y < 1024; y += 150 + Math.floor(rng() * 120)) g.fillRect(x, y, 16, 1);
    }
    g.strokeStyle = '#f4efe2';
    g.lineWidth = 8;
    g.strokeRect(90, 60, 844, 904);
    g.beginPath();
    g.arc(512, 512, 110, 0, Math.PI * 2);
    g.moveTo(90, 512);
    g.lineTo(934, 512);
    g.stroke();
    g.strokeStyle = '#c0392b';
    g.beginPath();
    g.arc(512, 964, 250, Math.PI, 0);
    g.stroke();
    g.strokeStyle = '#2c6fbf';
    g.lineWidth = 5;
    g.strokeRect(200, 160, 624, 704);
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.38, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -3;
  floor.receiveShadow = true;
  scene.add(floor);
  solids.push(floor);

  // Runway: trestle tables under white sheets, with a tape cross where the models have to stop.
  const sheetTex = canvasTexture(256, 1792, (g) => {
    g.fillStyle = '#ddd6c9';
    g.fillRect(0, 0, 256, 1792);
    for (let y = 0; y < 1792; y += 184) {
      const fold = g.createLinearGradient(0, y - 10, 0, y + 10);
      fold.addColorStop(0, 'rgba(0,0,0,0)');
      fold.addColorStop(0.5, 'rgba(60,50,40,0.22)');
      fold.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fold;
      g.fillRect(0, y - 10, 256, 20);
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(90,70,50,${0.02 + rng() * 0.05})`;
      g.beginPath();
      g.ellipse(rng() * 256, rng() * 1792, 6 + rng() * 26, 3 + rng() * 9, rng() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // The cross is 1.55 m from the audience end.
    g.strokeStyle = '#f2c21b';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(108, 1612);
    g.lineTo(148, 1654);
    g.moveTo(148, 1612);
    g.lineTo(108, 1654);
    g.stroke();
  });
  const sheet = new THREE.MeshStandardMaterial({ color: '#ddd6c9', roughness: 0.6 });
  const runway = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 17.5), [sheet, sheet, new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.6 }), sheet, sheet, sheet]);
  runway.position.set(0, 0.25, -4.6);
  runway.receiveShadow = true;
  scene.add(runway);
  solids.push(runway);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.42, 17.54), new THREE.MeshStandardMaterial({ color: '#b8232f', roughness: 1 }));
  skirt.position.set(0, 0.21, -4.6);
  scene.add(skirt);
  solids.push(skirt);
  for (let i = 0; i < 60; i++) {
    const side = i < 30 ? -1 : 1;
    bulb(new THREE.Vector3(side * 1.14, 0.53, 3.9 - (i % 30) * 0.58), FESTIVE[(i % 30) % 4] as string, 0.045, 0, i % 30);
  }

  // Back wall: painted blocks, a green band at the bottom like every school gym.
  const wallTex = canvasTexture(1024, 384, (g) => {
    g.fillStyle = '#5b6680';
    g.fillRect(0, 0, 1024, 384);
    g.strokeStyle = 'rgba(0,0,0,0.2)';
    g.lineWidth = 1;
    for (let y = 0; y < 384; y += 8) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(1024, y + 0.5);
      for (let x = ((y / 8) % 2) * 8; x < 1024; x += 16) {
        g.moveTo(x + 0.5, y);
        g.lineTo(x + 0.5, y + 8);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(22,78,58,0.9)';
    g.fillRect(0, 328, 1024, 56);
    g.fillStyle = '#d9c9a0';
    g.fillRect(0, 326, 1024, 3);
  });
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.repeat.x = 1.9;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(64, 12), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }));
  wall.position.set(0, 6, -13.4);
  scene.add(wall);
  solids.push(wall);

  const curtainTex = canvasTexture(512, 64, (g) => {
    for (let x = 0; x < 512; x++) {
      const k = 0.5 + 0.5 * Math.sin((x / 512) * Math.PI * 2 * 14);
      g.fillStyle = `rgb(${90 + k * 110},${10 + k * 22},${20 + k * 26})`;
      g.fillRect(x, 0, 1, 64);
    }
    const shade = g.createLinearGradient(0, 0, 0, 64);
    shade.addColorStop(0, 'rgba(0,0,0,0.35)');
    shade.addColorStop(0.3, 'rgba(0,0,0,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 512, 64);
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(8, 5.2), new THREE.MeshStandardMaterial({ map: curtainTex, roughness: 0.9 }));
  curtain.position.set(0, 2.6, -13.3);
  scene.add(curtain);
  solids.push(curtain);
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.9), new THREE.MeshBasicMaterial({ color: '#050408' }));
  slit.position.set(0.3, 1.95, -13.28);
  scene.add(slit);
  // A row of bulbs round the curtain, like a theatre that tried.
  let m = 0;
  for (let y = 0.5; y < 5.3; y += 0.4) bulb(new THREE.Vector3(-4.1, y, -13.2), WARM, 0.055, 2, m++);
  for (let x = -4.1; x <= 4.11; x += 0.41) bulb(new THREE.Vector3(x, 5.3, -13.2), WARM, 0.055, 2, m++);
  for (let y = 4.9; y > 0.4; y -= 0.4) bulb(new THREE.Vector3(4.1, y, -13.2), WARM, 0.055, 2, m++);

  // A banner hung by someone in a hurry.
  const bannerTex = canvasTexture(1400, 300, (g) => {
    g.fillStyle = '#f6ecd6';
    g.fillRect(0, 0, 1400, 300);
    g.strokeStyle = '#0f3b2d';
    g.setLineDash([22, 14]);
    g.lineWidth = 8;
    g.strokeRect(16, 16, 1368, 268);
    g.textAlign = 'center';
    g.fillStyle = '#b8232f';
    g.font = 'italic 700 112px Georgia, serif';
    g.fillText('Ugly Sweater Gala', 700, 168);
    g.fillStyle = '#0f3b2d';
    g.font = '700 40px Georgia, serif';
    g.fillText('THE 42nd ANNUAL', 700, 64);
    g.font = '40px Georgia, serif';
    g.fillText('Community Hall B · bake sale to follow · no refunds', 700, 240);
    g.fillStyle = 'rgba(190,180,150,0.9)';
    for (const [x, y] of [
      [0, 0],
      [1330, 0],
      [0, 262],
      [1330, 262],
    ] as const) g.fillRect(x, y, 70, 38);
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.58), new THREE.MeshBasicMaterial({ map: bannerTex, color: '#d8d2c4' }));
  banner.position.set(0.1, 6.15, -13.25);
  banner.rotation.z = -0.035;
  scene.add(banner);
  solids.push(banner);

  // Candy cane posts at the entrance.
  const caneTex = canvasTexture(64, 64, (g) => {
    g.fillStyle = '#fbfbf4';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#c21f2e';
    g.lineWidth = 16;
    for (let i = -2; i < 4; i++) {
      g.beginPath();
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32 + 64, 64);
      g.stroke();
    }
  });
  caneTex.wrapS = caneTex.wrapT = THREE.RepeatWrapping;
  caneTex.repeat.set(2, 7);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.6, 16), new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.35 }));
    post.position.set(side * 1.75, 1.8, -12.6);
    post.castShadow = true;
    scene.add(post);
  }

  // The gym does not stop being a gym: a hoop, an exit sign and the scoreboard.
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.2),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(180, 120, (g) => {
        g.fillStyle = '#eef2f4';
        g.fillRect(0, 0, 180, 120);
        g.strokeStyle = '#c0392b';
        g.lineWidth = 6;
        g.strokeRect(4, 4, 172, 112);
        g.strokeRect(62, 56, 56, 44);
      }),
      roughness: 0.6,
    }),
  );
  board.position.set(6.4, 4.3, -13.2);
  scene.add(board);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 24), new THREE.MeshStandardMaterial({ color: '#e8611c', roughness: 0.5 }));
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(6.4, 3.9, -12.9);
  scene.add(hoop);
  const exit = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.34),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(SIGN, SIGN, SIGN),
      map: canvasTexture(180, 68, (g) => {
        g.fillStyle = '#0a5a2c';
        g.fillRect(0, 0, 180, 68);
        g.fillStyle = '#eafff0';
        g.font = '700 50px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText('EXIT', 90, 52);
      }),
    }),
  );
  exit.position.set(-7.6, 3.6, -13.2);
  scene.add(exit);

  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 512;
  scoreCanvas.height = 256;
  const scoreTex = new THREE.CanvasTexture(scoreCanvas);
  scoreTex.colorSpace = THREE.SRGBColorSpace;
  const drawScore = (text: string): void => {
    const g = scoreCanvas.getContext('2d');
    if (g === null) return;
    g.fillStyle = '#060606';
    g.fillRect(0, 0, 512, 256);
    g.textAlign = 'center';
    g.fillStyle = '#c9a23a';
    g.font = '700 34px system-ui, sans-serif';
    g.fillText('UGLY', 132, 56);
    g.fillText('TASTE', 380, 56);
    g.fillStyle = '#ff2a1f';
    g.font = '700 150px "Courier New", ui-monospace, monospace';
    g.fillText(text, 132, 210);
    g.fillText('00', 380, 210);
    g.fillStyle = '#c9a23a';
    g.fillRect(253, 100, 6, 26);
    g.fillRect(253, 150, 6, 26);
    scoreTex.needsUpdate = true;
  };
  drawScore('--');
  const scoreCase = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 0.14), new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.6, metalness: 0.4 }));
  scoreCase.position.set(6.6, 6.4, -13.3);
  const scoreFace = new THREE.Mesh(new THREE.PlaneGeometry(2.34, 1.14), new THREE.MeshBasicMaterial({ map: scoreTex, color: new THREE.Color(SIGN, SIGN, SIGN) }));
  scoreFace.position.set(6.6, 6.4, -13.22);
  scene.add(scoreCase, scoreFace);

  // Wet floor sign. It has seen things.
  const yellow = new THREE.MeshStandardMaterial({ color: '#f5c518', roughness: 0.6 });
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.02), yellow);
    leaf.position.set(-1.8, 0.29, 1.9 + side * 0.09);
    leaf.rotation.x = side * 0.3;
    leaf.castShadow = true;
    scene.add(leaf);
  }

  // The tree from the school office. It leans.
  const tree = new THREE.Group();
  tree.position.set(-5.4, 0, -12.2);
  tree.rotation.z = 0.07;
  scene.add(tree);
  const needles = new THREE.MeshStandardMaterial({ color: '#1f6b3a', roughness: 1, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.6, 8), new THREE.MeshStandardMaterial({ color: '#5a3a1e', roughness: 1 }));
  trunk.position.y = 0.3;
  tree.add(trunk);
  for (const [r, h, y] of [
    [1.15, 1.3, 1.1],
    [0.9, 1.15, 1.9],
    [0.62, 1.0, 2.65],
  ] as const) {
    const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), needles);
    tier.position.y = y;
    tier.rotation.y = y;
    tree.add(tier);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), new THREE.MeshBasicMaterial({ color: glow('#ffd23f') }));
  star.position.y = 3.28;
  star.rotation.z = 0.5;
  tree.add(star);
  tree.updateMatrixWorld(true);
  for (let i = 0; i < 30; i++) {
    const h = 0.6 + (i / 30) * 2.4;
    const r = THREE.MathUtils.lerp(1.02, 0.16, (h - 0.5) / 2.6);
    const a = i * 1.15;
    bulb(tree.localToWorld(new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r)), pick(rng, FESTIVE), 0.05, 1, i * 3);
  }
  for (const [x, z, s, c] of [
    [-0.9, 0.9, 0.5, '#c21f2e'],
    [0.5, 1.1, 0.36, '#f2c21b'],
    [1.0, 0.5, 0.44, '#1f57c2'],
  ] as const) {
    const gift = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
    gift.position.set(-5.4 + x, s * 0.4, -12.2 + z);
    gift.rotation.y = x;
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, s * 0.16), new THREE.MeshStandardMaterial({ color: '#fbfbf4', roughness: 0.6 }));
    gift.add(ribbon);
    scene.add(gift);
  }

  // Disco ball, borrowed from the school disco, still on its string.
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), new THREE.MeshStandardMaterial({ color: '#f4f6ff', metalness: 0.9, roughness: 0.12, flatShading: true }));
  ball.position.set(0, 5.4, -3);
  scene.add(ball);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 5), new THREE.MeshBasicMaterial({ color: '#888888' }));
  string.position.set(0, 8.3, -3);
  scene.add(string);
  // The spots it throws on the floor and the runway.
  const spotGeo = new THREE.CircleGeometry(1, 14);
  spotGeo.rotateX(-Math.PI / 2);
  const spots = new THREE.InstancedMesh(spotGeo, new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }), 54);
  spots.frustumCulled = false;
  scene.add(spots);
  const facets = Array.from({ length: 54 }, () => {
    const a = rng() * Math.PI * 2;
    const down = range(rng, 0.3, 0.92);
    const flat = Math.sqrt(1 - down * down);
    return new THREE.Vector3(Math.cos(a) * flat, -down, Math.sin(a) * flat);
  });

  // Fairy lights and bunting from the ceiling hook out to the walls.
  const hook = new THREE.Vector3(0, 8.2, -3);
  for (const side of [-1, 1]) {
    const far = new THREE.Vector3(side * 5.4, 6.2, -13.2);
    wire(hook, far, 0.9);
    for (let i = 1; i < 26; i++) bulb(hang(hook, far, 0.9, i / 26).add(new THREE.Vector3(0, -0.05, 0)), i % 5 === 0 ? pick(rng, FESTIVE) : WARM, 0.05, 1, i * 7 + side);
  }
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.42, 0], 3));
  flagGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const flagSpots: { p: THREE.Vector3; yaw: number; k: number }[] = [];
  for (const side of [-1, 1]) {
    const far = new THREE.Vector3(side * 11, 5.6, -12.6);
    wire(hook, far, 1.1);
    const yaw = Math.atan2(-(far.z - hook.z), far.x - hook.x);
    for (let i = 4; i < 30; i++) flagSpots.push({ p: hang(hook, far, 1.1, i / 30), yaw, k: i + side * 3 });
  }
  const flags = new THREE.InstancedMesh(flagGeo, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), flagSpots.length);
  flagSpots.forEach((_, i) => flags.setColorAt(i, colour.set(FESTIVE[i % FESTIVE.length] as string)));
  flags.frustumCulled = false;
  scene.add(flags);

  // The audience: sweaters of their own, some hats, phones up, one reindeer who bought a ticket like everyone else.
  const seats: { p: THREE.Vector3; k: number; tall: number }[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let z = -10; z < 3.7; z += 0.82) {
        if (side === 1 && z > -0.4) continue;
        if (chance(rng, 0.08)) continue;
        const p = new THREE.Vector3(side * (2.25 + row * 0.9) + range(rng, -0.1, 0.1), row * 0.2, z + range(rng, -0.12, 0.12) + (row % 2) * 0.4);
        seats.push({ p, k: rng() * 6.28, tall: range(rng, 0.92, 1.08) });
      }
    }
  }
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 12), crowdMat, seats.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 14, 10), crowdMat, seats.length);
  const tones = ['#6e2630', '#245a40', '#2f416f', '#6a5626', '#57326a', '#3a4350', '#7a4426', '#2b5f66'];
  const skins = ['#b98a68', '#8a6248', '#d1a47e', '#6b4a36', '#c79a78'];
  seats.forEach((_, i) => {
    bodies.setColorAt(i, colour.set(pick(rng, tones)));
    heads.setColorAt(i, colour.set(pick(rng, skins)));
  });
  bodies.frustumCulled = heads.frustumCulled = false;
  bodies.castShadow = true;
  scene.add(bodies, heads);
  solids.push(bodies, heads);
  const hatRed = new THREE.MeshStandardMaterial({ color: '#b01f2c', roughness: 1 });
  const hatGeo = new THREE.ConeGeometry(0.14, 0.3, 10);
  const hats: { mesh: THREE.Mesh; seat: (typeof seats)[number] }[] = [];
  const phoneGeo = new THREE.PlaneGeometry(0.085, 0.16);
  const phoneMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#bcd8ff').multiplyScalar(SIGN), side: THREE.DoubleSide });
  for (const seat of seats) {
    const s = seat.p;
    if (chance(rng, 0.14)) {
      const hat = new THREE.Mesh(hatGeo, hatRed);
      hat.rotation.z = range(rng, -0.3, 0.3);
      scene.add(hat);
      hats.push({ mesh: hat, seat });
    } else if (chance(rng, 0.13)) {
      const phone = new THREE.Mesh(phoneGeo, phoneMat);
      phone.position.set(s.x - Math.sign(s.x) * 0.24, s.y + 1.38, s.z + 0.12);
      phone.rotation.y = Math.sign(s.x) * 1.2;
      scene.add(phone);
    }
  }
  const fan = seats.find((s) => s.p.x < -2 && s.p.x > -2.6 && s.p.z > 0.2 && s.p.z < 1.6) ?? (seats[0] as (typeof seats)[number]);
  fan.tall = 1;
  const antler = new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 1 });
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3), antler);
    stem.position.set(fan.p.x, fan.p.y + 1.4, fan.p.z + side * 0.09);
    stem.rotation.x = side * 0.35;
    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16), antler);
    tine.position.set(fan.p.x, fan.p.y + 1.47, fan.p.z + side * 0.17);
    tine.rotation.x = side * 1.2;
    scene.add(stem, tine);
  }
  const noseGlow = new THREE.Mesh(new THREE.SphereGeometry(0.035), new THREE.MeshBasicMaterial({ color: glow('#ff2020') }));
  noseGlow.position.set(fan.p.x + 0.15, fan.p.y + 1.12, fan.p.z);
  scene.add(noseGlow);

  // One sign in the crowd.
  const signSeat = (seats.find((s) => s.p.x < -3 && s.p.z > -3 && s.p.z < -1.5) ?? (seats[1] as (typeof seats)[number])).p;
  const placard = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.6),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(300, 200, (g) => {
        g.fillStyle = '#fbf6e6';
        g.fillRect(0, 0, 300, 200);
        g.fillStyle = '#b8232f';
        g.textAlign = 'center';
        g.font = '700 58px Georgia, serif';
        g.fillText('MY EYES', 150, 84);
        g.fillStyle = '#0f3b2d';
        g.font = '700 34px Georgia, serif';
        g.fillText('(10/10 anyway)', 150, 146);
      }),
      roughness: 1,
      side: THREE.DoubleSide,
    }),
  );
  placard.position.set(signSeat.x, signSeat.y + 1.95, signSeat.z);
  placard.rotation.y = Math.PI / 2 - 0.5;
  scene.add(placard);

  // Light.
  scene.add(new THREE.HemisphereLight('#aab4ff', '#3a2414', 0.45));
  const key = new THREE.SpotLight('#fff3dc', 260, 30, 0.34, 0.5, 1.6);
  key.position.set(1.5, 8.5, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.radius = 3;
  scene.add(key, key.target);
  const pink = new THREE.SpotLight('#ff4fb0', 180, 30, 0.5, 0.7, 1.5);
  pink.position.set(-6, 7, -4);
  pink.target.position.set(0, 0.5, 0);
  const green = new THREE.SpotLight('#3bff8a', 150, 30, 0.5, 0.7, 1.5);
  green.position.set(8.5, 7.5, -5);
  green.target.position.set(0, 0.5, -5);
  const judgeLight = new THREE.SpotLight('#ffe6c0', 80, 14, 0.5, 0.6, 1.5);
  judgeLight.position.set(3, 5.5, 6.5);
  judgeLight.target.position.set(3.3, 0.9, 2.3);
  const wash = new THREE.SpotLight('#ffd9b0', 240, 30, 0.6, 0.8, 1.4);
  wash.position.set(0, 9, -3);
  wash.target.position.set(0, 3.5, -13.4);
  scene.add(pink, pink.target, green, green.target, judgeLight, judgeLight.target, wash, wash.target);
  // The runway lights the front rows from below.
  for (const z of [-1, -7]) {
    const glow = new THREE.PointLight('#ffe2bd', 9, 8, 1.8);
    glow.position.set(0, 1.5, z);
    scene.add(glow);
  }

  // Light beams, for atmosphere on a community hall budget.
  const beamTex = canvasTexture(4, 128, (g) => {
    const fade = g.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.6, 'rgba(255,255,255,0.35)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 4, 128);
  });
  const beams: { cone: THREE.Mesh; base: THREE.Quaternion; k: number }[] = [];
  const beam = (tint: string, from: THREE.Vector3, to: THREE.Vector3, radius: number): void => {
    const len = from.distanceTo(to) * 1.15;
    const geo = new THREE.ConeGeometry(radius, len, 28, 1, true);
    geo.translate(0, -len / 2, 0);
    const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: tint, map: beamTex, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.copy(from);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    scene.add(cone);
    beams.push({ cone, base: cone.quaternion.clone(), k: beams.length * 2.1 });
  };
  beam('#ff4fb0', new THREE.Vector3(-6, 7, -4), new THREE.Vector3(0, 0.5, 0), 1.7);
  beam('#3bff8a', new THREE.Vector3(8.5, 7.5, -5), new THREE.Vector3(0, 0.5, -5), 1.7);

  // Paper snow from the machine above the stage.
  const SNOW = 320;
  const snowPos = new Float32Array(SNOW * 3);
  const snowSeed = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) {
    snowPos[i * 3] = range(rng, -9, 9);
    snowPos[i * 3 + 1] = range(rng, 0, 8.5);
    snowPos[i * 3 + 2] = range(rng, -13, 5);
    snowSeed[i] = rng() * 6.28;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const dotTex = canvasTexture(32, 32, (g) => {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  });
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.075, map: dotTex, transparent: true, opacity: 0.75, depthWrite: false }));
  snow.frustumCulled = false;
  scene.add(snow);

  // Camera flashes from the crowd.
  const flashTex = canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(220,235,255,0.7)');
    grad.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  const flashes = Array.from({ length: 8 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(4, 4, 4.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, life: 0 };
  });
  let nextFlash = 0;

  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial(), bulbs.length);
  bulbs.forEach((b, i) => {
    dummy.position.copy(b.p);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(b.size);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
    bulbMesh.setColorAt(i, b.c);
  });
  bulbMesh.frustumCulled = false;
  scene.add(bulbMesh);

  let cheer = 0;
  const up = new THREE.Vector3(0, 1, 0);
  const sway = new THREE.Quaternion();

  return {
    solids,
    key,
    score: drawScore,
    update(t, dt, excitement) {
      cheer += (excitement - cheer) * Math.min(1, dt * 3);
      const still = calm ? 0 : 1;

      bulbs.forEach((b, i) => {
        let on = 1;
        if (b.mode === 0) on = (b.k + Math.floor(t * 6)) % 4 !== 0 ? 0.78 : 0.06;
        else if (b.mode === 1) on = 0.55 + 0.45 * Math.sin(t * 2.2 + b.k * 1.7);
        else on = (((b.k - Math.floor(t * 7)) % 3) + 3) % 3 === 0 ? 1 : 0.3;
        bulbMesh.setColorAt(i, colour.copy(b.c).multiplyScalar(on));
      });
      if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;

      // Crowd: a slow shuffle, and a bounce when a model stops to be judged.
      seats.forEach((seat, i) => {
        const lift = (Math.sin(t * 1.1 + seat.k) * 0.012 + Math.abs(Math.sin(t * 5.5 + seat.k)) * 0.07 * cheer) * still;
        dummy.rotation.set(0, 0, Math.sin(t * 0.8 + seat.k) * 0.04 * still);
        dummy.position.set(seat.p.x, seat.p.y + 0.55 * seat.tall + lift, seat.p.z);
        dummy.scale.set(1.28, seat.tall, 0.95);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        dummy.position.y = seat.p.y + 1.14 * seat.tall + lift;
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        heads.setMatrixAt(i, dummy.matrix);
      });
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      for (const { mesh, seat } of hats) {
        const lift = (Math.sin(t * 1.1 + seat.k) * 0.012 + Math.abs(Math.sin(t * 5.5 + seat.k)) * 0.07 * cheer) * still;
        mesh.position.set(seat.p.x, seat.p.y + 1.14 * seat.tall + 0.22 + lift, seat.p.z);
      }

      // Bunting moves in the draught from the fire door.
      flagSpots.forEach((f, i) => {
        dummy.position.copy(f.p);
        dummy.rotation.set(Math.sin(t * 1.6 + f.k) * 0.22 * still, f.yaw, 0, 'YXZ');
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        flags.setMatrixAt(i, dummy.matrix);
      });
      dummy.rotation.order = 'XYZ';
      flags.instanceMatrix.needsUpdate = true;

      // Disco ball and its spots.
      const turn = t * 0.5 * still + 0.4;
      ball.rotation.y = turn;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      facets.forEach((f, i) => {
        const dx = f.x * cos + f.z * sin;
        const dz = -f.x * sin + f.z * cos;
        let reach = (ball.position.y - 0.515) / -f.y;
        let x = ball.position.x + dx * reach;
        let z = ball.position.z + dz * reach;
        let y = 0.515;
        if (Math.abs(x) > 1.2 || z > 4.15) {
          reach = (ball.position.y - 0.015) / -f.y;
          x = ball.position.x + dx * reach;
          z = ball.position.z + dz * reach;
          y = 0.015;
        }
        const seen = Math.abs(x) < 15 && z > -13.2 && z < 9;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, Math.atan2(dx, dz), 0);
        const size = seen ? 0.07 + reach * 0.009 : 0;
        dummy.scale.set(size, 1, size * (1 + reach * 0.06));
        dummy.updateMatrix();
        spots.setMatrixAt(i, dummy.matrix);
      });
      spots.instanceMatrix.needsUpdate = true;

      beams.forEach((b) => {
        sway.setFromAxisAngle(up, Math.sin(t * 0.35 + b.k) * 0.07 * still);
        b.cone.quaternion.copy(sway).multiply(b.base);
      });

      if (!calm) {
        for (let i = 0; i < SNOW; i++) {
          const seed = snowSeed[i] as number;
          let y = (snowPos[i * 3 + 1] as number) - dt * (0.35 + (seed % 1) * 0.3);
          if (y < 0) y = 8.5;
          snowPos[i * 3 + 1] = y;
          snowPos[i * 3] = (snowPos[i * 3] as number) + Math.sin(t * 0.9 + seed) * dt * 0.18;
        }
        snowGeo.getAttribute('position').needsUpdate = true;

        nextFlash -= dt;
        if (nextFlash <= 0) {
          nextFlash = range(rng, 0.1, 1.6) / (0.5 + excitement * 3);
          const f = flashes.find((x) => x.life <= 0);
          const seat = pick(rng, seats).p;
          if (f) {
            f.life = 0.16;
            f.sprite.position.set(seat.x - Math.sign(seat.x) * 0.25, seat.y + 1.25, seat.z);
            f.sprite.visible = true;
          }
        }
        for (const f of flashes) {
          if (f.life <= 0) continue;
          f.life -= dt;
          const k = Math.max(0, f.life / 0.16);
          f.sprite.material.opacity = k;
          f.sprite.scale.setScalar(0.5 + (1 - k) * 0.9);
          if (f.life <= 0) f.sprite.visible = false;
        }
      }
    },
  };
}
