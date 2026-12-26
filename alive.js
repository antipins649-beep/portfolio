// Живое поведение игрушек: взгляд, моргание, дыхание, ноги, случайные жесты. Ничего не ходит по кругу: всё выбирается случайно и у каждого своё.
import * as THREE from 'three';
const { sin, cos, PI, min, max, abs, exp, atan2, hypot } = Math;
const damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt)), clamp = (x, a, b) => min(b, max(a, x)), rnd = (a, b) => a + Math.random() * (b - a);
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, pick = l => l[Math.random() * l.length | 0];
const env = (t, d, a = .4, b = .45) => smooth(t / a) * smooth((d - t) / b);      // плавно вошёл в жест, плавно вышел
const V = new THREE.Vector3(), LID = -2.23;                                      // LID: веко Борика открыто

// жесты: [имя, длительность, вес]
const ACTS = {
  seryoga: [['wave', 2.6, 3], ['scratch', 2.2, 2], ['stretch', 2.6, 1.3], ['down', 2.4, 1.6], ['shrug', 1.5, 1.4]],
  napoleon: [['offer', 2.8, 2.2], ['raise', 2.2, 1.6], ['tap', 2.4, 2], ['puff', 2.6, 1.6]],
  borik: [['eat', 3.6, 2.4], ['belly', 2.4, 2], ['yawn', 2.4, 1], ['toes', 2.2, 1.6]],
  rabbit: [['hop', .5, 2.4], ['ear', .55, 3], ['listen', 2, 1.6], ['sniff', 1.5, 2.6]],
};
const HIP = { seryoga: .60, napoleon: .60, borik: .1, rabbit: .04 };

// ---------- сборка: торс дышит отдельно от ног, глаза и веки едут вместе с головой ----------
export function rig(g, name) {
  const kind = name.split('_')[0], P = k => g.part(k), m = g.children[0], sit = name.endsWith('sit'), stand = !sit && (kind === 'seryoga' || kind === 'napoleon');
  const T = new THREE.Group(); T.position.y = sit ? 0 : HIP[kind]; m.add(T); g.updateMatrixWorld(true);
  const to = (a, ...l) => l.forEach(k => { const o = P(k); if (o && a) a.attach(o); });
  to(P('head'), 'eyes', 'brows', 'eyeL', 'eyeR', 'lidL', 'lidR', 'nose', 'earL', 'earR'); to(P('armL'), 'foreL'); to(P('armR'), 'foreR');
  to(T, 'body', 'head', 'armL', 'armR', 'tail'); if (sit) to(T, 'legL', 'legR');
  const r = { T, y0: T.position.y, head: P('head'), eyes: P('eyes'), brows: P('brows') };
  for (const k of ['eye', 'lid', 'ear', 'arm', 'fore', 'leg', 'foot']) r[k] = P(k + 'L') ? [P(k + 'L'), P(k + 'R')] : null;
  r.nose = P('nose'); r.tail = P('tail'); r.head.rotation.order = 'YXZ';
  r.home = r.leg?.map(o => o.position.x); r.ny = r.nose?.position.y; r.faces = [r.eyes, r.brows, ...(r.eye || []), ...(r.lid || [])].filter(Boolean);
  r.eyeY = { seryoga: .4, napoleon: .38, borik: .5, rabbit: .16 }[kind];
  g.rig = r;
  g.mind = { kind, sit, stand, yaw: 0, pit: 0, roll: 0, rollTo: 0, ey: 0, ep: 0, jx: 0, jy: 0, jAt: 0, look: { you: 1 }, next: rnd(.6, 1.6), speed: 5, blink: -1, blinkAt: rnd(1, 3.5), act: null, last: '', actAt: rnd(1.2, 4),
    amp: .5, ampTo: .7, ampAt: 0, ph: rnd(0, 6), sh: 0, shTo: 0, shAt: rnd(1, 3), face: 0, faceTo: 0, faceFrom: 0, seed: rnd(0, 9), nose: 0, ear: [0, 0], brow: 0, wv: 0 };
  return g;
}

