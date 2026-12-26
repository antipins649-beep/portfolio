// 3D-игрушки. Один canvas на всю страницу: каждая секция рисуется в свой прямоугольник, под текстом и поверх цвета секции.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const SPEL = window.SPEL, still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(hover: none)').matches;
const canvas = document.getElementById('gl');
const { sin, cos, PI, min, max, abs, exp } = Math;
const damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt));

let gl;
try { gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { canvas.remove(); SPEL.flat(); throw e; }
gl.setClearColor(0, 0);
gl.localClippingEnabled = true; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.12;

// ---------- студийный свет: белая комната с большими софтбоксами ----------
const env = (() => {
  const s = new THREE.Scene(), g = new THREE.BoxGeometry();
  const add = (c, i, p, sc, side) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side })); m.position.set(...p); m.scale.set(...sc); s.add(m); };
  add('#cfd8ea', .62, [0, 0, 0], [30, 30, 30], THREE.BackSide);
  add('#ffffff', 7, [-7, 9, 7], [7, .2, 7]);
  add('#ffffff', 5, [10, 3, 4], [.2, 9, 5]);
  add('#dfe8ff', 3, [-12, 1, -2], [.2, 8, 8]);
  add('#ffffff', 2.4, [0, 4, -13], [14, 5, .2]);
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, .03).texture; p.dispose(); return t;
})();

// ---------- загрузка ----------
const draco = new DRACOLoader().setDecoderPath('vendor/draco/').setWorkerLimit(2);
const loader = new GLTFLoader().setDRACOLoader(draco), cache = {};
const load = n => cache[n] ??= loader.loadAsync(`models/${n}.glb?v=3`).then(g => {
  g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.envMapIntensity = 1; } });
  return g.scene;
});
const toy = async n => { const g = new THREE.Group(), m = (await load(n)).clone(true); g.add(m); g.part = k => m.getObjectByName(k); return g.part('scared') ? hero(g, n.split('_')[0]) : g; };

// ---------- герои: сидят на буквах, летят вместе с ними и боятся упасть ----------
const HIGH = 1.76, V3 = new THREE.Vector3();             // высота буквы
const ARMS = { seryoga: [-1.95, .42, -.3, .38], napoleon: [-1.35, .3, -.4, .3], borik: [-1.0, .3, .55, .32] };      // испуг: поворот и размах левой и правой руки
function hero(g, kind) {
  const h = g.part('head'); g.head = h; g.calm = g.part('calm'); g.scared = g.part('scared'); g.hat = g.part('hat');
  for (const p of [g.calm, g.scared, g.hat]) if (p) { h.add(p); p.position.set(0, 0, 0); }
  g.scared.visible = false; g.arms = [g.part('armL'), g.part('armR')]; g.kind = kind;
  Object.assign(g, { fear: 0, f: 0, tilt: 0, tv: 0, hatY: 0, hatV: 0, side: 1, air: false }); return g;
}
// посадить героя на букву; lean = 'right': слева стенка, качаться можно только вправо
function seat(g, on, lean) {
  const a = g.base, b = on.base; g.on = on; g.lean = lean;
  g.off = new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z).applyAxisAngle(UP, -b.ry);
}
function ride(g, dt) {                                    // место и наклон героя
  const L = g.on || g, b = g.base, air = L.hop > .03, own = g.on ? 1 : .55;
  if (air && !g.air) g.tv += g.side * 1.2 * own;
  if (!air && g.air) { g.tv -= g.side * 2.5 * own; g.hatV = 3; g.side = -g.side; }
  g.air = air; if (air) g.fear = 2.1; g.fear = max(0, g.fear - dt);
  const want = min(1, g.fear / .8); g.f = damp(g.f, want, want > g.f ? 18 : 6, dt);
  g.tv += (-58 * g.tilt - 2.6 * g.tv) * dt; g.tilt += g.tv * dt;
  g.hatV -= 15 * dt; g.hatY = max(0, g.hatY + g.hatV * dt); if (!g.hatY) g.hatV = 0;
  if (g.on) {
    let z = g.tilt + g.f * sin(g.fear * 9) * .06; z = max(-.34, min(.34, z)); if (g.lean) z = -abs(z) * .7;
    g.position.copy(g.off).multiply(L.scale).applyEuler(L.rotation).add(L.position); g.rotation.set(b.rx, b.ry, b.rz + L.rotation.z + z);
    const s = 1 - max(-.07, min(.07, L.v * .02)); g.scale.y *= s; g.scale.x /= Math.sqrt(s); g.scale.z /= Math.sqrt(s);
  } else g.rotation.z += g.tilt;
}
function panic(g, t) {                                    // лицо, руки, шляпа: поверх обычных движений сцены
  const f = g.f, on = f > .35; g.scared.visible = on; g.calm.visible = !on; if (f < .001) return;
  const [l, lw, r, rw] = ARMS[g.kind], [L, R] = g.arms;
  L.rotation.z += (l + sin(t * 16) * lw - L.rotation.z) * f; R.rotation.z += (r + sin(t * 17 + 1.3) * rw - R.rotation.z) * f;
  g.head.rotation.x += f * .24; g.head.rotation.y += f * sin(t * 9) * .16; g.head.rotation.z = -g.rotation.z * .5 * f;
  if (g.hat) { g.hat.position.y = g.hatY; g.hat.rotation.z = g.hatY * .35 * g.side; }
}

