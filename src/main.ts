import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './style.css';
import { JudgePanel, judge } from './judges';
import { POSE_Z, START_Z, Walker, isPose, isStyle } from './model';
import { mulberry32, pick, shuffle } from './rng';
import { type Feature, makeSweater } from './sweater';
import { buildStage } from './stage';
import { FEATURE_LABEL, IDLE, PERSONAS, TICKER, TOMATO_JUDGE, TOMATO_MISS, TOMATO_MODEL, TPOSE_LINE, TRIP_LINES, type Persona } from './text';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (node === null) throw new Error(`Missing #${id} in index.html`);
  return node as T;
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rng = mulberry32((Date.now() ^ (Math.random() * 1e9)) >>> 0);

const canvas = el<HTMLCanvasElement>('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
const stage = buildStage(scene, rng, calm);
const panel = new JudgePanel(rng);
scene.add(panel.group);

// A soft room to reflect in the bells, the tinsel and the disco ball.
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.07;

// The picture: only real lights glow, and the corners fall away like a cheap broadcast camera.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.4, 2.6);
// A soft start to the halo, so a twinkling bulb does not pop.
const knee = (bloom.highPassUniforms as Record<string, THREE.IUniform<number> | undefined>).smoothWidth;
if (knee) knee.value = 1.5;
composer.addPass(bloom);
composer.addPass(
  new ShaderPass({
    uniforms: { tDiffuse: { value: null }, amount: { value: 0.5 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); c.rgb *= 1.0 - amount * smoothstep(0.38, 0.9, length(vUv - 0.5)); gl_FragColor = c; }',
  }),
);
composer.addPass(new OutputPass());

// For looking at one thing at a time: ?pose=dab&style=sneak&with=tinsel,lights
const query = new URLSearchParams(window.location.search);
const poseAsked = query.get('pose');
const styleAsked = query.get('style');
const want = { ...(isPose(poseAsked) ? { pose: poseAsked } : {}), ...(isStyle(styleAsked) ? { style: styleAsked } : {}) };
const withFeatures = (query.get('with') ?? '').split(',').filter((f) => f in FEATURE_LABEL) as Feature[];

let portrait = false;
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  portrait = w / h < 0.9;
  camera.aspect = w / h;
  camera.fov = portrait ? 60 : 42;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---- The page around the stage ----

const ui = {
  who: el('who'),
  bio: el('bio'),
  sweater: el('sweater'),
  comp: el('comp'),
  tags: el('tags'),
  care: el('care'),
  swatch: el<HTMLCanvasElement>('swatch'),
  verdict: el('verdict'),
  shame: el('shame'),
  toast: el('toast'),
  judges: [...document.querySelectorAll<HTMLElement>('.judge')],
  stats: [el('stat0'), el('stat1'), el('stat2')],
};

let toastTimer = 0;
function toast(text: string): void {
  ui.toast.textContent = text;
  ui.toast.classList.remove('show');
  void ui.toast.offsetWidth;
  ui.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ui.toast.classList.remove('show'), 3200);
}

function showNow(w: Walker): void {
  const d = w.design;
  ui.who.textContent = w.persona.name;
  ui.bio.textContent = w.persona.bio;
  ui.sweater.textContent = d.name;
  ui.comp.textContent = d.composition;
  ui.care.textContent = d.care;
  ui.tags.replaceChildren(
    ...[d.motifLabel, ...[...d.features].map((f) => FEATURE_LABEL[f] ?? f)].map((label) => {
      const li = document.createElement('li');
      li.textContent = label;
      return li;
    }),
  );
  const g = ui.swatch.getContext('2d');
  if (g) {
    const sw = d.canvas.width / 2;
    g.drawImage(d.canvas, sw / 2, 0, sw, d.canvas.height, 0, 0, ui.swatch.width, ui.swatch.height);
  }
}

function clearJudges(): void {
  ui.judges.forEach((card, i) => {
    card.classList.remove('scored');
    (card.querySelector('.score') as HTMLElement).textContent = '';
    (card.querySelector('.line') as HTMLElement).textContent = `Currently ${pick(rng, IDLE[i] ?? [])}.`;
  });
  ui.verdict.classList.remove('show');
}

interface Shame {
  who: string;
  sweater: string;
  total: number;
}
const SHAME_KEY = 'ugly-sweater-gala-shame';
let shame: Shame[] = [];
try {
  shame = JSON.parse(localStorage.getItem(SHAME_KEY) ?? '[]') as Shame[];
} catch {
  shame = [];
}
function showShame(): void {
  const list = ui.shame.querySelector('ol') as HTMLElement;
  list.replaceChildren(
    ...shame.map((s) => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = String(s.total);
      const span = document.createElement('span');
      span.textContent = `${s.who}, in "${s.sweater}"`;
      li.append(b, span);
      return li;
    }),
  );
  ui.shame.hidden = shame.length === 0;
}
showShame();

const tickerText = shuffle(rng, TICKER).join('  ✦  ');
el('ticker').textContent = `${tickerText}  ✦  ${tickerText}  ✦  `;

