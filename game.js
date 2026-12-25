// The fight itself: input, movement, hits, monsters, effects and drawing.
{
const { HEROES, FOES } = CAST, $ = s => document.querySelector(s), cv = $('#game'), g = cv.getContext('2d');
const DT = 1 / 60, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// How the fight feels. Higher is faster, heavier or harder.
const FEEL = {
  run: 1.22, attack: 1.2, dodge: 1.1, cancel: .9,        // hero: running, clip speed, how early the next move may cut in
  stop: 1.5, push: 1.3, shake: 1.5,                      // impact: freeze on hit, knockback, screen shake
  foeSpeed: 1.2, foeWind: .78, foeRest: .6, foeDmg: 1.35, foeHp: 1.3, atOnce: 3,
  bossSpeed: 1.25, bossHp: 1.6, bossRest: .6, bossRage: 1.2, bossPoise: 700,
};
let vw = 400, vh = 300, zoom = 3, world;

// ---------- pixel effect layers ----------
class Layer {
  size(w, h) { this.w = w; this.h = h; this.cv = canvas(w, h); this.g = this.cv.getContext('2d'); this.im = this.g.createImageData(w, h); this.o = new Uint32Array(this.im.data.buffer); }
  flush() { this.g.putImageData(this.im, 0, 0); g.drawImage(this.cv, 0, 0); this.o.fill(0); }
  pt(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.o[y * this.w + x] = c; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.pt(x + i, y + j, c); }
  // shade(u, v) -> brightness 0..1 looked up in the ramp, dithered at the edges
  tri(a, b, c, r) {
    const A = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(A) < .3) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + .5, Y = y + .5, w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / A, w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / A, w0 = 1 - w1 - w2;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const v = w0 * a[2] + w1 * b[2] + w2 * c[2], q = v * r.length + (BAYER[(y & 3) * 4 + (x & 3)] - .5) * 1.1;
      if (q < r.length) this.o[y * this.w + x] = r[Math.max(0, q | 0)];
    }
  }
  line(x0, y0, x1, y1, w, c) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)); for (let i = 0; i <= n; i++) this.rect(Math.round(mix(x0, x1, i / n) - w / 2), Math.round(mix(y0, y1, i / n) - w / 2), w, w, c); }
  // flat ring on the ground; fade 0..1 dissolves it
  ring(x, y, r, th, c, fade = 0, sq = S) {
    const ry = r * sq; for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(r); i <= r; i++) {
      const d = Math.hypot(i, j / sq); if (d > r || d < r - th) continue;
      if (BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] < fade) continue; this.pt(x + i, y + j, c);
    }
  }
  disc(x, y, r, ra, fade = 0) { for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) { const d = Math.hypot(i, j) / r; if (d > 1 || BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] < fade) continue; this.pt(x + i, y + j, ra[Math.min(ra.length - 1, d * d * ra.length | 0)]); } }
}
const top = new Layer, low = new Layer;
function fit() {
  const w = innerWidth, h = innerHeight, want = Math.max(w / 400, Math.min(h / 300, w / 230)), fine = devicePixelRatio >= 2 ? 2 : 1;
  zoom = clamp(Math.round(want * fine) / fine, fine === 2 ? 1.5 : 2, 9);
  vw = Math.ceil(w / zoom); vh = Math.ceil(h / zoom); cv.width = vw; cv.height = vh; cv.style.width = vw * zoom + 'px'; cv.style.height = vh * zoom + 'px';
  g.imageSmoothingEnabled = false; top.size(vw, vh); low.size(vw, vh);
}
addEventListener('resize', fit); fit();

// ---------- sound: all synthesised ----------
let ac, out, muted = false, hush;
function audio() { if (ac) return; try { ac = new AudioContext; out = ac.createGain(); out.gain.value = .32; out.connect(ac.destination); hush = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hush.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { ac = null; } }
function air(f0, f1, t, v, q = 1.2, type = 'bandpass') { if (!ac || muted || G.demo) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(), n = ac.currentTime; s.buffer = hush; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + t); a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.001, n + t); s.connect(f).connect(a).connect(out); s.start(n, Math.random()); s.stop(n + t); }
function tone(f0, f1, t, v, type = 'square', wait = 0) { if (!ac || muted || G.demo) return; const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime + wait; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + t); a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(a).connect(out); o.start(n); o.stop(n + t); }
const SFX = {
  swing: () => air(700, 2600, .13, .5), hit: big => { tone(big ? 130 : 180, 36, big ? .36 : .17, big ? 1.4 : .95, 'triangle'); tone(big ? 70 : 95, 30, big ? .3 : .12, big ? 1.1 : .6, 'sine'); air(big ? 1200 : 2400, 300, big ? .28 : .1, big ? 1 : .6, .7); }, hurt: () => { tone(300, 80, .2, .4, 'sawtooth'); air(900, 200, .16, .6); },
  dash: () => air(500, 3200, .16, .35, .8), fire: () => air(400, 1400, .4, .8, .6), zap: () => { tone(1800, 120, .2, .25, 'sawtooth'); air(5000, 900, .2, .5); }, boom: () => { tone(110, 28, .6, 1.2, 'sine'); air(900, 60, .7, 1.2, .5, 'lowpass'); }, wind: () => air(300, 1800, .5, .8, 2),
  heal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .35, .16, 'triangle', i * .07)), ult: () => { tone(90, 700, .5, .3, 'sawtooth'); air(200, 5000, .55, .6); }, swap: () => { tone(500, 1000, .1, .2); }, die: () => tone(500, 60, .25, .3, 'square'), slow: () => tone(900, 180, .5, .3, 'sine'),
};

// ---------- state ----------
const G = { demo: true, time: 0, stop: 0, slow: 0, shake: 0, combo: 0, comboT: 0, wave: 0, foes: [], heroes: [], cur: 0, bits: [], shots: [], zones: [], solids: [], ribbons: [], ghosts: [], nums: [], later: [], cam: [0, -20], cut: 0, over: false, next: 0, flash: 0 };
window.GAME = G;
const hero = () => G.heroes[G.cur], alive = () => G.foes.filter(f => f.hp > 0 && f.state !== 'spawn');
const fwd = a => [Math.sin(a * D2R), Math.cos(a * D2R)], yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z) / D2R, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const later = (t, f) => G.later.push({ t, f });

const rigged = (kit, k = 1) => ({ kit, k, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, px: 0, py: 0, pz: 0, yaw: 0, pose: { ...kit.stance }, anim: null, phase: 0, time: rnd(9), lag: [0, 0, 0], lagv: [0, 0, 0], whirl: 0, lastYaw: 0, flash: 0, rig: 1,
  ch: Object.fromEntries(Object.entries(kit.chains).map(([n, c]) => [n, Object.assign(new Chain(c[2], c[3], c[4], c[5]), { at: c[0], off: c[1] })])) });
const makeHero = (id, i) => Object.assign(rigged(HEROES[id]), { id, i, hero: 1, hp: HEROES[id].hp, max: HEROES[id].hp, r: 9, cd: { s1: 0, s2: 0 }, ult: 40, step: 0, stepT: 0, inv: 0, stun: 0, buf: null });

function makeFoe(type, x, z, wait = 0, alt) {
  const k = FOES[type], f = Object.assign(k.rig ? rigged(k, k.k) : { kit: k, k: k.k || 1, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, time: rnd(9), flash: 0 }, { type, x, z, px: x, pz: z, hp: k.hp * (k.boss ? FEEL.bossHp : FEEL.foeHp), max: k.hp * (k.boss ? FEEL.bossHp : FEEL.foeHp), r: k.r, state: 'spawn', t: -wait, squash: 1, hop: 0, stretch: 1, kick: 0, alt, cool: rnd(.6, 1.8), poise: 0 });
  G.foes.push(f); return f;
}
const WAVES = [
  () => [['slime', -70, -60], ['slime', 70, -60], ['slime', 0, -110], ['slime', 110, 30, 1]],
  () => [['rabbit', -90, -70], ['rabbit', 90, -70], ['slime', -40, -120, 1], ['slime', 40, -120], ['rabbit', 0, -140]],
  () => [['rabbit', -120, 0], ['rabbit', 120, 0], ['rabbit', -60, -130], ['rabbit', 60, -130], ['slime', -140, 60], ['slime', 140, 60], ['slime', 0, -150, 1]],
  () => [['alpha', 0, -130], ['slime', -120, -40], ['slime', 120, -40, 1]],
];
function nextWave() {
  const n = G.wave++ % WAVES.length, list = WAVES[n]();
  list.forEach(([t, x, z, a], i) => makeFoe(t, x, z, .25 + i * .16, a));
  $('#wave').innerHTML = `Đợt ${n + 1}/${WAVES.length}<span id="combo"></span>`;
  if (!G.demo) say(n === 3 ? 'Thỏ đầu đàn' : `Đợt ${n + 1}`, 1.3);
}
let sayT; function say(s, t = 1, side) { const e = $('#say'); e.textContent = s; e.classList.toggle('side', !!side); e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), t * 1000); }

function reset(demo) {
  Object.assign(G, { demo, foes: [], bits: [], shots: [], zones: [], solids: [], ribbons: [], ghosts: [], nums: [], later: [], cur: 0, wave: demo ? 1 : 0, combo: 0, over: false, next: demo ? .2 : .9, stop: 0, slow: 0, cut: 0 });
  G.heroes = Object.keys(HEROES).map(makeHero); G.heroes.forEach(h => { h.z = h.pz = 40; });
  buildHud(); document.body.classList.toggle('demo', demo);
}