// ---------- телефон, на экране которого играет ролик ----------
const texLoader = new THREE.TextureLoader();
async function phone(first, wide) {
  const g = await toy('phone'), scr = g.part('screen');
  const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'none' });
  v.setAttribute('playsinline', '');
  const vt = new THREE.VideoTexture(v); vt.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  scr.material = mat; scr.castShadow = scr.receiveShadow = false; scr.geometry.deleteAttribute('color');
  const A = .725 / 1.585;
  const fit = (t, w, h) => {                         // cover: заполнить экран без искажений
    t.flipY = false; t.center.set(.5, .5);
    let rx = 1, ry = 1; const a = wide ? h / w : w / h;   // пропорции картинки, если смотреть на вертикальный экран
    if ((a > A) === !!wide) ry = wide ? A / a : a / A; else rx = wide ? a / A : A / a;       // rx режет ширину картинки, ry высоту
    if (wide) { t.rotation = PI / 2; t.repeat.set(rx, ry); } else { t.rotation = 0; t.repeat.set(rx, ry); }
    t.offset.set(0, 0); t.updateMatrix();
  };
  g.set = id => {
    if (g.clip === id) return; g.clip = id;
    texLoader.load(`media/${id}.jpg`, t => { if (g.clip !== id || g.live) return; t.colorSpace = THREE.SRGBColorSpace; fit(t, t.image.width, t.image.height); mat.map = t; mat.needsUpdate = true; kick(); });
    g.live = false; v.src = `media/${id}-loop.mp4`; if (g.on) g.play(true);
  };
  v.addEventListener('playing', () => { g.live = true; fit(vt, v.videoWidth, v.videoHeight); mat.map = vt; mat.needsUpdate = true; });
  v.addEventListener('ended', () => g.onend?.());
  g.play = on => { g.on = on; if (still) return; on ? v.play().catch(() => {}) : v.pause(); };
  g.video = v; g.isPhone = true; g.set(first); return g;
}

// ---------- сцены ----------
const scenes = [];
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });

function scene(id, o) {
  const el = document.querySelector(`[data-scene=${id}]`), s = new THREE.Scene();
  s.environment = env; s.environmentIntensity = .95;
  const key = new THREE.DirectionalLight('#fff4e6', 2.3); key.position.set(-2.6, 10, 7); key.castShadow = true;
  const c = key.shadow.camera; c.left = -6; c.right = 6; c.top = 6; c.bottom = -5; c.near = 1; c.far = 24;
  key.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048); key.shadow.radius = touch ? 5 : 9; key.shadow.bias = -.0004; key.shadow.normalBias = .03;
  s.add(key, key.target);
  const root = new THREE.Group(); s.add(root);
  if (o.floor !== false) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: o.shade || '#17131F', opacity: o.dark ?? .2 }));
    f.rotation.x = -PI / 2; f.receiveShadow = true; s.add(f);
  }
  const S = { id, el, stage: el.querySelector('.stage'), s, root, cam: new THREE.PerspectiveCamera(20, 1, 1, 60), toys: [], phones: [], ready: false, t: 0, spin: 0, spinV: 0, ...o };
  scenes.push(S); return S;
}
const put = (S, g, x, y, z, sc = 1, ry = 0, rx = 0, rz = 0) => {
  g.position.set(x, y, z); g.scale.setScalar(sc); g.rotation.set(rx, ry, rz); g.base = { x, y, z, sc, ry, rx, rz };
  if (!g.parent) { S.root.add(g); S.toys.push(g); if (g.isPhone) { S.phones.push(g); if (S.seen) g.play(true); } g.hop = 0; g.v = 0; g.pop = still ? 1 : 0; g.delay = S.toys.length * .07; g.phase = S.toys.length * 1.7; }
  return g;
};
const look = (h, S, k = 1) => {
  const q = h.userData.q ??= { x: 0, y: 0 }; q.y = damp(q.y, (mouse.x * .55 + (touch ? sin(S.t * .7) * .25 : 0)) * k, 6, S.dt); q.x = damp(q.x, mouse.y * .2, 6, S.dt); h.rotation.set(q.x, q.y, 0);
};