// ---- The show ----

let t = 0;
let current: Walker | undefined;
const leaving: Walker[] = [];
let events: { at: number; fn: () => void }[] = [];
let deck: Persona[] = [];
let first = true;

function spawn(): void {
  if (deck.length === 0) deck = shuffle(rng, PERSONAS);
  const persona = deck.pop() as Persona;
  const walker = new Walker(makeSweater(rng, withFeatures), persona, rng, first ? -5.5 : START_Z, want);
  first = false;
  walker.onArrive = () => startJudging(walker);
  walker.onTrip = () => toast(pick(rng, TRIP_LINES));
  scene.add(walker.group);
  current = walker;
  panel.reset();
  stage.score('--');
  clearJudges();
  showNow(walker);
}

function startJudging(w: Walker): void {
  const v = judge(w.design, rng);
  if (w.pose === 'tpose') toast(TPOSE_LINE);
  events = v.scores.map((s, i) => ({
    at: t + 0.8 + i * 1.9,
    fn: () => {
      panel.show(i, s.text);
      const card = ui.judges[i] as HTMLElement;
      (card.querySelector('.score') as HTMLElement).textContent = s.text;
      (card.querySelector('.line') as HTMLElement).textContent = s.line;
      card.classList.add('scored');
    },
  }));
  events.push({
    at: t + 6.4,
    fn: () => {
      (ui.verdict.querySelector('b') as HTMLElement).textContent = `${v.total} / 30`;
      (ui.verdict.querySelector('p') as HTMLElement).textContent = v.verdict;
      ui.verdict.classList.add('show');
      stage.score(String(v.total));
      shame.push({ who: w.persona.name, sweater: w.design.name, total: v.total });
      shame.sort((a, b) => b.total - a.total);
      shame = shame.slice(0, 3);
      try {
        localStorage.setItem(SHAME_KEY, JSON.stringify(shame));
      } catch {
        // Private mode: the shame is not recorded.
      }
      showShame();
    },
  });
  events.push({ at: t + 11.5, fn: next });
}

function next(): void {
  events = [];
  if (current) {
    current.leave();
    leaving.push(current);
  }
  spawn();
}

el('next').addEventListener('click', next);
panel.onGlass = (n) => {
  (ui.stats[1] as HTMLElement).textContent = `glasses pushed off table: ${n}`;
};

// ---- Tomatoes ----

const tomatoGeo = new THREE.SphereGeometry(0.09, 12, 10);
const tomatoMat = new THREE.MeshStandardMaterial({ color: '#d81f1f', roughness: 0.35 });
const splatMat = new THREE.MeshStandardMaterial({ color: '#b01212', roughness: 0.3 });
const leafMat = new THREE.MeshStandardMaterial({ color: '#2c7a2c' });
const stalkGeo = new THREE.ConeGeometry(0.035, 0.03, 5);
const ray = new THREE.Raycaster();
interface Tomato {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  normal: THREE.Vector3;
  /** What the splat sticks to, and where on it. A model walks on while the tomato flies. */
  anchor: THREE.Object3D | undefined;
  local: THREE.Vector3;
  localNormal: THREE.Vector3;
  hit: boolean;
  k: number;
}
const inverse = new THREE.Matrix4();
const tomatoes: Tomato[] = [];
const splats: THREE.Object3D[] = [];
let thrown = 0;

function owner(o: THREE.Object3D | null): { walker?: Walker; judge?: number } {
  for (let n = o; n; n = n.parent) {
    const w = [current, ...leaving].find((x) => x?.group === n);
    if (w) return { walker: w };
    if (typeof n.userData.judge === 'number') return { judge: n.userData.judge as number };
  }
  return {};
}

canvas.addEventListener('pointerdown', (e) => {
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const targets = [...stage.solids, panel.group, ...[current, ...leaving].flatMap((w) => (w ? [w.group] : []))];
  const hit = ray.intersectObjects(targets, true)[0];
  const to = hit ? hit.point.clone() : ray.ray.at(22, new THREE.Vector3());
  const normal = hit?.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  const mesh = new THREE.Mesh(tomatoGeo, tomatoMat);
  const stalk = new THREE.Mesh(stalkGeo, leafMat);
  stalk.position.y = 0.09;
  mesh.add(stalk);
  const from = camera.position.clone().add(new THREE.Vector3(ndc.x * 0.8, -0.9, -1).applyQuaternion(camera.quaternion));
  scene.add(mesh);
  const who = hit ? owner(hit.object) : {};
  const stick = hit && (who.walker || who.judge !== undefined) ? anchor(hit.object) : undefined;
  const local = to.clone();
  const localNormal = normal.clone();
  if (stick) {
    stick.updateWorldMatrix(true, false);
    stick.worldToLocal(local);
    localNormal.transformDirection(inverse.copy(stick.matrixWorld).invert());
  }
  tomatoes.push({ mesh, from, to, normal, anchor: stick, local, localNormal, hit: hit !== undefined, k: 0 });
});