// ---------- effects ----------
function bit(x, y, z, o) { if (G.bits.length < 700) G.bits.push({ x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: .94, s: 2, t: 0, life: .5, ...o }); }
function burst(x, y, z, n, sp, r, o = {}) { for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(.25, 1) * sp; bit(x, y, z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(-.2, 1) * sp * .8, r, life: rnd(.25, .6), s: rnd() < .4 ? 3 : 2, g: 260, ...o }); } }
const zone = o => G.zones.push({ t: 0, life: .5, ...o });
const quake = v => { if (!calm) G.shake = Math.max(G.shake, v); };
function spikeRing(x, z, r, n, h, mat, life = .9) {
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(.2), d = r * rnd(.82, 1.08), H = h * rnd(.7, 1.2), lean = rnd(.1, .35);
    G.solids.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, t: -i * .006, life, draw(t) { const up = clamp(t / .07, 0, 1) * clamp((life - t) / .18, 0, 1), v = [-Math.cos(a) * lean, 1, -Math.sin(a) * lean]; for (const s of [-1, 1]) R.limb([s * 3, 0, 1], add([s * 5, 0, 1], mul(v, H * .5 * up)), 2.6, .5, mat, 2); R.limb([0, -1, 0], mul(v, H * up), 4, .5, mat, 1); } }); }
}
const metal = ramp('#d5cbb8'), amber = ramp('#e9a53f');

// ---------- damage ----------
function strike(o) {
  let n = 0; const d = fwd(o.yaw || 0);
  for (const f of alive()) {
    if (o.seen?.has(f)) continue;
    const dx = f.x - o.x, dz = f.z - o.z, l = Math.hypot(dx, dz), reach = o.r + f.r;
    if (l > reach || f.y > 60) continue;
    if (o.arc < 180 && l > f.r + 4) { const a = Math.acos(clamp((dx * d[0] + dz * d[1]) / l, -1, 1)) / D2R; if (a > o.arc + Math.asin(clamp(f.r / l, 0, 1)) / D2R) continue; }
    o.seen?.add(f); n++; hurtFoe(f, o, l > 1 ? [dx / l, dz / l] : d);
  }
  return n;
}
function hurtFoe(f, o, dir) {
  const crit = Math.random() < .16, dmg = Math.round(o.dmg * rnd(.9, 1.12) * (crit ? 1.6 : 1)), boss = f.kit.boss, h = hero();
  f.hp -= dmg; f.flash = .05; f.time += .1;
  const heavy = boss ? .12 : 1; if (o.kb < 0 && !boss) { f.vx = -dir[0] * -o.kb * 2; f.vz = -dir[1] * -o.kb * 2; } else { f.vx += dir[0] * o.kb * 2.6 * FEEL.push * heavy; f.vz += dir[1] * o.kb * 2.6 * FEEL.push * heavy; }
  if (o.launch && !boss) { f.vy = o.launch; f.y = Math.max(f.y, 1); }
  f.poise += dmg; if (!boss && f.state !== 'spawn') { f.state = 'hurt'; f.t = 0; f.hurtFor = o.big ? .55 : .32; } else if (boss && f.poise > FEEL.bossPoise && f.state !== 'act') { f.poise = 0; f.state = 'hurt'; f.t = 0; f.hurtFor = .8; f.anim = null; }
  const y = (boss ? 34 : 12) + f.y, r = o.fx || h.kit.fx, px_ = f.x - dir[0] * f.r * .6, pz = f.z - dir[1] * f.r * .6;
  G.nums.push({ x: f.x + rnd(-6, 6), y: y + (boss ? 40 : 18), z: f.z, v: String(dmg), crit: crit || o.big, t: 0 });
  zone({ kind: 'spark', x: px_, y, z: pz, a: rnd(180), big: o.big || crit, r, life: .16, up: 1 });
  burst(px_, y, pz, o.big ? 16 : 7, o.big ? 190 : 120, r); burst(f.x, y, f.z, 3, 90, f.kit.gib);
  const st = o.stop ?? .045; G.stop = Math.max(G.stop, st >= .035 ? st * FEEL.stop : st); f.jolt = [dir[0], dir[1]]; quake((o.big ? 5 : 1.6) * FEEL.shake); SFX.hit(o.big);
  G.combo++; G.comboT = 2.4; h.ult = Math.min(100, h.ult + (o.ult ? 0 : dmg * .075 + .6));
  if (f.hp <= 0) { SFX.die(); burst(f.x, y, f.z, boss ? 90 : 26, boss ? 260 : 150, f.kit.gib, { life: rnd(.5, 1), s: 3 }); zone({ kind: 'ring', x: f.x, z: f.z, r0: 4, r1: boss ? 130 : 38, th: 7, c: f.kit.gib[1], life: .4 }); if (boss) { G.slow = 1.3; quake(9); G.stop = .22; G.foes.forEach(q => { if (q !== f) q.hp = 0; }); } }
}
function hurtHero(dmg, from) {
  const h = hero(); if (G.over || h.hp <= 0) return false;
  if (h.anim === h.kit.dodge && h.animT < .22) { if (!G.slow) { G.slow = .7; h.ult = Math.min(100, h.ult + 12); SFX.slow(); if (!G.demo) say('Né chuẩn', .6); zone({ kind: 'ring', x: h.x, z: h.z, r0: 8, r1: 70, th: 4, c: h.kit.fx[1], life: .35 }); } h.inv = .5; return false; }
  if (h.inv > 0 || h.anim?.inv) return false;
  if (!G.demo) h.hp = Math.max(0, h.hp - dmg);
  h.flash = .1; h.inv = .55; h.stun = .24; h.anim = null; h.buf = null; const a = yawTo(from, h), d = fwd(a); h.vx = d[0] * 230; h.vz = d[1] * 230;
  burst(h.x, 18, h.z, 8, 120, h.kit.fx); quake(4); G.stop = .06; SFX.hurt(); G.combo = 0;
  if (h.hp <= 0) { burst(h.x, 18, h.z, 40, 180, h.kit.fx, { life: 1 }); const n = G.heroes.findIndex(q => q.hp > 0); if (n < 0) { G.over = true; G.slow = 1; later(1, () => menu('Cả đội gục ngã', 'Đánh lại')); } else { say(`${h.kit.name} gục ngã`, 1); swap(n, true); } }
  return true;
}