// первый экран
scene('hero', {
  box: a => a > 1.15 ? [8.5, 3.55] : [4.75, 5.4], mid: a => a > 1.15 ? 1.42 : 2.42, pitch: .12,
  async build(S) {
    const [L, ser, bor, nap, r1, r2, ph] = await Promise.all(['letters', 'seryoga_sit', 'borik', 'napoleon', 'rabbit', 'rabbit'].map(toy).concat(phone('rabbits')));
    const V = new THREE.MeshPhysicalMaterial({ color: '#FF4F1F', roughness: .3, clearcoat: 1, clearcoatRoughness: .12, vertexColors: true });
    S.L = {}; for (const k of 'SPEL') { const g = new THREE.Group(), m = L.part(k); m.position.set(0, 0, 0); m.material = V; g.add(m); g.letter = true; g.rock = g.rv = 0; S.L[k] = g; }
    Object.assign(S, { ser, bor, nap, r1, r2, ph });
    ph.video.loop = false;
    const reel = ['rabbits', 'baboon', 'baarle', 'pisa', 'collage', 'molasses', 'zanzibar', 'vasa', 'batya']; let i = 0;
    ph.onend = () => ph.set(reel[++i % reel.length]);
  },
  layout(S, a) {
    const L = S.L;
    if (a > 1.15) {
      const x0 = -3.55, st = 1.58; 'SPEL'.split('').forEach((k, i) => put(S, L[k], x0 + i * st, 0, 0, 1, (i - 1.5) * -.04));
      put(S, S.ser, x0 + .02, 1.76, .1, .66, .12); put(S, S.nap, x0 + st * 2 + .06, 1.76, 0, .5, -.12);
      put(S, S.bor, x0 + st * 3 + .3, .45, .12, .66, -.2); put(S, S.r1, x0 + st + .42, 0, .75, .62, -.35); put(S, S.r2, x0 + st * 1.5 + .22, 0, .95, .46, .4);
      put(S, S.ph, 3.45, 1.28, .1, 1.5, -.34, -.06, -.05); seat(S.ser, L.S); seat(S.nap, L.E); seat(S.bor, L.L, 'right'); L.S.over = L.P.over = null;
    } else {
      const k = 1.0, y = 1.98; put(S, L.S, -1.62, y, 0, k); put(S, L.P, -.12, y, 0, k); put(S, L.E, -1.62, 0, 0, k); put(S, L.L, -.12, 0, 0, k);
      put(S, S.ser, -1.6, y + 1.76, .1, .66, .15); put(S, S.nap, -.05, y + 1.8, 0, .46, 0); put(S, S.bor, .2, .45, .12, .58, -.1);
      put(S, S.r1, -.86, 0, .8, .5, -.3); put(S, S.r2, -1.95, 0, .85, .4, .4); put(S, S.ph, 1.55, 1.9, .1, 2.0, -.3, -.04, -.03);
      seat(S.ser, L.S); seat(S.nap, L.P); seat(S.bor, L.L, 'right'); L.S.over = L.E; L.P.over = L.L;      // буквы в два ряда: нижняя подталкивает верхнюю
    }
  },
  tick(S, t) {
    look(S.ser.part('head'), S); look(S.bor.part('head'), S); look(S.nap.part('head'), S);
    S.ser.part('armR').rotation.z = sin(t * 5.5) * .22 * (sin(t * .9) > -.2 ? 1 : .15); S.bor.part('armR').rotation.x = sin(t * 1.6) * .12;
    S.nap.part('armR').rotation.z = sin(t * 3.4) * .13;
    hopper(S.r1, t, 0); hopper(S.r2, t, 1.3); S.ph.rotation.y += sin(t * .8) * .05;
  },
});
const hopper = (r, t, off) => { const c = (t + off) % 3.4, h = c < .45 ? sin(c / .45 * PI) : 0; r.position.y += h * .3; r.rotation.x += -h * .12; };