// ---------- внимание ----------
function choose(g, S, c) {
  const m = g.mind, L = [], others = S.toys.filter(o => o !== g && (o.mind || o.isPhone));
  if (c.fresh) L.push([{ mouse: 1 }, 5]);
  if (S.star) L.push([{ o: S.star }, 5]);
  if (others.length) L.push([{ o: pick(others) }, 3.2]);
  L.push([{ you: 1 }, 2.2], [{ yaw: rnd(.35, .95) * (Math.random() < .5 ? -1 : 1), pit: rnd(-.25, .3) }, 2.4]);
  let r = Math.random() * L.reduce((s, x) => s + x[1], 0); m.look = L.find(x => (r -= x[1]) <= 0)?.[0] || L[0][0];
  m.next = m.look.mouse ? rnd(1.6, 4) : rnd(.8, 2.8); m.speed = rnd(2.6, 7); m.rollTo = Math.random() < .5 ? rnd(-.13, .13) : 0;
}
function where(g, S, c) {                                // куда повернуть голову, чтобы видеть цель
  const m = g.mind, l = m.look; let p;
  if (l.o) { p = V.copy(l.o.position); p.y += l.o.isPhone ? 0 : l.o.mind ? (l.o.rig.head.position.y + l.o.rig.y0) * l.o.scale.y : .3; }
  else if (l.mouse) p = c.mouse(S, V); else if (l.you) p = V.copy(S.cam.position); else return [l.yaw, l.pit];
  g.updateWorldMatrix(true, false); g.worldToLocal(p);
  const x = p.x, y = p.y - (g.rig.head.position.y + g.rig.y0 + g.rig.eyeY), yaw = atan2(x, p.z);
  if (abs(yaw) > 2) return [clamp(yaw, -1, 1), 0];
  return [clamp(yaw, -1.05, 1.05), clamp(-atan2(y, hypot(x, p.z)), -.42, .5)];
}
export const notice = (S, src) => { for (const g of S.toys) if (g.mind && g !== src && g.on !== src) { const m = g.mind; m.look = { o: src }; m.next = rnd(1.1, 1.9); m.speed = 9; m.brow = 1; if (m.act && !['hop', 'ear'].includes(m.act.n)) m.act.d = min(m.act.d, m.act.t + .4); } };