// ---------- hero skills ----------
const shot = o => G.shots.push({ y: 16, t: 0, life: 1.1, r: 10, seen: new Set, fx: hero().kit.fx, ...o });
const ahead = (h, d) => { const v = fwd(h.yaw); return [h.x + v[0] * d, h.z + v[1] * d]; };
function aim(h, range = 170) { let best, b = 1e9; for (const f of alive()) { const d = dist(h, f), a = Math.abs(wrap(yawTo(h, f) - h.yaw)), s = d + a * (h.steer ? .9 : .25); if (d < range + f.r && s < b) { b = s; best = f; } } return best; }
const FX = {
  slam(h) { const [x, z] = ahead(h, 26); zone({ kind: 'ring', x, z, r0: 6, r1: 46, th: 8, c: h.kit.fx[1], life: .3 }); zone({ kind: 'scorch', x, z, r: 26, c: px('#3d2440'), life: 1.6 }); for (let i = 0; i < 26; i++) { const [a, b] = ahead(h, 14 + i * 1.7); bit(a + rnd(-7, 7), 2, b + rnd(-7, 7), { vy: rnd(60, 190), r: h.kit.fx, life: rnd(.25, .6), s: 3 }); } quake(4); SFX.fire(); },
  ember(h) { const v = aim(h, 240); for (const o of [-16, 0, 16]) { const a = (v ? yawTo(h, v) : h.yaw) + o, d = fwd(a); shot({ kind: 'ember', x: h.x + d[0] * 12, z: h.z + d[1] * 12, vx: d[0] * 260, vz: d[1] * 260, dmg: 24, kb: 80, home: v, life: .9 }); } SFX.fire(); },
  comet(h) { SFX.dash(); SFX.fire(); const a = [h.x, h.z]; later(.13, () => zone({ kind: 'streak', x: a[0], z: a[1], x1: h.x, z1: h.z, r: h.kit.fx, life: .4 })); },
  firering(h) { zone({ kind: 'firering', on: h, r: 58, life: 1.02, fx: h.kit.fx }); SFX.fire(); later(.5, SFX.fire); },
  inferno(h) { for (const [a, b] of [[8, 120], [4, 86], [2, 50]]) zone({ kind: 'ring', x: h.x, z: h.z, r0: a, r1: b, th: 12, c: h.kit.fx[b > 100 ? 2 : 1], life: .5 }); zone({ kind: 'scorch', x: h.x, z: h.z, r: 70, c: px('#3d2440'), life: 2.4 }); burst(h.x, 4, h.z, 90, 300, h.kit.fx, { life: rnd(.6, 1), s: 4 }); G.flash = .1; quake(9); SFX.boom(); },
  spark(h) { const [x, z] = ahead(h, 30); bolt(x, 40, z, x, 0, z, h.kit.fx, 1); SFX.zap(); },
  thunderslam(h) { const [x, z] = ahead(h, 24); zone({ kind: 'ring', x, z, r0: 6, r1: 62, th: 6, c: h.kit.fx[2], life: .35 }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(.5); bolt(x, 3, z, x + Math.cos(a) * 56, 2, z + Math.sin(a) * 56, h.kit.fx, 1); } bolt(x, 130, z, x, 0, z, h.kit.fx, 2); quake(6); SFX.zap(); SFX.boom(); },
  staticring(h) { const v = aim(h, 260), a = v ? yawTo(h, v) : h.yaw, d = fwd(a); shot({ kind: 'ring', x: h.x + d[0] * 22, z: h.z + d[1] * 22, vx: d[0] * 190, vz: d[1] * 190, dmg: 17, kb: 24, r: 17, life: 1.25, multi: .16, arc: 1 }); SFX.zap(); },
  goldenwing(h) { const c = ramps(['#ffffff', '#fff3b0', '#ffd45e', '#e09a35', '#8a5a2c']); zone({ kind: 'wings', on: h, life: .75, r: c, up: 1 }); zone({ kind: 'ring', x: h.x, z: h.z, r0: 5, r1: 60, th: 5, c: c[2], life: .5 }); for (const q of G.heroes) if (q.hp > 0) q.hp = Math.min(q.max, q.hp + 110); G.nums.push({ x: h.x, y: 54, z: h.z, v: '+110', heal: 1, t: 0 }); for (let i = 0; i < 34; i++) bit(h.x + rnd(-24, 24), rnd(4), h.z + rnd(-18, 18), { vy: rnd(40, 110), r: c, life: rnd(.5, 1) }); SFX.heal(); },
  heavenbolt(h) {
    const v = aim(h, 260), p = v ? [v.x, v.z] : ahead(h, 60); zone({ kind: 'mark', x: p[0], z: p[1], r: 84, c: h.kit.fx[2], life: 1.1 });
    for (let i = 0; i < 7; i++) later(.08 + i * .1, () => { const t = alive()[Math.random() * alive().length | 0], x = t ? t.x : p[0] + rnd(-60, 60), z = t ? t.z : p[1] + rnd(-60, 60); bolt(x + rnd(-20, 20), 220, z, x, 0, z, h.kit.fx, 2); burst(x, 3, z, 9, 150, h.kit.fx); strike({ x, z, r: 26, arc: 180, dmg: 28, kb: 10, stop: .02, ult: 1 }); SFX.zap(); quake(3); });
    later(1.07, () => { for (const o of [-5, 0, 5]) bolt(p[0] + o * 3, 260, p[1], p[0], 0, p[1], h.kit.fx, 5); for (let i = 0; i < 10; i++) { const a = i * .628; bolt(p[0], 3, p[1], p[0] + Math.cos(a) * 100, 2, p[1] + Math.sin(a) * 100, h.kit.fx, 2); } zone({ kind: 'ring', x: p[0], z: p[1], r0: 10, r1: 130, th: 14, c: h.kit.fx[1], life: .45 }); zone({ kind: 'scorch', x: p[0], z: p[1], r: 60, c: px('#2a2450'), life: 2.4 }); burst(p[0], 5, p[1], 80, 300, h.kit.fx, { s: 3, life: rnd(.5, 1) }); strike({ x: p[0], z: p[1], r: 96, arc: 180, dmg: 260, kb: 280, launch: 200, big: 1, stop: .18, ult: 1 }); G.flash = .14; quake(11); SFX.boom(); SFX.zap(); });
  },
  uppercut(h) { const [x, z] = ahead(h, 18); for (let i = 0; i < 14; i++) bit(x + rnd(-6, 6), rnd(20), z + rnd(-4, 4), { vy: rnd(120, 260), r: h.kit.fx, life: .35, s: 2 }); },
  palm(h) { const [x, z] = ahead(h, 24); zone({ kind: 'shock', x, z, y: 18, r: h.kit.fx, life: .22, up: 1 }); zone({ kind: 'ring', x, z, r0: 6, r1: 52, th: 7, c: h.kit.fx[1], life: .28 }); quake(5); SFX.boom(); },
  raiserock(h) { const [x, z] = ahead(h, 20); h.rock = { x, z, t: 0 }; G.solids.push({ x, z, t: 0, life: .24, y: 0, draw(t) { this.y = clamp(t / .16, 0, 1) * 18; rock(t * 200, 9 * clamp(t / .1, .3, 1)); } }); burst(x, 2, z, 10, 90, ramps(['#cfa074', '#9b6a52', '#7c5148'])); },
  boulder(h) { const v = aim(h, 260), a = v ? yawTo(h, v) : h.yaw, d = fwd(a), p = ahead(h, 22); shot({ kind: 'rock', x: p[0], z: p[1], vx: d[0] * 330, vz: d[1] * 330, dmg: 52, kb: 190, r: 14, life: .9, boom: 1, big: 1, y: 18 }); zone({ kind: 'shock', x: p[0], z: p[1], y: 18, r: h.kit.fx, life: .18, up: 1 }); quake(4); SFX.boom(); },
  spikes(h) { const v = aim(h, 130), p = v ? [v.x, v.z] : ahead(h, 46); spikeRing(p[0], p[1], 34, 12, 25, metal); later(.12, () => { spikeRing(p[0], p[1], 14, 6, 36, metal, .8); strike({ x: p[0], z: p[1], r: 42, arc: 180, dmg: 50, kb: 0, launch: 240, big: 1, stop: .1 }); }); strike({ x: p[0], z: p[1], r: 44, arc: 180, dmg: 26, kb: -40 }); zone({ kind: 'ring', x: p[0], z: p[1], r0: 10, r1: 50, th: 5, c: h.kit.fx[2], life: .3 }); quake(5); SFX.boom(); },
  rush(h) { for (let i = 0; i < 8; i++) later(i * .09, () => { const [x, z] = ahead(h, 24 + rnd(8)); zone({ kind: 'spark', x: x + rnd(-10, 10), y: rnd(12, 30), z, a: rnd(180), r: h.kit.fx, life: .12, up: 1, big: 1 }); SFX.swing(); }); },
  earthsplit(h) { [[26, 9, 22], [56, 15, 34], [88, 22, 44]].forEach(([r, n, hh], i) => later(i * .07, () => { spikeRing(h.x, h.z, r, n, hh, i % 2 ? amber : metal, 1.1); burst(h.x, 4, h.z, 24, 220 + i * 60, ramps(['#fff0b8', '#e9a53f', '#9b6a52', '#5a3b44']), { s: 4, life: .8 }); quake(8); })); for (const [a, b] of [[8, 130], [4, 80]]) zone({ kind: 'ring', x: h.x, z: h.z, r0: a, r1: b, th: 12, c: h.kit.fx[1], life: .45 }); zone({ kind: 'cracks', x: h.x, z: h.z, r: 104, life: 2.6, seed: rnd(99) }); G.flash = .1; quake(11); SFX.boom(); },
  windburst(h) { const [x, z] = ahead(h, 30); zone({ kind: 'ring', x, z, r0: 6, r1: 50, th: 6, c: h.kit.fx[1], life: .3 }); burst(x, 4, z, 22, 180, h.kit.fx); quake(4); SFX.wind(); },
  gale(h, o = 0, big) { const v = aim(h, 260), a = (v ? yawTo(h, v) : h.yaw) + o, d = fwd(a); shot({ kind: 'cres', x: h.x + d[0] * 18, z: h.z + d[1] * 18, vx: d[0] * 300, vz: d[1] * 300, yaw: a, dmg: big ? 36 : 38, kb: 110, r: 22, life: .75, pierce: 1 }); SFX.wind(); },
  crescent(h) { FX.gale(h, -14, 1); FX.gale(h, 14, 1); }, crescent2(h) { FX.gale(h, 0, 1); },
  cyclone(h) { const v = aim(h, 240), p = v ? [v.x, v.z] : ahead(h, 50); G.shots.push({ kind: 'cyclone', x: p[0], z: p[1], vx: 0, vz: 0, y: 0, t: 0, life: 3.2, r: 60, fx: h.kit.fx, tick: 0, seen: new Set }); SFX.wind(); quake(4); },
};
function bolt(x0, y0, z0, x1, y1, z1, r, w) { const n = Math.max(4, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 11 | 0), p = []; for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? 7 : 0; p.push([mix(x0, x1, t) + rnd(-j, j), mix(y0, y1, t), mix(z0, z1, t) + rnd(-j, j)]); } zone({ kind: 'bolt', p, r, w, life: .2, up: 1, x: x1, z: z1 }); }
function rock(a, r) { const I = mm(rotY(a), rotX(a * 1.7)); R.ell([0, 0, 0], I, [r, r * .86, r * .92], q => q[0] + q[1] * .7 > .75 || Math.sin(q[0] * 9 + q[2] * 6) > .82 ? amber : ramp('#a9795a'), 1); }