scene('toon', {
  box: () => [4.7, 4.5], mid: () => 1.98, pitch: .1, dark: .24,
  async build(S) { [S.tower, S.nap, S.r1, S.r2, S.r3, S.ph] = await Promise.all(['tower', 'napoleon', 'rabbit', 'rabbit', 'rabbit'].map(toy).concat(phone(SPEL.current.toon))); },
  layout(S) {
    put(S, S.tower, -1.2, 0, -1.1, 1.18); put(S, S.nap, -.98, 0, .95, .78, .22); put(S, S.ph, 1.0, 1.86, 0, 2.18, -.3, -.04, -.04);
    put(S, S.r1, -.05, 0, 1.55, .66, -.5); put(S, S.r2, -1.85, 0, 1.3, .5, .6); put(S, S.r3, 1.85, 0, 1.35, .56, -.7);
  },
  tick(S, t) {
    look(S.nap.part('head'), S); S.nap.part('armR').rotation.z = sin(t * 3.8) * .15;
    hopper(S.r1, t, 0); hopper(S.r2, t, 1.1); hopper(S.r3, t, 2.2); S.tower.rotation.y += S.spin + t * .12; S.tower.part('tower').rotation.z = -.105 + sin(t * 1.1) * .012;
  },
});

scene('series', {
  box: () => [4.7, 4.5], mid: () => 1.98, pitch: .1, shade: '#6b3500', dark: .3,
  async build(S) { [S.ser, S.bor, S.ph] = await Promise.all(['seryoga_stand', 'borik'].map(toy).concat(phone(SPEL.current.series))); },
  layout(S) { put(S, S.ph, 0, 1.92, -.45, 2.26, 0, -.04, .03); put(S, S.ser, -1.42, 0, .75, 1.18, .3); put(S, S.bor, 1.38, 0, .75, 1.1, -.32); },
  tick(S, t) {
    look(S.ser.part('head'), S); look(S.bor.part('head'), S, 1.2); S.ser.part('armR').rotation.z = sin(t * 6) * .25; S.ser.position.y += abs(sin(t * 3)) * .04;
    S.bor.part('armR').rotation.x = sin(t * 1.8) * .2; S.ph.rotation.y += sin(t * .7) * .12;
  },
});

scene('maps', {
  box: () => [4.7, 4.5], mid: () => 1.98, pitch: .12, shade: '#2c1470', dark: .24,
  async build(S) { [S.globe, S.house, S.ph] = await Promise.all(['globe', 'house'].map(toy).concat(phone(SPEL.current.maps))); S.ball = S.globe.part('globe'); S.q0 = S.ball.quaternion.clone(); },
  layout(S) { put(S, S.globe, -1.05, 0, .1, 1.32); put(S, S.ph, 1.12, 1.86, -.25, 2.18, -.32, -.04, -.04); put(S, S.house, .62, 0, 1.55, .72, -.42); },
  tick(S, t) { S.ball.quaternion.copy(S.q0).multiply(Q.setFromAxisAngle(UP, -1.75 + S.spin * 1.4 + (still ? 0 : sin(t * .28) * .75))); S.house.rotation.y += sin(t * .6) * .1; },
});
const Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

scene('motion', {
  box: () => [4.7, 4.5], mid: () => 2.0, pitch: .06, floor: false,
  async build(S) {
    const [m, ph] = await Promise.all([toy('motion'), phone(SPEL.current.motion)]); S.ph = ph;
    for (const k of ['headphones', 'cursor', 'curve', 'pill']) { const g = new THREE.Group(), p = m.part(k); p.position.set(0, 0, 0); g.add(p); S[k] = g; }
  },
  layout(S) {
    put(S, S.ph, .05, 2.0, 0, 2.3, .28, .05, .07); put(S, S.headphones, -1.68, 3.2, .5, 1.12, .55, .15, .2); put(S, S.cursor, 1.28, .95, 1.2, 1.12, -.35, 0, .05);
    put(S, S.curve, -1.42, .8, .9, 1.05, .3, 0, 0); put(S, S.pill, 1.42, 3.2, .4, 1.05, -.4, .1, -.12);
  },
  tick(S, t) {
    for (const g of S.toys) { g.position.y += sin(t * 1.1 + g.phase) * .09; g.rotation.z += sin(t * .8 + g.phase) * .05; }
    S.headphones.rotation.y += sin(t * .6) * .35 + S.spin; const c = (t % 2.6); if (c < .3) S.cursor.scale.multiplyScalar(1 - sin(c / .3 * PI) * .16); if (c > .1 && c < .5) S.pill.scale.multiplyScalar(1 + sin((c - .1) / .4 * PI) * .14);
  },
});

