// Community Hall B: a school gym with a runway in it.
import * as THREE from 'three';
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
  update(t: number, dt: number, excitement: number): void;
}

export function buildStage(scene: THREE.Scene, rng: Rng, calm: boolean): Stage {
  scene.background = new THREE.Color('#0b0a12');
  scene.fog = new THREE.Fog('#0b0a12', 24, 52);
  const solids: THREE.Object3D[] = [];

  // Gym floor, court lines included.
  const floorTex = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = '#b98a4e';
    g.fillRect(0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x += 16) {
      g.fillStyle = `rgba(${x % 32 === 0 ? '90,55,20' : '255,220,160'},${0.05 + ((x * 7) % 5) * 0.02})`;
      g.fillRect(x, 0, 16, 1024);
      g.fillStyle = 'rgba(60,35,10,0.35)';
      g.fillRect(x, 0, 1, 1024);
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
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -3;
  floor.receiveShadow = true;
  scene.add(floor);
  solids.push(floor);

  // Runway: trestle tables under a white sheet.
  const runway = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 17.5), new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.35 }));
  runway.position.set(0, 0.25, -4.6);
  runway.receiveShadow = true;
  scene.add(runway);
  solids.push(runway);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.42, 17.54), new THREE.MeshStandardMaterial({ color: '#b8232f', roughness: 1 }));
  skirt.position.set(0, 0.21, -4.6);
  scene.add(skirt);
  solids.push(skirt);

  // Fairy lights along both edges, chasing.
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial(), 2 * 30);
  const bulbColours = ['#ff3b3b', '#3bff6e', '#ffd84a', '#ffffff'].map((c) => new THREE.Color(c));
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    const side = i < 30 ? -1 : 1;
    m4.setPosition(side * 1.14, 0.53, 3.9 - (i % 30) * 0.58);
    bulbs.setMatrixAt(i, m4);
    bulbs.setColorAt(i, bulbColours[0] as THREE.Color);
  }
  scene.add(bulbs);

  // Back wall, curtain, and a banner hung by someone in a hurry.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(34, 12), new THREE.MeshStandardMaterial({ color: '#3a4152', roughness: 1 }));
  wall.position.set(0, 6, -13.4);
  scene.add(wall);
  solids.push(wall);
  const curtainTex = canvasTexture(512, 64, (g) => {
    for (let x = 0; x < 512; x++) {
      const k = 0.5 + 0.5 * Math.sin((x / 512) * Math.PI * 2 * 14);
      g.fillStyle = `rgb(${90 + k * 110},${10 + k * 22},${20 + k * 26})`;
      g.fillRect(x, 0, 1, 64);
    }
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(8, 5.2), new THREE.MeshStandardMaterial({ map: curtainTex, roughness: 0.9 }));
  curtain.position.set(0, 2.6, -13.3);
  scene.add(curtain);
  solids.push(curtain);
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.9), new THREE.MeshBasicMaterial({ color: '#050408' }));
  slit.position.set(0.3, 1.95, -13.28);
  scene.add(slit);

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
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.6, 16), new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.4 }));
    post.position.set(side * 1.75, 1.8, -12.6);
    post.castShadow = true;
    scene.add(post);
  }

  // The gym does not stop being a gym.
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
  board.position.set(6.4, 4.6, -13.2);
  scene.add(board);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 24), new THREE.MeshStandardMaterial({ color: '#e8611c', roughness: 0.5 }));
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(6.4, 4.2, -12.9);
  scene.add(hoop);
  const exit = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.34),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(180, 68, (g) => {
        g.fillStyle = '#0c7a3b';
        g.fillRect(0, 0, 180, 68);
        g.fillStyle = '#eafff0';
        g.font = '700 50px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText('EXIT', 90, 52);
      }),
    }),
  );
  exit.position.set(-6.3, 3.5, -13.2);
  scene.add(exit);

  // Wet floor sign. It has seen things.
  const yellow = new THREE.MeshStandardMaterial({ color: '#f5c518', roughness: 0.6 });
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.02), yellow);
    leaf.position.set(-1.8, 0.29, 1.9 + side * 0.09);
    leaf.rotation.x = side * 0.3;
    leaf.castShadow = true;
    scene.add(leaf);
  }

  // Disco ball, borrowed from the school disco, still on its string.
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), new THREE.MeshStandardMaterial({ color: '#f4f6ff', metalness: 0.35, roughness: 0.15, flatShading: true, emissive: '#30343f' }));
  ball.position.set(0, 5.4, -3);
  scene.add(ball);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 5), new THREE.MeshBasicMaterial({ color: '#888888' }));
  string.position.set(0, 8.3, -3);
  scene.add(string);

  // The audience: dark shapes, some hats, one reindeer who bought a ticket like everyone else.
  const seats: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let z = -10; z < 3.7; z += 0.82) {
        if (side === 1 && z > -0.4) continue;
        if (chance(rng, 0.08)) continue;
        seats.push(new THREE.Vector3(side * (2.25 + row * 0.9) + range(rng, -0.1, 0.1), row * 0.2, z + range(rng, -0.12, 0.12) + (row % 2) * 0.4));
      }
    }
  }
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.21, 0.42, 4, 10), crowdMat, seats.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 12, 10), crowdMat, seats.length);
  const tones = ['#1c1b2b', '#272238', '#1f2a33', '#30202a', '#22301f', '#3a2f24'];
  const skins = ['#5a4636', '#4a3a2e', '#6b5442', '#3d2c22'];
  seats.forEach((s, i) => {
    m4.setPosition(s.x, s.y + 0.55, s.z);
    bodies.setMatrixAt(i, m4);
    bodies.setColorAt(i, new THREE.Color(pick(rng, tones)));
    m4.setPosition(s.x, s.y + 1.14, s.z);
    heads.setMatrixAt(i, m4);
    heads.setColorAt(i, new THREE.Color(pick(rng, skins)));
  });
  scene.add(bodies, heads);
  solids.push(bodies, heads);
  const hatRed = new THREE.MeshStandardMaterial({ color: '#8a1722', roughness: 1 });
  const hatGeo = new THREE.ConeGeometry(0.14, 0.3, 10);
  for (const s of seats) {
    if (!chance(rng, 0.14)) continue;
    const hat = new THREE.Mesh(hatGeo, hatRed);
    hat.position.set(s.x, s.y + 1.36, s.z);
    hat.rotation.z = range(rng, -0.3, 0.3);
    scene.add(hat);
  }
  const fan = seats.find((s) => s.x < -2 && s.x > -2.6 && s.z > 0.2 && s.z < 1.6) ?? (seats[0] as THREE.Vector3);
  const antler = new THREE.MeshStandardMaterial({ color: '#6b4a2a', roughness: 1 });
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3), antler);
    stem.position.set(fan.x, fan.y + 1.4, fan.z + side * 0.09);
    stem.rotation.x = side * 0.35;
    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16), antler);
    tine.position.set(fan.x, fan.y + 1.47, fan.z + side * 0.17);
    tine.rotation.x = side * 1.2;
    scene.add(stem, tine);
  }
  const noseGlow = new THREE.Mesh(new THREE.SphereGeometry(0.035), new THREE.MeshBasicMaterial({ color: '#ff2020' }));
  noseGlow.position.set(fan.x + 0.15, fan.y + 1.12, fan.z);
  scene.add(noseGlow);

  // One sign in the crowd.
  const signSeat = seats.find((s) => s.x < -3 && s.z > -3 && s.z < -1.5) ?? (seats[1] as THREE.Vector3);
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
  scene.add(new THREE.HemisphereLight('#aab4ff', '#3a2414', 0.75));
  const key = new THREE.SpotLight('#fff3dc', 260, 30, 0.34, 0.5, 1.6);
  key.position.set(1.5, 8.5, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  scene.add(key, key.target);
  const pink = new THREE.SpotLight('#ff4fb0', 180, 30, 0.5, 0.7, 1.5);
  pink.position.set(-6, 7, -4);
  pink.target.position.set(0, 0.5, 0);
  const green = new THREE.SpotLight('#3bff8a', 150, 30, 0.5, 0.7, 1.5);
  green.position.set(6, 7, -8);
  green.target.position.set(0, 0.5, -5);
  const judgeLight = new THREE.SpotLight('#ffe6c0', 90, 14, 0.5, 0.6, 1.5);
  judgeLight.position.set(3, 5.5, 6.5);
  judgeLight.target.position.set(3.3, 0.9, 2.3);
  const wash = new THREE.SpotLight('#ffd9b0', 220, 30, 0.6, 0.8, 1.4);
  wash.position.set(0, 9, -3);
  wash.target.position.set(0, 3.5, -13.4);
  scene.add(pink, pink.target, green, green.target, judgeLight, judgeLight.target, wash, wash.target);

  // Fake light beams, for atmosphere on a community hall budget.
  const beam = (colour: string, from: THREE.Vector3, to: THREE.Vector3, radius: number): void => {
    const len = from.distanceTo(to);
    const geo = new THREE.ConeGeometry(radius, len, 24, 1, true);
    geo.translate(0, -len / 2, 0);
    const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.copy(from);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    scene.add(cone);
  };
  beam('#ff4fb0', new THREE.Vector3(-6, 7, -4), new THREE.Vector3(0, 0.5, 0), 1.6);
  beam('#3bff8a', new THREE.Vector3(6, 7, -8), new THREE.Vector3(0, 0.5, -5), 1.6);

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
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, life: 0 };
  });
  let nextFlash = 0;
  const colour = new THREE.Color();

  return {
    solids,
    key,
    update(t, dt, excitement) {
      for (let i = 0; i < 60; i++) {
        const k = (i % 30) + Math.floor(t * 6);
        const on = k % 4 !== 0;
        colour.copy(bulbColours[(i % 30) % bulbColours.length] as THREE.Color).multiplyScalar(on ? 1 : 0.15);
        bulbs.setColorAt(i, colour);
      }
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
      ball.rotation.y = t * 0.6;

      if (!calm) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          nextFlash = range(rng, 0.1, 1.6) / (0.5 + excitement * 3);
          const f = flashes.find((x) => x.life <= 0);
          const seat = pick(rng, seats);
          if (f) {
            f.life = 0.16;
            f.sprite.position.set(seat.x - Math.sign(seat.x) * 0.25, seat.y + 1.2, seat.z);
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