// ---------- control ----------
const keys = {}, stick = { on: false, x: 0, z: 0 };
const MAP = { KeyJ: 'atk', KeyK: 's1', KeyL: 's2', KeyI: 'ult', KeyU: 'ult', Space: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge' };
const press = k => { if (!G.demo) hero().buf = { k, t: G.time }; };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (G.demo) { if (e.code === 'Enter' && document.activeElement !== $('#go')) begin(); return; }
  if (!e.repeat) { keys[e.code] = 1; if (MAP[e.code]) press(MAP[e.code]); const n = +e.code.replace('Digit', ''); if (n >= 1 && n <= 4) swap(n - 1); }
  if (/Space|Arrow/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { delete keys[e.code]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (G.demo) return;
  if (e.pointerType === 'mouse') { press(e.button === 2 ? 's1' : 'atk'); keys.mouse = e.button === 0; return; }
  document.body.classList.add('touch'); if (stick.on) return;
  Object.assign(stick, { on: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, z: 0 }); const s = $('#stick'); s.hidden = false; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.firstChild.style.transform = '';
});
addEventListener('pointermove', e => { if (!stick.on || e.pointerId !== stick.id) return; const x = e.clientX - stick.ox, y = e.clientY - stick.oy, l = Math.hypot(x, y) || 1, m = Math.min(l, 42); stick.x = l > 9 ? x / l : 0; stick.z = l > 9 ? y / l : 0; $('#stick i').style.transform = `translate(${x / l * m}px,${y / l * m}px)`; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { keys.mouse = 0; keys.hit = 0; if (stick.on && e.pointerId === stick.id) { Object.assign(stick, { on: false, x: 0, z: 0 }); $('#stick').hidden = true; } });
for (const [id, k] of [['hit', 'atk'], ['dash', 'dodge'], ['s1', 's1'], ['s2', 's2'], ['ult', 'ult']]) $('#' + id).addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') document.body.classList.add('touch'); press(k); if (k === 'atk') keys.hit = 1; });

function intent(h) {
  if (!G.demo) { const x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.z, l = Math.hypot(x, z); return l > .1 ? [x / l, z / l] : null; }
  // attract mode plays itself
  const f = aim(h, 600); if (!f) return Math.hypot(h.x, h.z - 20) > 14 ? [-h.x / 200, (20 - h.z) / 200].map((v, _, a) => v / Math.hypot(...a)) : null;
  h.think = (h.think || 0) - DT; const d = dist(h, f);
  if (h.think <= 0) { h.think = .1; const c = Math.random(); if (h.ult >= 100 && d < 110) h.buf = { k: 'ult', t: G.time }; else if (f.state === 'act' && d < 60 && c < .25) h.buf = { k: 'dodge', t: G.time }; else if (d < 150 && c < .1 && h.cd.s1 <= 0) h.buf = { k: 's1', t: G.time }; else if (d < 80 && c < .16 && h.cd.s2 <= 0) h.buf = { k: 's2', t: G.time }; else if (d < 40 + f.r) h.buf = { k: 'atk', t: G.time }; }
  return d > 30 + f.r ? [(f.x - h.x) / d, (f.z - h.z) / d] : null;
}
const paceOf = e => e.hero ? (e.kind === 'ult' ? 1 : e.kind === 'dodge' ? FEEL.dodge : FEEL.attack) : e.hp < e.max * .5 ? FEEL.bossRage : 1;
function play(h, def, kind) { h.pose = { ...h.pose, sp: wrap(h.pose.sp), wa: wrap(h.pose.wa), ra: wrap(h.pose.ra), la: wrap(h.pose.la) }; Object.assign(h, { from: h.pose, anim: def, animT: 0, kind, hitN: 0, fxN: 0, seenOnce: new Set }); }
function face(h, mv, snap) { if (mv) h.yaw = Math.atan2(mv[0], mv[1]) / D2R; h.steer = !!mv; const f = aim(h, snap); if (f) h.yaw = yawTo(h, f); }
function act(h, mv) {
  if ((keys.KeyJ || keys.mouse || keys.hit) && !h.buf && !G.demo) h.buf = { k: 'atk', t: G.time };
  const b = h.buf; if (!b) return; if (G.time - b.t > .28) { h.buf = null; return; }
  if (h.stun > 0) return;
  const free = !h.anim || h.animT >= h.anim.cancel * (h.kind === 'ult' ? 1 : FEEL.cancel), K = h.kit;
  if (b.k === 'dodge') { if (h.kind === 'ult' && !free || h.kind === 'dodge' && h.animT < .3) return; h.buf = null; if (mv) h.yaw = Math.atan2(mv[0], mv[1]) / D2R; play(h, K.dodge, 'dodge'); SFX.dash(); burst(h.x, 2, h.z, 8, 70, ramps(['#e8dfce', '#c6bcb2', '#9d97a3'])); return; }
  if (!free) return;
  if (b.k === 'atk') { h.buf = null; if (!(h.kind === 'atk' && h.anim) && G.time - h.stepT > .5) h.step = 0; face(h, mv, 90); play(h, K.combo[h.step], 'atk'); h.step = (h.step + 1) % K.combo.length; return; }
  if (b.k === 'ult') { h.buf = null; if (h.ult < 100) return; h.ult = 0; face(h, mv, 200); play(h, K.ult, 'ult'); G.cut = calm ? 0 : .62; G.cutHero = h; if (!G.demo) say(K.ult.name, .7, !calm); SFX.ult(); return; }
  h.buf = null; if (h.cd[b.k] > 0) return; h.cd[b.k] = K[b.k].cd; face(h, mv, 200); play(h, K[b.k], b.k);
}
function swap(i, force) {
  const a = hero(), b = G.heroes[i]; if (!b || i === G.cur || b.hp <= 0 || (!force && (G.demo ? 0 : a.kind === 'ult' && a.anim) || G.over)) return;
  Object.assign(b, { x: a.x, z: a.z, y: 0, px: a.x, pz: a.z, py: 0, yaw: a.yaw, anim: null, pose: { ...b.kit.stance }, inv: .5, vx: 0, vz: 0, stun: 0, buf: null, lag: [0, 0, 0] }); for (const c of Object.values(b.ch)) c.p = null;
  a.anim = null; G.cur = i; tickRig(b);
  zone({ kind: 'ring', x: b.x, z: b.z, r0: 4, r1: 44, th: 6, c: b.kit.fx[1], life: .3 }); burst(b.x, 16, b.z, 26, 150, b.kit.fx); SFX.swap(); b.flash = .07; hud(true);
}

// ---------- rig update ----------
function runPose(e, sp) {
  const K = e.kit, s = Math.sin(e.phase), c = Math.cos(e.phase), boss = K.boss, p = { ...K.stance }, a = clamp(sp / 80, 0, 1), two = K.stance.two;
  p.lfz = s * 8.5 * a; p.rfz = -s * 8.5 * a; p.lfy = Math.max(0, c) * 5.5 * a; p.rfy = Math.max(0, -c) * 5.5 * a; p.lfx = boss ? 6 : 3; p.rfx = -p.lfx;
  p.y = -1 + Math.abs(c) * 1.6 * a; p.tp = K.stance.tp + 9 * a; p.hy = s * 12; p.np = -13;
  if (two) { p.ty = -24 - s * 8; p.wa = 10; p.wp = 6 + c * 4; } else if (boss) { p.ty = -s * 14; p.ra += s * 40; p.la += s * 40; } else { p.ty = -s * 16; p.la = 88 + s * 62; p.lh = -8; p.lr = 8.5; if (K.fists) { p.ra = -88 + s * 62; p.rh = -8; p.rr = 8.5; } else { p.ra = -108 + s * 16; p.rr = 10; if (e.id === 'jinpei') { p.wa = 160; p.wp = -14; p.rh = -8; } else { p.wa = -158; p.wp = -8 + c * 5; } } }
  return p;
}
function tickRig(e) {
  const K = e.kit, boss = K.boss; e.time += DT; if (e.blinkT === undefined || e.blinkT < -.12) e.blinkT = rnd(1.5, 4); e.blinkT -= DT; e.blink = e.blinkT < 0; e.fierce = !!e.anim;
  const dx = e.x - e.px, dz = e.z - e.pz, dy = e.y - (e.py || 0), sp = Math.hypot(dx, dz) / DT;
  if (e.anim) {
    const d = e.anim, t0 = e.animT, dt = DT * paceOf(e), t1 = t0 + dt; e.animT = t1; e.pose = sample(d, t1, e.from);
    if (d.trail && t1 > d.trail[0] && t0 < d.trail[1]) for (let i = 1; i <= 4; i++) { const q = i / 4, J = solve(sample(d, t0 + dt * q, e.from), e.yaw, K.dim), w = [e.px + dx * q, e.y, e.pz + dz * q];
      for (const hnd of K.fists ? (d.hand === 'b' || boss ? ['l', 'r'] : [d.hand]) : ['w']) { const [a, b] = hnd === 'w' ? [mad(J.r, J.W, mix(K.reach[0], K.reach[1], .3)), mad(J.r, J.W, K.reach[1] + 5)] : [add(J[hnd], [0, -4, 0]), add(mad(J[hnd], J.B[2], 5), [0, 4, 0])]; ribbon(e, hnd, add(w, mul(a, e.k)), add(w, mul(b, e.k)), DT * (1 - q)); } }
    if (t1 >= d.dur) { e.anim = null; e.kind = null; e.stepT = G.time; }
  } else {
    const moving = sp > 14 && !(e.stun > 0); e.phase += sp * DT / (boss ? 15 : 7.6);
    let to; if (e.stun > 0 || e.state === 'hurt') to = { ...K.stance, tp: boss ? 10 : -20, np: 14, ty: 20, ra: -110, la: 110, rh: -3, lh: -3, y: -3, rfz: -5, lfz: 5, two: 0 };
    else if (moving) to = runPose(e, sp); else { const b = Math.sin(e.time * 2.6); to = { ...K.stance, y: K.stance.y + b * .5, rh: K.stance.rh + b * .5, lh: K.stance.lh + b * .4, ny: K.stance.ny + Math.sin(e.time * .8) * 5 }; }
    e.pose = lerpPose(e.pose, to, moving ? .3 : .2);
  }
  const J = e.J = solve(e.pose, e.yaw, K.dim), sh = [dx / e.k, dy / e.k, dz / e.k], turn = Math.abs(wrap(e.yaw + e.pose.sp - e.lastYaw)); e.lastYaw = e.yaw + e.pose.sp;
  e.whirl = mix(e.whirl, clamp(turn / 14, 0, 1.4), .2);
  for (let i = 0; i < 3; i++) { const t = clamp(-sh[i] * 2.6, -7, 7); e.lagv[i] = (e.lagv[i] + (t - e.lag[i]) * .16) * .8; e.lag[i] += e.lagv[i]; }
  const F = { P: [J.P, J.HM], N: [J.N, J.TM], H: [J.H, J.HD] }; for (const c of Object.values(e.ch)) c.tick(add(F[c.at][0], app(F[c.at][1], c.off)), F[c.at][1], sh, e.time);
  e.px = e.x; e.py = e.y; e.pz = e.z;
}
function ribbon(e, key, a, b, age) { let r = G.ribbons.find(q => q.e === e && q.key === key && q.anim === e.anim); if (!r) { G.ribbons.push(r = { e, key, anim: e.anim, p: [], r: e.kit.fx }); if (e.hero) SFX.swing(); } r.p.push({ a, b, t: age }); }
const within = (t, w) => w && t >= w[0] && t < w[1];
function drive(e) { // root motion of the current clip
  const d = e.anim; if (!d) return; const m = e.kind === 'dodge' ? [[0, .24, 88]] : d.move || [];
  for (const w of m) if (within(e.animT, w)) { let v = w[2] / (w[1] - w[0]) * DT * paceOf(e); if (v > 0 && e.hero && e.kind !== 'dodge') { const f = aim(e, 60); if (f && dist(e, f) < f.r + 20) v *= .1; } const f = fwd(e.yaw); e.x += f[0] * v; e.z += f[1] * v; }
  if (e.kind === 'dodge' ? e.animT < .26 : d.ghost?.some(w => within(e.animT, w))) if ((e.gh = (e.gh || 0) + 1) % 3 === 0 && !calm) ghost(e);
}
function ghost(e) { paint(e); const c = canvas(RW, RH), q = c.getContext('2d'); q.drawImage(R.end(), 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = e.kit.hue || '#66d356'; q.fillRect(0, 0, RW, RH); G.ghosts.push({ c, x: e.x, y: e.y, z: e.z, t: 0 }); }
const inside = e => { const l = Math.hypot(e.x, e.z), m = ROAM - e.r; if (l > m) { e.x *= m / l; e.z *= m / l; }
  if (e.y < 40) for (const p of world.pillars) { const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1, r = 13 + e.r * .8; if (d < r) { e.x = p.x + dx / d * r; e.z = p.z + dz / d * r; } } };

function tickHero(h) {
  for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - DT); if (h.inv > 0) h.inv -= DT; if (h.stun > 0) h.stun -= DT; if (h.flash > 0) h.flash -= DT;
  const mv = G.over ? null : intent(h); if (!G.over) act(h, mv);
  if (!h.anim && h.stun <= 0 && mv) { const to = Math.atan2(mv[0], mv[1]) / D2R; h.yaw += wrap(to - h.yaw) * .28; h.x += mv[0] * h.kit.speed * FEEL.run * DT; h.z += mv[1] * h.kit.speed * FEEL.run * DT; if (Math.sin(h.phase) * Math.sin(h.phase + .3) < 0) bit(h.x, 1, h.z, { vx: -mv[0] * 20, vz: -mv[1] * 20, vy: 14, r: ramps(['#e8dfce', '#b8b0ae']), life: .25 }); }
  if (h.anim && h.anim.turn && Math.abs(h.animT - h.anim.turn) < DT) { const f = aim({ ...h, steer: 0 }, 160); if (f) h.yaw = yawTo(h, f); }
  drive(h); h.x += h.vx * DT; h.z += h.vz * DT; h.vx *= .84; h.vz *= .84; inside(h);
  const d = h.anim; tickRig(h);
  if (d) { const t = h.animT; while (d.hits && d.hits[h.hitN] && t >= d.hits[h.hitN].t) { const a = d.hits[h.hitN++]; strike({ ...a, x: h.x, z: h.z, yaw: h.yaw, ult: h.kind === 'ult' }); } while (d.fx && d.fx[h.fxN] && t >= d.fx[h.fxN][0]) FX[d.fx[h.fxN++][1]](h); }
  if (G.demo && (G.showT = (G.showT || 0) + DT) > 6 && !h.anim) { G.showT = 0; swap((G.cur + 1) % 4); }
}

// ---------- monsters ----------
function tickFoe(f) {
  const h = hero(), K = f.kit, d = dist(f, h); f.t += DT; f.time += DT; f.jolt = null; if (f.flash > 0) f.flash -= DT; f.cool -= DT;
  if (f.state === 'spawn') { if (f.t > 0 && !f.seen) { f.seen = 1; zone({ kind: 'gate', x: f.x, z: f.z, r: f.r * 1.7 + 6, life: .7 }); } if (f.t > .5) { f.state = 'chase'; f.t = 0; f.y = 30; f.yaw = yawTo(f, h); burst(f.x, 6, f.z, 14, 110, ramps(['#e2fff2', '#5fe0d2', '#1f98a4'])); } if (f.rig) { f.yaw = yawTo(f, h); tickRig(f); } return; }
  if (f.y > 0 || f.vy > 0) { f.vy -= 620 * DT; f.y += f.vy * DT; if (f.y <= 0) { f.y = 0; f.vy = 0; f.squash = .55; if (K.boss && f.state === 'chase') { quake(6); SFX.boom(); } } }
  f.x += f.vx * DT; f.z += f.vz * DT; f.vx *= .86; f.vz *= .86;
  const busy = G.foes.filter(q => q !== f && (q.state === 'wind' || q.state === 'act')).length;
  if (K.rig) bossMind(f, h, d); else if (f.state === 'hurt') { if (f.t > f.hurtFor && f.y <= 0) { f.state = 'chase'; f.t = 0; f.cool = Math.max(f.cool, .35); } f.squash = mix(f.squash, 1 + Math.sin(f.t * 30) * .12, .3); f.kick = mix(f.kick, .3, .2); }
  else if (f.state === 'chase') {
    f.yaw += wrap(yawTo(f, h) - f.yaw) * .1; const want = K.range * .75, go = d > want ? 1 : d < want * .55 ? -.5 : 0, v = fwd(f.yaw), side = Math.sin(f.time * .6 + f.max + f.x * .01) * .5, cyc = (f.time * (f.type === 'slime' ? 1.7 : 2.6) * FEEL.foeSpeed) % 1, air_ = cyc < .6;
    f.hop = air_ ? Math.sin(cyc / .6 * Math.PI) * (go || f.type === 'slime' ? 8 : 2) : 0; f.squash = mix(f.squash, air_ ? 1.16 : .78, .25); f.stretch = mix(f.stretch, air_ && go ? 1.16 : .94, .3); f.kick = mix(f.kick, air_ && go ? .7 : 0, .3); if (f.type === 'slime') { f.y = Math.max(f.y, 0); }
    if (air_) { const sp = K.speed * 1.5 * FEEL.foeSpeed * DT; f.x += (v[0] * go + v[1] * side) * sp; f.z += (v[1] * go - v[0] * side) * sp; }
    if (d < K.range && f.cool <= 0 && busy < FEEL.atOnce && !G.over) { f.state = 'wind'; f.t = 0; }
  } else if (f.state === 'wind') { const wind = K.wind * FEEL.foeWind; if (f.t < wind * .7) f.yaw += wrap(yawTo(f, h) - f.yaw) * .2; f.hop = 0; f.squash = mix(f.squash, .55 + Math.sin(f.t * 60) * .04, .2); f.stretch = mix(f.stretch, .78, .2); f.kick = mix(f.kick, 0, .3); if (f.t > wind) { f.state = 'act'; f.t = 0; f.did = 0; f.reach = clamp(d + 14, 40, K.range + 30); } }
  else if (f.state === 'act') { const D = f.type === 'slime' ? .42 : .3, v = fwd(f.yaw), q = f.t / D; f.x += v[0] * f.reach / D * DT; f.z += v[1] * f.reach / D * DT; f.hop = Math.sin(Math.min(1, q) * Math.PI) * (f.type === 'slime' ? 26 : 7); f.squash = 1.25; f.stretch = 1.35; f.kick = 1;
    if (!f.did && (f.type === 'slime' ? q > .6 : q > .1) && d < f.r + 16) { f.did = 1; hurtHero(Math.round(K.dmg * FEEL.foeDmg), f); } if (q >= 1) { f.state = 'rest'; f.t = 0; f.hop = 0; f.squash = .55; } }
  else if (f.state === 'rest') { f.squash = mix(f.squash, 1, .12); f.stretch = mix(f.stretch, 1, .15); f.kick = mix(f.kick, 0, .15); if (f.t > .6) { f.state = 'chase'; f.t = 0; f.cool = rnd(1.2, 2.6) * FEEL.foeRest; } }
  if (!f.rig) { f.py0 = f.y; }
  for (const q of G.foes) if (q !== f && q.hp > 0 && q.state !== 'spawn') { const e = dist(f, q), m = f.r + q.r; if (e < m && e > .1) { const p = (m - e) * .25 * (q.kit.boss ? 1 : f.kit.boss ? 0 : .6); f.x += (f.x - q.x) / e * p; f.z += (f.z - q.z) / e * p; } }
  if (d < f.r + 7 && d > .1 && f.state !== 'act' && h.kind !== 'dodge') { const p = (f.r + 7 - d) * .4; h.x += (h.x - f.x) / d * p; h.z += (h.z - f.z) / d * p; }
  inside(f); if (f.rig) tickRig(f);
}
function bossMind(f, h, d) {
  const K = f.kit;
  if (f.state === 'hurt') { if (f.t > f.hurtFor) { f.state = 'chase'; f.t = 0; f.cool = .3; } return; }
  if (f.state === 'chase') {
    f.yaw += wrap(yawTo(f, h) - f.yaw) * .07; if (d > 52) { const v = fwd(f.yaw), s = K.speed * FEEL.bossSpeed * (f.hp < f.max * .5 ? 1.4 : 1); f.x += v[0] * s * DT; f.z += v[1] * s * DT; }
    if (f.cool <= 0 && !G.over) { const n = d < 85 ? (Math.random() < .65 ? 'swipe' : 'leap') : Math.random() < .5 ? 'charge' : 'leap'; f.mv = K.moves[n]; f.mvName = n; play(f, f.mv, 'boss'); f.state = 'wind'; f.t = 0; f.did = 0; f.n = 0; f.goal = null; }
    return;
  }
  if (f.anim) f.t += DT * (paceOf(f) - 1);
  const m = f.mv, t = f.t; if (t < m.wind) { f.yaw += wrap(yawTo(f, h) - f.yaw) * .1; if (m.leap && t > m.wind - .05 && !f.goal) { const l = Math.min(d, 190); const v = fwd(yawTo(f, h)); f.goal = [f.x, f.z, f.x + v[0] * l, f.z + v[1] * l]; zone({ kind: 'warn', x: f.goal[2], z: f.goal[3], r: m.r, life: (m.leap[1] - m.wind + .05) / paceOf(f) }); } }
  else if (f.state === 'wind') { f.state = 'act'; if (f.mvName !== 'leap') SFX.dash(); }
  if (m.leap && f.goal && t >= m.leap[0] && t <= m.leap[1]) { const q = (t - m.leap[0]) / (m.leap[1] - m.leap[0]); f.x = mix(f.goal[0], f.goal[2], q); f.z = mix(f.goal[1], f.goal[3], q); f.y = Math.sin(q * Math.PI) * 82; f.vy = 0; } else if (m.leap && t > m.leap[1]) f.y = 0;
  drive(f);
  while (f.n < m.hits.length && t >= m.hits[f.n]) { f.n++; if (m.fx) { spikeRing(f.x, f.z, 62, 14, 20, FOES.alpha.gibR ||= ramp('#4aa35a'), .6); for (const [a, b] of [[10, 92], [6, 60]]) zone({ kind: 'ring', x: f.x, z: f.z, r0: a, r1: b, th: 10, c: K.fx[1], life: .4 }); burst(f.x, 3, f.z, 40, 220, ramps(['#e8dfce', '#b8b0ae', '#7c5148']), { s: 3 }); quake(8); SFX.boom(); }
    if (f.did && m.once) continue; const a = Math.abs(wrap(yawTo(f, h) - f.yaw)), l = dist(f, h); if (l < m.r + 6 && (a < m.arc || l < f.r + 8)) if (hurtHero(Math.round(m.dmg * FEEL.foeDmg), f)) f.did = 1; }
  if (!f.anim) { f.state = 'chase'; f.t = 0; f.cool = (f.hp < f.max * .5 ? rnd(.5, 1.1) : rnd(1, 1.9)) * FEEL.bossRest; }
}

// ---------- projectiles ----------
function tickShot(s) {
  s.t += DT; if (s.home && s.home.hp > 0) { const a = Math.atan2(s.home.x - s.x, s.home.z - s.z), v = Math.hypot(s.vx, s.vz), c = Math.atan2(s.vx, s.vz), n = c + clamp(wrap((a - c) / D2R) * D2R, -.07, .07); s.vx = Math.sin(n) * v; s.vz = Math.cos(n) * v; }
  s.x += s.vx * DT; s.z += s.vz * DT;
  if (s.kind === 'cyclone') {
    const t = alive().sort((a, b) => dist(a, s) - dist(b, s))[0]; if (t) { const d = dist(t, s) || 1; s.x += (t.x - s.x) / d * 34 * DT; s.z += (t.z - s.z) / d * 34 * DT; }
    for (const f of alive()) { const d = dist(f, s); if (d < 120 && !f.kit.boss) { const p = (d < 14 ? -60 : 130) * DT / (d || 1); f.x += (s.x - f.x) * p + (s.z - f.z) * p * .9; f.z += (s.z - f.z) * p - (s.x - f.x) * p * .9; if (d < 60) { f.vy = Math.max(f.vy, 0); f.y = mix(f.y, 30 + Math.sin(s.t * 6 + f.max) * 12, .1); } } }
    if ((s.tick -= DT) <= 0) { s.tick = .2; strike({ x: s.x, z: s.z, r: s.r, arc: 180, dmg: 19, kb: 0, stop: .012, ult: 1, fx: s.fx }); quake(2); if (Math.random() < .5) SFX.wind(); }
    for (let i = 0; i < 2; i++) { const a = rnd(6.283), r = rnd(20, 70); bit(s.x + Math.cos(a) * r, rnd(4), s.z + Math.sin(a) * r, { vx: -Math.sin(a) * 160, vz: Math.cos(a) * 160, vy: rnd(40, 150), r: s.fx, life: .6 }); }
    if (s.t >= s.life) { strike({ x: s.x, z: s.z, r: 80, arc: 180, dmg: 120, kb: 260, launch: 200, big: 1, stop: .15, ult: 1 }); burst(s.x, 20, s.z, 70, 280, s.fx, { s: 3, life: .8 }); zone({ kind: 'ring', x: s.x, z: s.z, r0: 10, r1: 120, th: 12, c: s.fx[1], life: .45 }); quake(8); SFX.boom(); return false; }
    return true;
  }
  if (s.kind === 'ember') bit(s.x, s.y + rnd(-2, 2), s.z, { vy: rnd(30), r: s.fx, life: .35, s: rnd() < .5 ? 3 : 2 }); if (s.kind === 'rock') bit(s.x, s.y, s.z, { vy: rnd(20), r: ramps(['#ffe0a0', '#cfa074', '#7c5148']), life: .3 });
  if (s.kind === 'ring' && Math.random() < .3) { const a = rnd(6.283); bolt(s.x, s.y, s.z, s.x + Math.cos(a) * 34, rnd(24), s.z + Math.sin(a) * 34, s.fx, 1); }
  if (s.multi && (s.tk = (s.tk || 0) - DT) <= 0) { s.tk = s.multi; s.seen.clear(); }
  const n = strike({ x: s.x, z: s.z, r: s.r, arc: 180, dmg: s.dmg, kb: s.kb, seen: s.seen, yaw: Math.atan2(s.vx, s.vz) / D2R, fx: s.fx, big: s.big, stop: s.multi ? .02 : undefined });
  if (n && s.multi) { s.vx *= .55; s.vz *= .55; }
  if ((n && !s.pierce && !s.multi) || s.t > s.life || Math.hypot(s.x, s.z) > ROAM + 30) { if (s.kind !== 'cres') { burst(s.x, s.y, s.z, s.boom ? 34 : 12, s.boom ? 220 : 130, s.fx, { s: 3 }); zone({ kind: 'ring', x: s.x, z: s.z, r0: 4, r1: s.boom ? 54 : 26, th: 6, c: s.fx[1], life: .28 }); if (s.boom) { strike({ x: s.x, z: s.z, r: 46, arc: 180, dmg: 24, kb: 120, seen: s.seen }); quake(6); SFX.boom(); } } return false; }
  return true;
}

function tick() {
  G.time += DT; G.comboT -= DT; if (G.comboT <= 0) G.combo = 0;
  for (const h of G.heroes) if (h !== hero()) { for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - DT); }
  tickHero(hero()); for (const f of [...G.foes]) if (f.hp > 0) tickFoe(f); G.foes = G.foes.filter(f => f.hp > 0);
  G.shots = G.shots.filter(tickShot); const due = G.later; G.later = []; for (const l of due) if ((l.t -= DT) <= 0) l.f(); else G.later.push(l);
  for (const b of G.bits) { b.t += DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; b.vy -= b.g * DT; b.vx *= b.drag; b.vz *= b.drag; if (b.y < 0) { b.y = 0; b.vy *= -.35; } } G.bits = G.bits.filter(b => b.t < b.life);
  for (const k of ['zones', 'solids']) { for (const z of G[k]) z.t += DT; G[k] = G[k].filter(z => z.t < z.life); }
  for (const r of G.ribbons) { for (const p of r.p) p.t += DT; r.p = r.p.filter(p => p.t < .17); } G.ribbons = G.ribbons.filter(r => r.p.length);
  for (const n of G.nums) n.t += DT; G.nums = G.nums.filter(n => n.t < .8); for (const q of G.ghosts) q.t += DT; G.ghosts = G.ghosts.filter(q => q.t < .28);
  if (Math.random() < .12) bit(hero().x + rnd(-220, 220), rnd(10, 50), hero().z + rnd(-200, 200), { vx: rnd(4, 14), vy: rnd(-3, 5), r: ramps(['#fff6c9', '#9df0e2', '#5fc9c0']), life: rnd(1.5, 3), s: 1, drag: 1 });
  if (!G.foes.length && !G.over && !G.won) { G.next -= DT; if (G.next <= 0) { G.next = 1.4; if (!G.demo && G.wave && G.wave % WAVES.length === 0) { G.won = 1; later(1, () => { G.won = 0; menu('Cổng đã yên', 'Đánh ván nữa'); }); } else nextWave(); } }
}

// ---------- drawing ----------
const sx = x => Math.round(x - G.cx), sy = (y, z) => Math.round(z * S - y * C - G.cy);
function paint(e, k = e.k) { R.begin(k); if (e.kit.rig) e.kit.draw(e, e.J); else if (e.rig) e.kit.draw(e.J, e); else e.kit.draw(e); }
const shadow = (x, z, r, a = .34) => { g.fillStyle = `rgba(18,14,52,${a})`; const X = sx(x), Y = sy(0, z), ry = r * .5; for (let j = -Math.round(ry); j <= ry; j++) { const w = Math.round(r * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2))); g.fillRect(X - w, Y + j, w * 2, 1); } };
const DIG = { 0: '757557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', '+': '02720' }; DIG[0] = '75557';
function number(n) {
  const s = n.crit ? 2 : 1, k = n.t < .08 ? 1 : 0, X = sx(n.x) - n.v.length * 2 * s, Y = sy(n.y + 20 * (1 - (1 - Math.min(1, n.t / .3)) ** 2), n.z) - k * 2, c = px(n.heal ? '#8ff0a0' : n.crit ? '#ffd24f' : '#ffffff'), d = px('#1a1530'); if (n.t > .65 && (n.t * 40 | 0) % 2) return;
  for (const [ox, oy, q] of [[-1, 0, d], [1, 0, d], [0, -1, d], [0, 1, d], [0, 2, d], [0, 0, c]]) [...n.v].forEach((ch, i) => [...DIG[ch]].forEach((row, j) => { for (let b = 0; b < 3; b++) if (+row >> (2 - b) & 1) top.rect(X + (i * 4 + b) * s + ox, Y + j * s + oy, s, s, q); }));
}
function drawZone(z) {
  const L = z.up ? top : low, q = z.t / z.life, X = sx(z.x), Y = sy(z.y || 0, z.z);
  switch (z.kind) {
    case 'ring': { const e = 1 - (1 - q) ** 3; L.ring(X, Y, mix(z.r0, z.r1, e), Math.max(1, z.th * (1 - q)), z.c, q * .8); break; }
    case 'scorch': L.ring(X, Y, z.r, z.r, z.c, .55 + q * .45); break;
    case 'warn': L.ring(X, Y, z.r, 2, px('#ff5a4d')); L.ring(X, Y, z.r * q, z.r * q, px('#ff5a4d'), .62); break;
    case 'mark': L.ring(X, Y, z.r * Math.min(1, q * 5), 2, z.c); L.ring(X, Y, z.r * (1 - q), 2, z.c); break;
    case 'gate': { const o = Math.sin(q * Math.PI) ** .5 * z.r; low.ring(X, Y, o, o, px('#125a78')); low.ring(X, Y, o * .8, o * .3, px('#1f98a4'), .3); low.ring(X, Y, o, 2, px('#e2fff2')); break; }
    case 'spark': { const r = (z.big ? 26 : 15) * (1 - q * .3), w = (1 - q) * (z.big ? 5 : 3); for (const [a, l] of [[z.a, 1], [z.a + 90, .55], [z.a + 45, .4]]) { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); for (const k of [-1, 1]) for (let i = 0; i <= r * l; i++) { const t = Math.max(1, w * (1 - i / (r * l)) | 0); L.rect(X + c * i * k - t / 2, Y + s * i * k - t / 2, t, t, z.r[i < r * l * .5 ? 0 : 1]); } } break; }
    case 'bolt': { const p = z.p.map(v => [sx(v[0]), sy(v[1], v[2])]), w = Math.max(1, Math.round(z.w * (1 - q))); if (q > .5 && (z.t * 60 | 0) % 2) break; for (const [k, c] of [[w + 3, z.r[3]], [w + 1, z.r[2]], [w, z.r[0]]]) for (let i = 1; i < p.length; i++) L.line(...p[i - 1], ...p[i], k, c); break; }
    case 'streak': { const a = [sx(z.x), sy(10, z.z)], b = [sx(z.x1), sy(10, z.z1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = 11 * (1 - q), nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w; for (const s of [-1, 1]) { top.tri([a[0], a[1], .9 + q * .4], [b[0], b[1], q * .5], [b[0] + nx * s, b[1] + ny * s, .7 + q * .5], z.r); } break; }
    case 'firering': { const h = z.on, n = 46, r = z.r * Math.min(1, q * 5); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + z.t * 9, d = r + Math.sin(i * 5 + z.t * 30) * 4, x = h.x + Math.cos(a) * d, zz = h.z + Math.sin(a) * d, hh = 8 + 14 * Math.abs(Math.sin(i * 2.4 + z.t * 17)); const X1 = sx(x), Y1 = sy(0, zz), T = zz > h.z ? top : low; for (let j = 0; j < hh; j++) { const w = Math.max(1, (1 - j / hh) * 6 | 0); T.rect(X1 - w / 2 + Math.sin(j * .5 + z.t * 20 + i) * 1.5, Y1 - j, w, 1, z.fx[Math.min(4, j / hh * 5 | 0)]); } } break; }
    case 'wings': { const h = z.on, o = Math.sin(Math.min(1, q * 1.4) * Math.PI / 2), X1 = sx(h.x), Y1 = sy(30 + h.pose.up, h.z); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = (-68 + i * 20 + (1 - o) * 50) * D2R, l = (46 - i * 4.5) * o, bx = X1 + s * 5, by = Y1 + i * 1.5, ex = bx + Math.cos(a) * l * s, ey = by + Math.sin(a) * l, w = 5; top.tri([bx, by, .1 + q * .6], [ex, ey, .5 + q * .7], [bx + s * Math.cos(a + .5) * l * .55, by + Math.sin(a + .5) * l * .55 + w, .75 + q * .6], z.r); } break; }
    case 'shock': { const r = 10 + 26 * q; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; L.line(X + Math.cos(a) * r * .6, Y + Math.sin(a) * r * .6, X + Math.cos(a) * r, Y + Math.sin(a) * r, q < .5 ? 3 : 1, z.r[i % 2]); } L.disc(X, Y, 12 * (1 - q) | 0, z.r); break; }
    case 'cracks': for (let i = 0; i < 9; i++) { let a = i * .698 + z.seed, x = 0, y = 0; for (let j = 0; j < 9; j++) { a += Math.sin(i * 7 + j * 3 + z.seed) * .5; const x1 = x + Math.cos(a) * z.r / 9, y1 = y + Math.sin(a) * z.r / 9 * S; if (h2(i, j) > q * 1.6 - .6) { low.line(X + x, Y + y, X + x1, Y + y1, Math.max(1, 4 - j * .4 | 0), px('#3d2440')); if (q < .4) low.line(X + x, Y + y, X + x1, Y + y1, 1, px('#ffc65b')); } x = x1; y = y1; } } break;
  }
}
function drawShot(s) {
  const X = sx(s.x), Y = sy(s.y, s.z), f = s.fx;
  if (s.kind === 'ember') top.disc(X, Y, 5, f);
  else if (s.kind === 'ring') { for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + s.t * 9, r = 15 + Math.sin(i * 3 + s.t * 40) * 2; top.rect(X + Math.cos(a) * r, Y + Math.sin(a) * r * .8, 3, 3, f[i % 4 ? 2 : 3]); top.rect(X + Math.cos(a) * r * .9, Y + Math.sin(a) * r * .72, 2, 2, f[i % 3 ? 1 : 0]); } top.disc(X, Y, 4, f); }
  else if (s.kind === 'cres') { const a = s.yaw * D2R, q = s.t / s.life; let l; for (let i = -10; i <= 10; i++) { const u = i / 10 * 1.35, ox = Math.sin(a + u) * 26, oz = Math.cos(a + u) * 26, th = 13 * Math.cos(i / 10 * 1.57), ix = Math.sin(a) * -th + ox, iz = Math.cos(a) * -th + oz, b = [Math.sin(a) * 12, Math.cos(a) * 12], p = [sx(s.x + ox - b[0]), sy(16, s.z + oz - b[1]), q * .5], n = [sx(s.x + ix - b[0]), sy(16, s.z + iz - b[1]), .75 + q * .4]; if (l) { top.tri(l[0], p, n, f); top.tri(l[0], n, l[1], f); } l = [p, n]; } }
  else if (s.kind === 'cyclone') { const o = Math.min(1, s.t * 4) * Math.min(1, (s.life - s.t) * 6); for (let y = 0; y < 92; y += 1) { const r = (9 + y * .42 + Math.sin(y * .13 + s.t * 8) * 4) * o, cx = sx(s.x + Math.sin(y * .06 + s.t * 5) * 7), cy = sy(y, s.z), n = r * 2.2 | 0; for (let i = 0; i < n; i++) { const a = i / n * 6.283, band = Math.sin(a * 2 + y * .22 - s.t * 22); if (band < .15) continue; const back = Math.sin(a) < 0; if (back && band < .7) continue; top.pt(cx + Math.cos(a) * r, cy + Math.sin(a) * r * S, f[clamp((1 - band) * 4 + (Math.cos(a) > .3 ? 1 : 0) + (back ? 1 : 0) | 0, 0, 4)]); } } }
}
function draw() {
  const h = hero(), sh = G.shake; G.cx = Math.round(G.cam[0] - vw / 2 + (sh ? rnd(-sh, sh) : 0)); G.cy = Math.round(G.cam[1] - vh / 2 + (sh ? rnd(-sh, sh) : 0));
  g.fillStyle = '#14474a'; g.fillRect(0, 0, vw, vh); g.drawImage(world.ground, -GX - G.cx, -GY - G.cy);
  for (const z of G.zones) if (!z.up) drawZone(z); low.flush();
  for (const p of world.props) if (Math.abs(p.x - G.cam[0]) < vw) shadow(p.x + 3, p.z + 2, p.sh, .3);
  const list = [];
  for (const p of world.props) { const X = sx(p.x) - OX, Y = sy(0, p.z) - OY; if (X < vw && X > -RW && Y < vh && Y > -RH) list.push([p.z, () => { const c = p.frames ? p.frames[(performance.now() / 90 | 0) % 8] : p.cv, hide = p.z > h.z && p.z < h.z + 130 && Math.abs(p.x - h.x) < 34 && !p.frames; g.globalAlpha = hide ? .45 : 1; g.drawImage(c, X, Y); g.globalAlpha = 1; }]); }
  const sprite = (e, k) => { const j = G.stop > 0 && e.jolt && !calm ? ((performance.now() / 28 | 0) % 2 ? 3 : -1) : 0; paint(e, k); g.drawImage(R.end(e.flash > 0 ? 0xffffffff : 0), sx(e.x + (j ? e.jolt[0] * j : 0)) - OX, sy(e.y + (e.hop && e.type === 'slime' ? e.hop : 0), e.z) - OY); };
  if (h.hp > 0 && h.J) { shadow(h.x, h.z, 10); list.push([h.z, () => { if (h.inv > 0 && !h.anim && (h.inv * 24 | 0) % 2 && h.flash <= 0) return; sprite(h); }]); }
  for (const f of G.foes) if (f.state !== 'spawn') { shadow(f.x, f.z, f.r * (1 - clamp(f.y / 160, 0, .5)) + 1); list.push([f.z, () => { sprite(f); if (f.hp < f.max && !f.kit.boss) { const X = sx(f.x) - 9, Y = sy(f.y + f.hop + 30, f.z); top.rect(X - 1, Y - 1, 20, 4, px('#1a1530')); top.rect(X, Y, Math.ceil(18 * f.hp / f.max), 2, px('#ff6a5a')); } if (f.state === 'wind' && !f.rig) { const Y = sy(f.y + 40, f.z); top.rect(sx(f.x) - 1, Y, 3, 6, px('#ff5a4d')); top.rect(sx(f.x) - 1, Y + 8, 3, 2, px('#ff5a4d')); } }]); }
  for (const q of G.ghosts) list.push([q.z - 2, () => { g.globalAlpha = .5 * (1 - q.t / .28); g.drawImage(q.c, sx(q.x) - OX, sy(q.y, q.z) - OY); g.globalAlpha = 1; }]);
  for (const s of G.solids) if (s.t > 0) list.push([s.z, () => { R.begin(1); s.draw(s.t); g.drawImage(R.end(), sx(s.x) - OX, sy(s.y || 0, s.z) - OY); }]);
  for (const s of G.shots) if (s.kind === 'rock') { shadow(s.x, s.z, 9); list.push([s.z, () => { R.begin(1); rock(s.t * 900, 11); g.drawImage(R.end(), sx(s.x) - OX, sy(s.y, s.z) - OY); }]); }
  list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const r of G.ribbons) for (let i = 1; i < r.p.length; i++) { const p = r.p[i - 1], q = r.p[i], P = (v, t) => [v[0] - G.cx, v[2] * S - v[1] * C - G.cy, t], a = p.t / .17, b = q.t / .17; const A = P(p.b, a * .95), B = P(q.b, b * .95), D = P(q.a, .62 + b * .7), E_ = P(p.a, .62 + a * .7); top.tri(A, B, D, r.r); top.tri(A, D, E_, r.r); }
  for (const s of G.shots) drawShot(s);
  for (const b of G.bits) { const q = b.t / b.life, s = q > .7 ? 1 : b.s; top.rect(sx(b.x), sy(b.y, b.z), s, s, b.r[Math.min(b.r.length - 1, q * b.r.length | 0)]); }
  for (const z of G.zones) if (z.up) drawZone(z);
  for (const n of G.nums) number(n); top.flush();
  if (G.slow > 0 && !G.over) { g.fillStyle = 'rgba(30,60,120,.22)'; g.fillRect(0, 0, vw, vh); }
  if (G.flash > 0) { g.fillStyle = `rgba(255,250,235,${Math.min(.75, G.flash * 7)})`; g.fillRect(0, 0, vw, vh); }
  if (G.cut > 0 && !G.demo) cutIn();
}
// The ultimate's cut-in: the same rig, simply drawn three times larger
function cutIn() {
  const h = G.cutHero, q = 1 - G.cut / .62, o = Math.min(1, q * 6) * Math.min(1, (1 - q) * 7), y = vh * .5, H = 46 * o, f = h.kit.fx, hx = c => '#' + [0, 8, 16].map(s => (c >> s & 255).toString(16).padStart(2, '0')).join('');
  g.fillStyle = 'rgba(14,10,36,.55)'; g.fillRect(0, 0, vw, vh);
  for (let x = 0; x < vw; x += 2) { const m = y + (x - vw / 2) * -.12; g.fillStyle = '#1a1530'; g.fillRect(x, m - H - 4, 2, H * 2 + 8); g.fillStyle = hx(f[3]); g.fillRect(x, m - H, 2, H * 2); g.fillStyle = hx(f[2]); g.fillRect(x, m - H * .55, 2, H * 1.1); }
  g.fillStyle = hx(f[1]); for (let i = 0; i < 26; i++) { const l = 30 + h2(i, 4) * 70, x = (h2(i, 1) * (vw + 200) + q * 900 * (1 + h2(i, 2))) % (vw + 200) - 100; g.fillRect(x, y - (x - vw / 2) * .12 + (h2(i, 3) - .5) * H * 1.8, l, 1); }
  bust(h, 2.9, -28); const w = 170, X = Math.round(vw * .36 - w / 2 + (1 - Math.min(1, q * 5)) * -120 + q * 14), top_ = Math.max(0, y - H - 26 | 0); g.save(); g.beginPath(); g.rect(0, top_, vw, H * 2 + 30); g.clip(); g.drawImage(R.cv, X - (OX - w / 2), Math.round(y + 32 - OY + 24)); g.restore();
}
function bust(h, k, yaw) { // a still portrait: head and shoulders of the live rig
  const keep = [h.lag, h.whirl, h.blink, h.fierce, h.ch], J = solve({ ...h.kit.stance, np: -20, ny: 6 }, yaw, h.kit.dim), F = { P: [J.P, J.HM], N: [J.N, J.TM], H: [J.H, J.HD] };
  h.ch = Object.fromEntries(Object.entries(h.kit.chains).map(([n, c]) => { const q = new Chain(c[2], c[3], c[4], c[5]); for (let i = 0; i < 12; i++) q.tick(add(F[c[0]][0], app(F[c[0]][1], c[1])), F[c[0]][1], [0, 0, 0], 0); return [n, q]; }));
  Object.assign(h, { lag: [0, 0, 0], whirl: 0, blink: false, fierce: k > 2 }); const low_ = J.P[1] * k * C; R.begin(k); h.kit.draw(J, h); [h.lag, h.whirl, h.blink, h.fierce, h.ch] = keep; R.end(); return low_;
}