/** Where a splat can stick. Meshes are stretched to make thin parts, and a splat on one stretches with it. */
function anchor(o: THREE.Object3D): THREE.Object3D {
  let n = o;
  while (n.parent && (n as THREE.Mesh).isMesh) n = n.parent;
  return n;
}

function land(tm: Tomato): void {
  tm.mesh.removeFromParent();
  if (!tm.hit) return;
  const who = tm.anchor ? owner(tm.anchor) : {};
  // The model left the building before the tomato arrived.
  if (tm.anchor && !who.walker && who.judge === undefined) return;
  if (tm.anchor) tm.normal.copy(tm.localNormal).transformDirection(tm.anchor.matrixWorld);
  thrown += 1;
  const splat = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const blob = new THREE.Mesh(tomatoGeo, splatMat);
    const far = i === 0 ? 0 : 0.1 + rng() * 0.12;
    const a = rng() * Math.PI * 2;
    blob.position.set(Math.cos(a) * far, Math.sin(a) * far, 0);
    blob.scale.set(i === 0 ? 1.5 : 0.35 + rng() * 0.4, i === 0 ? 1.5 : 0.35 + rng() * 0.4, 0.12);
    splat.add(blob);
  }
  splat.position.copy(tm.to).addScaledVector(tm.normal, 0.012);
  splat.lookAt(tm.to.clone().add(tm.normal));
  scene.add(splat);
  if (who.walker) {
    who.walker.flinch();
    tm.anchor?.attach(splat);
    toast(pick(rng, TOMATO_MODEL));
  } else if (who.judge !== undefined) {
    tm.anchor?.attach(splat);
    panel.hit(who.judge);
    toast(TOMATO_JUDGE[who.judge] ?? '');
  } else {
    toast(pick(rng, TOMATO_MISS));
  }
  splats.push(splat);
  if (splats.length > 30) splats.shift()?.removeFromParent();
  (ui.stats[2] as HTMLElement).textContent = `tomatoes witnessed: ${thrown}`;
}

// ---- Frame loop ----

const camPos = new THREE.Vector3(0.4, 2.6, 11);
const camLook = new THREE.Vector3(0.5, 1.4, -1);
const wantPos = camPos.clone();
const wantLook = camLook.clone();
let last = performance.now();
let scarfShown = '';

function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  t += dt;

  while (events.length > 0 && (events[0] as { at: number }).at <= t) events.shift()?.fn();

  current?.update(dt, t);
  for (let i = leaving.length - 1; i >= 0; i--) {
    const w = leaving[i] as Walker;
    w.update(dt, t);
    if (w.state === 'gone') {
      w.dispose();
      leaving.splice(i, 1);
    }
  }
  const posing = current?.state === 'pose';
  panel.update(dt, t);
  stage.update(t, dt, posing ? 1 : 0);

  const scarf = `scarf so far: ${panel.scarf.toFixed(1)} m`;
  if (scarf !== scarfShown) {
    scarfShown = scarf;
    (ui.stats[0] as HTMLElement).textContent = scarf;
  }

  for (let i = tomatoes.length - 1; i >= 0; i--) {
    const tm = tomatoes[i] as Tomato;
    tm.k += dt / 0.45;
    const k = Math.min(1, tm.k);
    if (tm.anchor) tm.to.copy(tm.local).applyMatrix4(tm.anchor.matrixWorld);
    tm.mesh.position.lerpVectors(tm.from, tm.to, k);
    tm.mesh.position.y += Math.sin(k * Math.PI) * 0.9;
    tm.mesh.rotation.x += dt * 12;
    if (k >= 1) {
      land(tm);
      tomatoes.splice(i, 1);
    }
  }

  // Camera: wide for the walk, closer for the verdict, never quite steady.
  if (current) {
    const p = current.position;
    stage.key.target.position.set(p.x, 1.4, p.z);
    if (portrait) {
      if (posing) {
        wantPos.set(0.5, 2.0, POSE_Z + 6.2);
        wantLook.set(0.5, 1.35, POSE_Z);
      } else {
        wantPos.set(0.2, 2.7, 12.5);
        wantLook.set(0.2, 1.4, p.z * 0.5);
      }
    } else if (posing) {
      wantPos.set(1.2, 2.25, POSE_Z + 6.7);
      wantLook.set(1.1, 1.6, POSE_Z);
    } else {
      wantPos.set(0.6, 2.5, 10.6);
      wantLook.set(0.9, 1.35, Math.min(1, p.z * 0.6));
    }
  }
  const ease = 1 - Math.exp(-dt * 1.8);
  camPos.lerp(wantPos, ease);
  camLook.lerp(wantLook, ease);
  camera.position.copy(camPos);
  if (!calm) {
    camera.position.x += Math.sin(t * 0.7) * 0.05;
    camera.position.y += Math.sin(t * 1.1) * 0.03;
  }
  camera.lookAt(camLook);

  composer.render();
  requestAnimationFrame(frame);
}

spawn();
requestAnimationFrame(frame);