// комната сама проходит путь из ролика: серая модель, отделка, мебель, и снова
const DECOR = [['floorF', .5], ['wallL', 1.0], ['wallB', 1.3], ['rug', 1.95], ['sofa', 2.2], ['plant', 2.5], ['table', 2.75], ['lamp', 3.0], ['chair', 3.25], ['pic', 3.5]], ROOM_T = 11;
const spring = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - exp(-6 * x) * cos(x * 9), ease = x => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
scene('interior', {
  box: () => [4.7, 4.9], mid: () => 1.8, pitch: .3, shade: '#7a1f3a', dark: .24,
  async build(S) { [S.room, S.ph] = await Promise.all([toy('room'), phone(SPEL.current.interior, true)]); 
    S.decor = DECOR.map(([k, at]) => {               // стены не растягиваем, а открываем снизу вверх плоскостью отсечения
      const o = S.room.part(k); if (!k.startsWith('wall')) return [o, k, at];
      const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.clippingPlanes = [cut]; m.material.clipShadows = true; } }); return [o, k, at, cut];
    });
  },
  layout(S) { put(S, S.room, 0, 0, .35, 1.4, -.5); put(S, S.ph, .1, 3.08, -.9, 2.15, .14, -.2, PI / 2 + .04); },
  tick(S, t) {
    const u = still ? 6 : t % ROOM_T;
    for (const [o, k, at, cut] of S.decor) {
      const out = 1 - ease((u - ROOM_T + 1.1 - at * .12) / .4), flat = k === 'floorF';
      const s = max(.0001, (flat || cut ? ease((u - at) / .7) : spring((u - at) / .9)) * out); o.visible = s > .001;
      if (flat) o.scale.set(s, 1, 1); else if (cut) cut.constant = S.room.position.y + (.1 + 1.28 * s) * S.room.scale.y; else o.scale.setScalar(s);
    }
    S.room.rotation.y += S.spin + sin(t * .5) * .1; S.ph.position.y += sin(t * 1.1) * .05; S.ph.rotation.y += sin(t * .7) * .05;
  },
});

scene('games', {
  box: () => [4.7, 4.2], mid: () => 1.7, pitch: .14, shade: '#000000', dark: .5,
  async build(S) { [S.pad, S.ph] = await Promise.all([toy('gamepad'), phone(SPEL.current.games, true)]); },
  layout(S) { put(S, S.ph, 0, 2.42, -.3, 2.5, .16, -.05, PI / 2 - .05); put(S, S.pad, .1, .72, 1.3, 1.22, -.22, -.62, .06); },
  tick(S, t) { S.pad.position.y += sin(t * 1.3) * .06; S.pad.rotation.z += sin(t * 4.2) * .04; S.pad.rotation.y += S.spin; S.ph.position.y += sin(t * 1.1) * .05; },
});

scene('contact', {
  box: () => [4.7, 4.5], mid: () => 1.95, pitch: .1, shade: '#7a1500', dark: .32,
  async build(S) {
    const [m, ser] = await Promise.all([toy('contact'), toy('seryoga_stand')]);
    S.ser = ser; S.plane = new THREE.Group(); const p = m.part('plane'); p.position.set(0, 0, 0); S.plane.add(p);
    S.clap = new THREE.Group(); S.stick = m.part('stick'); S.clap.add(m.part('clap'), S.stick);
  },
  layout(S) { put(S, S.clap, .82, 0, .2, 1.45, -.32); put(S, S.ser, -1.05, 0, .55, 1.25, .28); put(S, S.plane, 0, 3.3, .4, .95); },
  tick(S, t) {
    look(S.ser.part('head'), S); S.ser.part('armR').rotation.z = sin(t * 6) * .25;
    const c = t % 3.2; S.stick.rotation.z = .42 * (c < .12 ? 1 - c / .12 : c < .3 ? 0 : min(1, (c - .3) / .5)) + .02;
    const a = t * .75; S.plane.position.set(cos(a) * 1.55, 3.25 + sin(a * 2) * .28 + S.ser.hop, sin(a) * 1.1); S.plane.rotation.set(.12, -a + PI, sin(a * 2) * -.12 - .35, 'YXZ');
  },
});