// ---------- один кадр ----------
export function live(g, S, dt, c) {
  const m = g.mind, r = g.rig, t = S.t, scared = g.f > .3;
  // жест
  if (m.act) { m.act.t += dt; if (m.act.t >= m.act.d || scared) { m.last = m.act.n; m.act = null; m.actAt = m.kind === 'rabbit' ? rnd(.25, 1.6) : rnd(.9, 3.6); } }
  else if (!scared && g.pop >= 1 && (m.actAt -= dt) <= 0) {
    const L = ACTS[m.kind].filter(a => a[0] !== m.last); let q = Math.random() * L.reduce((s, a) => s + a[2], 0); let a = L.find(a => (q -= a[2]) <= 0) || L[0];
    if (!m.last && m.kind === 'seryoga') a = ACTS.seryoga[0];                    // сначала поздоровался
    m.act = { n: a[0], t: 0, d: a[1] * rnd(.9, 1.2), s: Math.random() < .5 ? 0 : 1 };
    if (a[0] === 'hop') { m.faceFrom = m.face; m.faceTo = Math.random() < .6 ? rnd(-.55, .55) : m.face; }
  }
  const A = m.act, at = A ? A.t : 0, e = A ? env(A.t, A.d) : 0, is = n => A?.n === n ? e : 0;
  // взгляд: сначала глаза, за ними голова
  if ((m.next -= dt) <= 0) { const y = m.yaw; choose(g, S, c); if (Math.random() < .55 && m.blink < 0) m.blinkAt = .02; }
  let [ty, tp] = where(g, S, c), shut = 0, tx = 0;
  if (is('wave')) { const l = m.look; m.look = { you: 1 };[ty, tp] = where(g, S, c); m.look = l; }
  if (is('down')) { tp = .5; ty *= .3; } if (is('stretch') || is('yawn')) { tp = -.34 * e; ty *= .3; shut = e; }
  if (is('puff')) { tp = -.3; ty = .55 * (A.s ? 1 : -1); shut = e * .25; } if (is('raise')) { ty = .75; tp = -.12; } if (is('eat')) { ty = .22; tp = .16; } if (is('toes') || is('belly')) { tp = .42; ty *= .5; } if (is('listen')) tp = -.15; if (is('sniff')) tp = -.1 + .1 * sin(A.t * 7);
  if (is('scratch')) { ty = -.2; tp = .08; } if (is('offer')) { ty = .1; tp = .34; }
  if (scared) ty *= .3; if (m.lim) ty = clamp(ty, m.lim[0], m.lim[1]);            // lim: рядом буква, дальше не повернуться
  m.yaw = damp(m.yaw, ty * .82, m.speed, dt); m.pit = damp(m.pit, tp * .8, m.speed, dt); m.roll = damp(m.roll, m.rollTo + is('scratch') * .16 + is('shrug') * .14 * (A?.s ? 1 : -1), 3, dt);
  if ((m.jAt -= dt) <= 0) { m.jAt = rnd(.35, 1.3); m.jx = rnd(-.05, .05); m.jy = rnd(-.035, .035); }      // глаза никогда не застывают
  m.ey = damp(m.ey, clamp((ty - m.yaw) * .8 + m.jx, -.17, .17), 26, dt); m.ep = damp(m.ep, clamp((tp - m.pit) * .8 + m.jy, -.12, .12), 26, dt);
  r.head.rotation.set(m.pit, m.yaw, m.roll + sin(t * .9 + m.seed) * .012);
  // моргание
  if (m.blink < 0 && (m.blinkAt -= dt) <= 0) m.blink = 0;
  let b = 0; if (m.blink >= 0) { m.blink += dt; const x = m.blink; b = x < .07 ? x / .07 : x < .11 ? 1 : max(0, 1 - (x - .11) / .13); if (x > .24) { m.blink = -1; m.blinkAt = Math.random() < .22 ? .07 : rnd(1.3, 4.6); } }
  b = max(b, shut);
  if (r.eyes) { r.eyes.rotation.set(m.ep, m.ey, 0); r.eyes.scale.y = 1 - .9 * b; }
  m.brow = max(0, m.brow - dt * .8); if (r.brows) r.brows.rotation.x = -.05 * min(1, max(m.brow, is('wave'), is('shrug'), is('raise'))) + .03 * b;
  if (r.lid) { for (const o of r.eye) o.rotation.set(m.ep * 2.1, m.ey * 1.9, 0); for (const o of r.lid) o.rotation.x = LID * (1 - b) + clamp(m.pit + m.ep, -.2, .5) * .45 * (1 - b) + (1 - b) * .06 * sin(t * .5 + m.seed); }
  else if (r.eye) for (const o of r.eye) o.scale.y = 1 - .88 * b;
  // дыхание и корпус
  const br = sin(t * 1.9 + m.seed), T = r.T; T.scale.set(1 - br * .004, 1 + br * .011 + is('stretch') * .035 + is('puff') * .045 + is('listen') * .05, 1 + br * .006 + is('puff') * .03);
  T.rotation.set(is('down') * .07 - is('stretch') * .05 - is('puff') * .07 - is('listen') * .16 + is('offer') * .07, m.yaw * .13, 0); T.position.x = 0;
  // ноги
  if ((m.ampAt -= dt) <= 0) { m.ampAt = rnd(1.4, 4); m.ampTo = Math.random() < .25 ? .08 : rnd(.35, 1); m.wv = rnd(2.2, 4.2); }
  m.amp = damp(m.amp, is('down') ? 1 : m.ampTo, 2.2, dt); m.ph += dt * (m.wv || 3) * (is('down') ? 1.5 : 1);
  if (m.sit) r.leg.forEach((o, i) => { const q = m.ph + i * PI * .92; o.rotation.set(-m.amp * (.17 + .19 * sin(q)), 0, (i ? 1 : -1) * (.03 + m.amp * .035 * sin(q * .5 + 1))); });
  if (m.stand) {                                         // переносит вес с ноги на ногу
    if ((m.shAt -= dt) <= 0) { m.shAt = rnd(1.8, 4.6); m.shTo = pick([-1, 1, 0].filter(x => x !== m.shTo)); }
    m.sh = damp(m.sh, m.shTo, 2.6, dt); const d = m.sh * .062; T.position.x = d; T.rotation.z = -m.sh * .035;
    const tap = is('tap') * max(0, sin(at * 11)) * .2, idle = max(0, sin(m.ph * .8)) * m.amp * .3;      // свободная нога покачивается
    r.leg.forEach((o, i) => { const free = i ? max(0, -m.sh) : max(0, m.sh); o.position.x = r.home[i] + d; o.rotation.set(-(free * idle + (i ? tap : 0)), (i ? 1 : -1) * .16 * free, -d / .58); });
  }
  if (r.foot) r.foot.forEach((o, i) => { const q = m.ph * 1.25 + i * 2.2, k = max(m.amp * .5, is('toes')); o.rotation.set(-max(0, sin(q * (is('toes') ? 2.2 : 1))) * .42 * k, sin(q * .7) * .2 * k, 0); });
  if (r.tail) r.tail.rotation.set(sin(t * 1.3 + m.seed) * .05, sin(t * 1.1 + m.seed) * .16 + sin(t * 2.7) * .05 * m.amp, sin(t * .8) * .06);
  // руки
  if (m.kind === 'seryoga') {
    const [L, R] = r.arm, [l, q] = r.fore, w = is('wave'), s = is('scratch'), h = is('shrug'), st = is('stretch'), n = sin(t * 1.3 + m.seed);
    R.rotation.set(-s * .12, 0, w * 1.02 + s * 1.55 + st * 2.15 + h * .34 + n * .025); q.rotation.set(-h * .2, 0, w * (1.95 + sin(at * 10.5) * .34) + s * (2.05 + sin(at * 15) * .1) + st * .35 + h * .75 + n * .03);
    L.rotation.set(0, 0, -st * 2.15 - h * .34 - n * .025); l.rotation.set(-h * .2, 0, -st * .35 - h * .75 - n * .03);
    T.rotation.z += -w * .05 + s * .05;
  }
  if (m.kind === 'napoleon') { const [L, R] = r.arm, n = sin(t * 1.5 + m.seed); R.rotation.set(is('offer') * (.95 + sin(at * 6) * .07), -is('offer') * .3, is('raise') * .28 - is('offer') * .25 - is('puff') * .3 + n * .03); L.rotation.set(0, 0, n * .02 + is('puff') * .05); }
  if (m.kind === 'borik') {
    const [L, R] = r.arm, n = sin(t * 1.4 + m.seed), E = is('eat'), B = is('belly'), chew = E * sin(at * 13);
    R.rotation.set(E * (.38 + chew * .03) + n * .03, -E * 1.0, n * .02); L.rotation.set(-B * (.42 + sin(at * 14) * .13), B * .42, 0);
    g.calm.position.y = -abs(chew) * .022; r.head.rotation.x += chew * .02;
  } else if (g.calm) g.calm.position.y = 0;
  // заяц
  if (m.kind === 'rabbit') {
    const H = A?.n === 'hop' ? A.t / A.d : -1, up = H > .18 ? sin((H - .18) / .82 * PI) : 0, vel = H > .18 ? cos((H - .18) / .82 * PI) : 0, sq = H >= 0 ? max(0, sin(min(1, H / .2) * PI)) + (H > .85 ? sin((H - .85) / .15 * PI) * .7 : 0) : 0;
    if (H >= 0) m.face = m.faceFrom + (m.faceTo - m.faceFrom) * smooth((H - .15) / .7);
    g.position.y += up * .30 * g.base.sc; g.rotation.y += m.face; g.rotation.x += -vel * .16 * (up > 0 ? 1 : 0); T.scale.y *= 1 - sq * .13; T.scale.x *= 1 + sq * .06; T.scale.z *= 1 + sq * .06;
    const lag = clamp(vel * .5 + g.v * .12, -.6, .6), li = is('listen');
    r.ear.forEach((o, i) => { const sgn = i ? 1 : -1, fl = A?.n === 'ear' && A.s === i ? sin(A.t / A.d * PI * 3) * (1 - A.t / A.d) * .5 : 0; m.ear[i] = damp(m.ear[i], lag, 14, dt);
      o.rotation.set(-m.ear[i] * .9 + .1 * sin(t * .8 + i * 2 + m.seed) - li * .12 + fl * .5 - m.pit * .25, li * sgn * -.35 + fl, -sgn * (.05 * sin(t * .6 + i) + li * -.06) + m.yaw * -.07); });
    m.nose = damp(m.nose, sin(t * .7 + m.seed) > -.2 || is('sniff') ? 1 : 0, 8, dt); const tw = sin(t * 19) * m.nose * (is('sniff') ? 1.5 : 1); r.nose.position.y = r.ny + tw * .0045; r.nose.scale.set(1 + tw * .08, 1 - tw * .1, 1);
  }
}