// ---------- HUD ----------
function buildHud() {
  $('#party').innerHTML = G.heroes.map((h, i) => `<button type="button" data-i="${i}" style="--c:${h.kit.hue}" aria-label="${h.kit.name}, ${h.kit.kin}"><canvas width="44" height="44"></canvas><span><b>${i + 1} ${h.kit.name}</b><div class="bar"><i></i></div></span></button>`).join('');
  document.querySelectorAll('#party button').forEach((b, i) => { bust(G.heroes[i], 1.7, 18); b.querySelector('canvas').getContext('2d').drawImage(R.cv, OX - 22, OY - 66, 44, 44, 0, 0, 44, 44); b.onpointerdown = e => { e.preventDefault(); swap(i); }; });
  hud(true);
}
function hud(all) {
  const h = hero(); document.querySelectorAll('#party button').forEach((b, i) => { const q = G.heroes[i], bar = b.querySelector('.bar'); bar.firstChild.style.transform = `scaleX(${q.hp / q.max})`; bar.classList.toggle('low', q.hp < q.max * .3); b.classList.toggle('on', i === G.cur); b.classList.toggle('out', q.hp <= 0); });
  if (all) { document.documentElement.style.setProperty('--hue', h.kit.hue); for (const k of ['s1', 's2', 'ult']) $(`#${k} span`).textContent = h.kit[k].name; }
  for (const k of ['s1', 's2']) $(`#${k} i`).style.transform = `scaleY(${h.cd[k] / h.kit[k].cd})`; $('#ult i').style.transform = `scaleY(${1 - h.ult / 100})`; $('#ult').classList.toggle('ready', h.ult >= 100);
  const b = G.foes.find(f => f.kit.boss); $('#boss').hidden = !b; if (b) { $('#boss span').textContent = b.kit.name; $('#boss i').style.transform = `scaleX(${Math.max(0, b.hp / b.max)})`; }
  const c = $('#combo'); if (c) c.textContent = G.combo > 2 ? `${G.combo} đòn liên tiếp` : '';
}
function menu(title, btn) { G.demo = true; $('#menu h1').textContent = title; $('#go').textContent = btn; $('#menu').hidden = false; for (const s of ['#skills', '#party', '#wave', '#mute']) $(s).hidden = true; reset(true); for (const s of ['#boss']) $(s).hidden = true; }
function begin() { audio(); ac?.resume?.(); $('#menu').hidden = true; for (const s of ['#skills', '#party', '#wave', '#mute']) $(s).hidden = false; $('#go').blur(); reset(false); }
$('#go').onclick = begin; $('#mute').onclick = e => { muted = !muted; e.target.textContent = muted ? 'Bật tiếng' : 'Tắt tiếng'; e.target.setAttribute('aria-pressed', muted); e.target.blur(); };
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