// ---------- размеры ----------
let W = 0, H = 0, fine = 1, slow = 0, acc = 0, cnt = 0, was = 0, fixed = false; const PAD = 140;
const ratio = () => fine * (touch ? min(devicePixelRatio, 1.75) : min(2, max(1.5, devicePixelRatio)));   // на обычном мониторе рисуем плотнее, чтобы края не были зубчатыми
function pace(dt) {                                  // слабая видеокарта: понемногу снижаем плотность, а не плавность
  if (fixed || dt > .2 || !scenes[0].ready) return; acc += dt; if (++cnt < 45) return; const f = cnt / acc; acc = cnt = 0;
  const set = k => { fine = k; gl.setPixelRatio(ratio()); scenes.forEach(s => s.key = ''); };
  if (was) { if (f < was * 1.12) { set(fine / .8); fixed = true; } was = 0; return; }      // не помогло (экран сам держит 30 кадров): возвращаем чёткость
  slow = f < 40 ? slow + 1 : 0; if (slow > 1) { if (fine < .6) fixed = true; else { was = f; set(fine * .8); slow = 0; } }
}
function size() {
  const w = document.documentElement.clientWidth, h = innerHeight;
  if (w === W && abs(h - H) < 120 && H) return;       // адресная строка на телефоне не должна дёргать сцену
  W = w; H = h; gl.setPixelRatio(ratio()); gl.setSize(W, H + PAD * 2); scenes.forEach(s => s.key = '');
}
function frameCam(S, sec, st) {
  const k = [sec.width, sec.height, st.width, st.height, st.left - sec.left, st.top - sec.top].map(Math.round).join();
  if (k === S.key) return; S.key = k;
  const a = st.width / st.height, [bw, bh] = S.box(a), y = S.mid(a), D = 16;
  if (S.shape !== (a > 1.15)) { S.shape = a > 1.15; S.layout(S, a); }
  const wpp = max(bw / st.width, bh / st.height);                      // мировых единиц в одном пикселе
  S.cam.fov = 2 * Math.atan(wpp * sec.height / 2 / D) * 180 / PI; S.cam.aspect = sec.width / sec.height;
  S.cam.position.set(0, y + D * sin(S.pitch), D * cos(S.pitch)); S.cam.lookAt(0, y, 0);
  const dx = sec.width / 2 - (st.left - sec.left + st.width / 2), dy = sec.height / 2 - (st.top - sec.top + st.height / 2);
  S.cam.setViewOffset(sec.width, sec.height, dx, dy, sec.width, sec.height); S.cam.updateProjectionMatrix();
}

// ---------- клики: игрушка подпрыгивает, телефон открывает ролик, сцену можно крутить ----------
const ray = new THREE.Raycaster(), P2 = new THREE.Vector2();
function hit(S, e) {
  const r = S.el.getBoundingClientRect(); P2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(P2, S.cam); const h = ray.intersectObjects(S.toys, true)[0]; if (!h) return null;
  let o = h.object; while (o && !S.toys.includes(o)) o = o.parent; return o;
}
for (const S of scenes) {
  let drag = null;
  S.stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, d: 0, s: S.spin }; });
  addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; drag.d = max(drag.d, abs(dx), abs(e.clientY - drag.y)); S.spin = drag.s + dx * .008; }, { passive: true });
  addEventListener('pointercancel', () => drag = null);
  addEventListener('pointerup', e => {
    if (!drag) return; const d = drag.d; drag = null; if (d > 8 || !S.ready) return;
    const g = hit(S, e); if (!g) return; if (g.isPhone) SPEL.open(g.clip); else if (!still) { const o = g.on || g; if (o.hop < .3) o.v = 3.25; }      // герой прыгает вместе со своей буквой
  });
  if (!touch) S.stage.addEventListener('pointermove', e => { if (S.ready && !drag) S.stage.style.cursor = hit(S, e) ? 'pointer' : ''; });
}
SPEL.onPick = (k, id) => { const S = scenes.find(s => s.id === k); S?.ph?.set(id); };