// ---------- мех: тонкие слои над телом, в каждом видны только срезы ворсинок ----------
const FUR = {}, N = matchMedia('(hover: none)').matches ? 6 : 12;
function furMat(src) {
  if (FUR[src.uuid]) return FUR[src.uuid];
  const m = src.clone(); m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vB;')
      .replace('#include <begin_vertex>', `float hh = (float(gl_InstanceID) + 1.) / ${N}.; vH = hh; vB = position; vec3 transformed = position + normal * hh * .021 + vec3(0., -.010, -.004) * hh * hh;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vH; varying vec3 vB;
      vec4 h4(vec3 p) { p = fract(p * vec3(.1031, .1130, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxyz + p.yxxz) * p.zyxx * 1.7); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q = vB * 62., i0 = floor(q - .5); float d = 9., id = 0.;
      for (int k = 0; k < 8; k++) { vec3 c = i0 + vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)); vec4 h = h4(c + 91.); float l = length(q - c - .25 - h.xyz * .5); if (l < d) { d = l; id = h.w; } }
      float r = (.74 - .50 * vH) * (.75 + .5 * id), a = smoothstep(r + .10, r - .10, d) * step(vH, .55 + .5 * id);
      if (a < .08) discard; diffuseColor.a = a; diffuseColor.rgb *= mix(.84, 1.04, vH) * (.91 + .15 * id);`);
  };
  m.customProgramCacheKey = () => 'fur' + N; return FUR[src.uuid] = m;
}
export function fur(g) {
  const L = []; g.traverse(o => { if (o.isMesh && o.material.name === 'fur') L.push(o); });
  for (const o of L) {
    const s = new THREE.InstancedMesh(o.geometry, furMat(o.material), N), I = new THREE.Matrix4(); for (let i = 0; i < N; i++) s.setMatrixAt(i, I);
    s.castShadow = false; s.receiveShadow = true; s.frustumCulled = false; o.add(s);
  }
  return g;
}