// ---------- loop ----------
let last = 0, acc = 0, frame = 0;
G.step = dt => {
  acc += Math.min(.05, dt); while (acc >= DT) { acc -= DT;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - DT * 22); if (G.flash > 0) G.flash -= DT;
    if (G.cut > 0) { G.cut -= DT; if (!G.demo) continue; } if (G.stop > 0) { G.stop -= DT; for (const f of G.foes) if (f.flash > 0) f.flash -= DT; continue; } // white only for the first frames of the freeze
    if (G.slow > 0) { G.slow -= DT; if ((frame++ & 3) !== 0) continue; }
    tick();
  }
  const h = hero(), v = fwd(h.yaw), f = aim({ ...h, steer: 0 }, 200), tx = f ? mix(h.x, f.x, .25) : h.x + v[0] * 14, tz = (f ? mix(h.z, f.z, .25) : h.z + v[1] * 14) * S - 14 + (G.demo ? 34 : 0);
  G.cam[0] = mix(G.cam[0], clamp(tx, -GX + vw / 2, GX - vw / 2), .08); G.cam[1] = mix(G.cam[1], clamp(tz, -GY + vh / 2, GY - vh / 2), .08);
};
function loop(t) { G.step((t - last) / 1000 || 0); last = t; draw(); if (!G.demo) hud(); requestAnimationFrame(loop); }
G.draw = draw; G.begin = begin; G.press = k => { hero().buf = { k, t: G.time }; }; G.swap = swap; G.paint = paint; G.tickRig = tickRig; G.play = play;
world = buildWorld(); menu('Cổng vỡ Furedia', 'Vào trận'); requestAnimationFrame(loop);
}