// ---------- сборка сцен: первая сразу, остальные заранее, до прокрутки ----------
async function make(S) {
  if (S.making) return; S.making = true;
  const w = document.createElement('div'); w.className = 'wait'; w.textContent = 'Расставляю игрушки'; const tm = setTimeout(() => S.stage.append(w), 500);
  try { await S.build(S); S.at = performance.now() | 0; S.key = ''; S.shape = null; S.ready = true; if (S.id in SPEL.current) S.ph?.set(SPEL.current[S.id]); }
  catch (e) { console.error(S.id, e); }
  clearTimeout(tm); w.remove(); kick();
}
const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) make(scenes.find(s => s.el === e.target)); }), { rootMargin: '120% 0px' });
make(scenes[0]).then(() => scenes.forEach(s => near.observe(s.el)));

// ---------- кадр ----------
let last = 0, frames = 0, wake = true;
const kick = () => { wake = true; };
function tick(now) {
  requestAnimationFrame(tick);
  const raw = (now - last) / 1000 || .016, dt = min(.05, raw); last = now;
  if (document.hidden) return;
  size(); pace(raw);
  const top = scrollY; if (still && top === S0 && !wake) return; S0 = top; wake = false;
  canvas.style.transform = `translate3d(0,${top - PAD}px,0)`;
  mouse.x = damp(mouse.x, mouse.tx, 5, dt); mouse.y = damp(mouse.y, mouse.ty, 5, dt);
  gl.setScissorTest(false); gl.clear(); gl.setScissorTest(true);
  const busy = document.getElementById('player').open;
  for (const S of scenes) {
    const r = S.el.getBoundingClientRect(), seen = r.bottom > -PAD && r.top < H + PAD, core = r.bottom > H * .15 && r.top < H * .85;
    if (S.ready && S.seen !== (core && !busy)) { S.seen = core && !busy; S.phones.forEach(p => p.play(S.seen)); }
    if (!seen || !S.ready) continue;
    if (core) S.met = true;
    frameCam(S, r, S.stage.getBoundingClientRect());
    S.dt = dt; if (!still) S.t += dt;
    for (const g of S.toys) {
      const b = g.base; if (S.met && !S.met1) S.met1 = performance.now() | 0; if (S.met && g.pop < 1) { g.delay -= dt; if (g.delay <= 0) g.pop = min(1, g.pop + dt * 1.7); }
      g.v -= 12 * dt; g.hop += g.v * dt;
      if (g.over) { const f = g.over.hop + HIGH * (g.over.scale.y - 1) - .16; if (g.over.pop >= 1 && g.hop < f) { g.hop = f; g.v = max(g.v, g.over.v); } }
      if (g.hop < 0) { if (g.letter && g.v < -1.6) { g.rv += (g.position.x > -1 ? .55 : -.55); g.v *= -.3; } else g.v = 0; g.hop = 0; }
      const p = g.pop, k = p >= 1 ? 1 : max(.001, 1 - exp(-6 * p) * cos(p * 9)), q = 1 + min(.12, g.hop * .2);
      g.position.set(b.x, b.y + g.hop, b.z); g.scale.set(b.sc * k / Math.sqrt(q), b.sc * k * q, b.sc * k / Math.sqrt(q)); g.rotation.set(b.rx, b.ry, b.rz);
      if (g.letter) { g.rv += (-95 * g.rock - 6 * g.rv) * dt; g.rock += g.rv * dt; g.rotation.z += g.rock; }
      if (g.arms) { ride(g, dt); for (const a of g.arms) a.rotation.set(0, 0, 0); }
    }
    S.root.rotation.y = mouse.x * .07;
    S.tick(S, S.t);
    for (const g of S.toys) if (g.arms) panic(g, S.t);
    const y = H + PAD * 2 - (r.bottom + PAD);
    gl.setViewport(r.left, y, r.width, r.height); gl.setScissor(r.left, y, r.width, r.height); gl.render(S.s, S.cam);
  }
  frames++;
}
let S0 = -1;
requestAnimationFrame(tick);
SPEL.debug = { scenes, gl, frames: () => frames, THREE };
