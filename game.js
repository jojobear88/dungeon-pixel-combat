// The fight itself: input, movement, hits, monsters, effects and drawing.
{
const { HEROES, FOES } = CAST, $ = s => document.querySelector(s), cv = $('#game'), g = cv.getContext('2d');
const DT = 1 / 60, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// How the fight feels. Higher is faster, heavier or harder.
const FEEL = {
  run: 1.22, attack: 1.2, dodge: 1.1, cancel: .9,        // hero: running, clip speed, how early the next move may cut in
  stop: 1.5, push: 1.3, shake: 1.5,                      // impact: freeze on hit, knockback, screen shake
  foeSpeed: 1.2, foeWind: .72, foeRest: .45, foeDmg: 1.7, foeHp: 1.3, atOnce: 4,
  skillCd: .8,                                           // skill cooldowns, as a share of the ones in heroes.js
  duel: .55,                                             // damage between heroes in a duel, as a share of the damage to monsters
  swapGuard: 4,                                          // seconds before swapping in protects from hits again
  bossSpeed: 1.25, bossHp: 1.6, bossRest: .6, bossRage: 1.2, bossPoise: 700,
};
// What a skill is worth against basic attacks. A skill's hits are multiplied by its effect's number and by its
// weapon class's number (classes whose basic attacks hit harder need stronger skills). Measured so that a skill
// deals about 2.5 times what basic attacks would in the same time, and an ultimate about 7 seconds of them.
const POWER = {
  art: { comet: 1.85, crescent2: 1.7, boulder: 1.4, spikes: 1.5, gale: 1.9, nova: 1.8, ward: 2 },
  ult: { firering: 1.4, rush: 1.6, earthsplit: 3.8, inferno: 3.5, cyclone: 1.2, orbit: 1.2, heavenbolt: 1.1 },
  cls: { bow: 1.75, mage: 1.55, great: 1.35, gun: 1.25, dual: 1.2, lance: 1.1 },
};
const powerOf = (kit, k) => { const fx = (kit[k].fx || []).map(q => q[1]); return (k === 'ult' ? POWER.ult[fx[0]] : POWER.art[fx.at(-1)]) || 1; };
let vw = 400, vh = 300, zoom = 3, world;
const worlds = {}, enter = id => { world = worlds[id] ||= buildWorld(id); };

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
  heal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .35, .16, 'triangle', i * .07)), ult: () => { tone(90, 700, .5, .3, 'sawtooth'); air(200, 5000, .55, .6); }, swap: () => { tone(500, 1000, .1, .2); }, gun: () => { air(3200, 300, .09, .8, .6); tone(220, 60, .08, .5); }, bow: () => { air(2600, 700, .12, .45, 2); tone(420, 180, .07, .25, 'triangle'); }, cast: () => { tone(420, 900, .13, .16, 'triangle'); air(800, 2200, .15, .3); }, coin: () => { tone(988, 988, .09, .2); tone(1319, 1319, .3, .2, 'square', .08); },
  die: () => tone(500, 60, .25, .3, 'square'), slow: () => tone(900, 180, .5, .3, 'sine'),
};

// ---------- state ----------
const G = { run: null, paused: false, paid: 0, lv: { hp: 1, dmg: 1 }, eshots: [], demo: true, time: 0, stop: 0, slow: 0, shake: 0, combo: 0, comboT: 0, wave: 0, foes: [], heroes: [], cur: 0, bits: [], shots: [], zones: [], solids: [], ribbons: [], ghosts: [], nums: [], later: [], cam: [0, -20], cut: 0, over: false, next: 0, flash: 0 };
window.GAME = G;
const hero = () => G.heroes[G.cur], alive = () => G.foes.filter(f => f.hp > 0 && f.state !== 'spawn' && !f.buried);
const fwd = a => [Math.sin(a * D2R), Math.cos(a * D2R)], yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z) / D2R, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// A duel has two sides. G.heroes, G.cur, G.foes and G.guardAt always belong to the side being simulated, so a hero's
// skills, aim and swaps work the same for both. as(side, f) runs f from that side; outside a duel it just runs f.
const turn = s => { const a = G.sq[G.side], b = G.sq[s]; Object.assign(a, { heroes: G.heroes, cur: G.cur, foes: G.foes, guardAt: G.guardAt }); G.side = s; Object.assign(G, b); };
function as(s, f) { const old = G.side; if (!G.sq || s === old) return f(); turn(s); try { return f(); } finally { if (G.sq) turn(old); } }
const face2face = () => { G.foes = as(1, () => [hero()]); const me = hero(); as(1, () => { G.foes = [me]; }); };
// Runs f with the hero's strength multiplied; whatever f books for later keeps that strength.
let power = null;
function lifted(h, k, f) { const p = h.pow, old = power; h.pow = p * k; power = { h, k }; try { f(); } finally { h.pow = p; power = old; } }
const later = (t, f) => { const w = power, s = G.side; G.later.push({ t, f: () => as(s, w ? () => lifted(w.h, w.k, f) : f) }); };

const rigged = (kit, k = 1) => ({ kit, k, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, px: 0, py: 0, pz: 0, yaw: 0, pose: { ...kit.stance }, anim: null, phase: 0, time: rnd(9), lag: [0, 0, 0], lagv: [0, 0, 0], whirl: 0, lastYaw: 0, flash: 0, rig: 1,
  ch: Object.fromEntries(Object.entries(kit.chains).map(([n, c]) => [n, Object.assign(new Chain(c[2], c[3], c[4], c[5]), { at: c[0], off: c[1] })])) });
const maxHp = (id, l) => Math.round(HEROES[id].hp * META.healthAt(l));
const makeHero = (id, i, l = META.level(id)) => Object.assign(rigged(HEROES[id], HEROES[id].k), { id, i, hero: 1, lvl: l, pow: (HEROES[id].pow || 1) * META.powerAt(l), hp: maxHp(id, l), max: maxHp(id, l), ward: 0, block: 0, r: 9, cd: { s1: 0, s2: 0 }, ult: 40, step: 0, stepT: 0, inv: 0, stun: 0, buf: null });

const elite = k => ({ ...k, k: (k.k || 1) * 1.35, r: k.r * 1.3, dmg: k.dmg * 1.25, range: k.range * 1.15, slam: k.slam && k.slam * 1.25, heavy: (k.heavy || 1) * .5 });
function makeFoe(type, x, z, wait = 0, alt, big) {
  const k = big ? elite(FOES[type]) : FOES[type], hp = Math.round(k.hp * (k.boss ? FEEL.bossHp : FEEL.foeHp) * (big ? 3.2 : 1) * G.lv.hp), pal = CAST.PALS[world.id], P = { ...CAST.M, ...CAST.PALS.forest, ...pal }, f = Object.assign(k.rig ? rigged(k, k.k) : { kit: k, k: k.k || 1, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, time: rnd(9), flash: 0 }, { type, x, z, px: x, pz: z, hp, max: hp, pal, elite: big, gib: k.jelly ? P[alt ? 'slime2' : 'slime'] : type === 'rabbit' ? P.petal : type === 'wisp' ? P.fx : type === 'kuro' ? k.gib : type === 'alpha' ? P.vein : P[k.tint || 'stone'], r: k.r, state: 'spawn', t: -wait, squash: 1, hop: 0, stretch: 1, kick: 0, alt, cool: rnd(.6, 1.8), poise: 0 });
  G.foes.push(f); return f;
}
const DEMO_WAVES = [[['rabbit', -90, -70], ['rabbit', 90, -70], ['slime', -40, -120, 1], ['slime', 40, -120], ['rabbit', 0, -140]], [['slime', -70, -60], ['slime', 70, -60], ['wisp', 0, -130], ['slime', 110, 30, 1]]];
// monsters grow with the stage a little faster than a hero of the same level does
const setLevel = l => { G.lv = { hp: META.powerAt(l) * (1 + Math.min(l, 60) * .01), dmg: META.healthAt(l) * (1 + Math.min(l, 60) * .012) }; };
function nextWave() {
  const n = G.wave++, run = G.run; let list, boss = '';
  if (G.demo || !run) { setLevel(1); list = DEMO_WAVES[n % 2]; }
  else if (run.waves) { list = run.waves[n]; if (run.boss && n === run.waves.length - 1) boss = run.bossName; }
  else { const w = META.endlessWave(run.wave = run.from + n); if (w.theme !== world.id) { enter(w.theme); G.flash = .12; } setLevel(w.level); list = w.list; if (w.boss) boss = w.bossName; }
  list.forEach(([t, x, z, a, big], i) => { const f = makeFoe(t, x, z, .25 + i * .16, a, big); if (f.kit.boss) { f.title = boss; f.fury = run?.tier === 2; } });
  if (G.demo) return;
  $('#wave').innerHTML = (run.mode === 'endless' ? `Đợt ${run.wave}` : run.hold || run.waves.length < 2 ? run.name : `${run.name} · đợt ${n + 1}/${run.waves.length}`) + '<span id="purse"></span><span id="combo"></span>'; purse();
  say(boss || (run.mode === 'endless' ? `Đợt ${run.wave}` : run.hold ? `Trụ vững ${run.hold} giây` : list[0][4] ? 'Quái tinh nhuệ' : `Đợt ${n + 1}`), 1.3);
}
const purse = () => { const p = $('#purse'); if (!p) return; const r = G.run, t = r.mode === 'endless' ? `+${r.earned} vàng` : r.hold ? `Còn ${Math.max(0, Math.ceil(r.hold - G.clock))} giây` : r.mode === 'trial' ? META.clock(G.clock) : ''; if (p.textContent !== t) p.textContent = t; };
function waveCleared() {
  const run = G.run; if (G.demo || run.mode !== 'endless') return;
  const w = META.winWave(run.wave); run.earned += w.gold; run.joined.push(...w.joined); purse(); SFX.coin(); say(w.joined.length ? `${HEROES[w.joined[0]].name} gia nhập` : `+${w.gold} vàng`, 1);
  for (const h of G.heroes) if (h.hp > 0) h.hp = Math.min(h.max, h.hp + h.max * .1);
}
function finish(win) { const run = G.run, res = { run, win, ...(win ? run.mode === 'trial' ? META.winTrial(run, G.clock) : run.mode === 'duel' ? META.winDuel(run) : META.winStage(run.n) : { gold: run.earned || 0, joined: run.joined || [] }) }; if (win) SFX.heal(); attract(); UI.result(res); }
let sayT; function say(s, t = 1, side) { const e = $('#say'); e.textContent = s; e.classList.toggle('side', !!side); e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), t * 1000); }

function reset(demo) {
  Object.assign(G, { demo, foes: [], bits: [], shots: [], eshots: [], zones: [], solids: [], ribbons: [], ghosts: [], nums: [], later: [], cur: 0, wave: 0, paid: 0, won: 0, paused: false, flash: 0, combo: 0, over: false, guardAt: 0, side: 0, sq: null, clock: 0, spawnT: 0, next: demo ? .2 : .9, stop: 0, slow: 0, cut: 0 });
  const duel = !demo && G.run?.duel; G.heroes = META.s.team.map((id, i) => makeHero(id, i, duel?.level || undefined)); G.heroes.forEach(h => { h.z = h.pz = duel ? 110 : 40; if (duel) h.yaw = 180; });
  if (duel) { const team = duel.team.map(([id, l], i) => { const h = makeHero(id, i, duel.level || l), e = duel.edge || 1; return Object.assign(h, { z: -110, pz: -110, pow: h.pow * e, hp: h.hp * e, max: h.max * e }); }); G.sq = [{}, { heroes: team, cur: 0, foes: [], guardAt: 0 }]; tickRig(G.heroes[0]); tickRig(team[0]); face2face(); say('Đấu đội', 1.3); $('#wave').innerHTML = `${G.run.name}<span id="combo"></span>`; }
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
// (after a minute blows grow steadily stronger, so two careful teams cannot stall)
// one hero hits another: the victim's side answers with its own dodge, shield, ward and swap
function hurtRival(f, o) {
  const h = hero(), pow = o.pow ?? h.pow, crit = Math.random() < .16, raw = o.dmg * (crit ? 1.6 : 1) * rnd(.9, 1.12), was = f.hp;
  as(1 - G.side, () => hurtHero(raw * pow * FEEL.duel * (1 + Math.max(0, G.clock - 60) / 40), h, o)); const cut = Math.round(was - f.hp); if (cut <= 0) return;
  G.nums.push({ x: f.x + rnd(-6, 6), y: 34, z: f.z, v: String(cut), crit: crit || o.big, t: 0 }); zone({ kind: 'spark', x: f.x, y: 16, z: f.z, a: rnd(180), big: o.big || crit, r: o.fx || h.kit.fx, life: .16, up: 1 });
  SFX.hit(o.big); if (!G.side) { G.combo++; G.comboT = 2.4; } h.ult = Math.min(100, h.ult + (o.ult ? 0 : raw * .075 + .6));
}
function hurtFoe(f, o, dir) {
  if (f.hero) return hurtRival(f, o);
  const crit = Math.random() < .16, h = hero(), soak = f.kit.soak ? f.kit.soak(f, o, dir, ACT) : 1, dmg = Math.max(1, Math.round(o.dmg * (o.pow ?? h.pow) * rnd(.9, 1.12) * (crit ? 1.6 : 1) * soak)), raw = dmg / (o.pow ?? h.pow), boss = f.kit.boss, tough = boss ? 0 : f.kit.heavy || 1;
  f.hp -= dmg; f.flash = .05; f.time += .1;
  const heavy = boss ? .12 : tough * Math.min(1, soak); if (o.kb < 0 && !boss) { f.vx = -dir[0] * -o.kb * 2; f.vz = -dir[1] * -o.kb * 2; } else { f.vx += dir[0] * o.kb * 2.6 * FEEL.push * heavy; f.vz += dir[1] * o.kb * 2.6 * FEEL.push * heavy; }
  if (o.launch && !boss && tough === 1) { f.vy = o.launch; f.y = Math.max(f.y, 1); }
  f.poise += raw; if (!boss && soak >= 1 && f.state !== 'spawn' && f.state !== 'fuse' && (tough === 1 || o.big || f.poise > 90)) { f.poise = 0; f.arm = 0; f.state = 'hurt'; f.t = 0; f.hurtFor = o.big ? .55 : .32; } else if (boss && f.poise > FEEL.bossPoise && f.state !== 'act') { f.poise = 0; f.state = 'hurt'; f.t = 0; f.hurtFor = .8; f.anim = null; }
  const y = (boss ? 34 : f.type === 'golem' ? 20 : 12) + f.y, r = o.fx || h.kit.fx, px_ = f.x - dir[0] * f.r * .6, pz = f.z - dir[1] * f.r * .6;
  G.nums.push({ x: f.x + rnd(-6, 6), y: y + (boss ? 40 : 18), z: f.z, v: String(dmg), crit: crit || o.big, t: 0 });
  zone({ kind: 'spark', x: px_, y, z: pz, a: rnd(180), big: o.big || crit, r, life: .16, up: 1 });
  burst(px_, y, pz, o.big ? 16 : 7, o.big ? 190 : 120, r); burst(f.x, y, f.z, 3, 90, f.gib);
  const st = o.stop ?? .045; G.stop = Math.max(G.stop, st >= .035 ? st * FEEL.stop : st); f.jolt = [dir[0], dir[1]]; quake((o.big ? 5 : 1.6) * FEEL.shake); SFX.hit(o.big);
  G.combo++; G.comboT = 2.4; h.ult = Math.min(100, h.ult + (o.ult ? 0 : raw * .075 + .6));
  if (f.hp <= 0) { f.kit.dies?.(f, ACT); SFX.die(); burst(f.x, y, f.z, boss ? 90 : 26, boss ? 260 : 150, f.gib, { life: rnd(.5, 1), s: 3 }); zone({ kind: 'ring', x: f.x, z: f.z, r0: 4, r1: boss ? 130 : 38, th: 7, c: f.gib[1], life: .4 }); if (boss) { G.slow = 1.3; quake(9); G.stop = .22; G.foes.forEach(q => { if (q !== f) q.hp = 0; }); } }
}
function hurtHero(dmg, from, o) {
  const h = hero(), mine = !G.side && !G.demo; if (G.over || G.won || h.hp <= 0) return false; dmg = Math.round(dmg * G.lv.dmg);
  if (h.block > 0) { // a raised shield turns the blow back
    if (G.time - (h.blocked || -9) > .25) { h.blocked = G.time; h.yaw = yawTo(h, from); const [x, z] = ahead(h, 16); zone({ kind: 'shock', x, z, y: 18, r: h.kit.fx, life: .2, up: 1 }); strike({ x: h.x, z: h.z, r: 58, yaw: h.yaw, arc: 80, dmg: 46, kb: 190, big: 1, stop: .1 }); h.ult = Math.min(100, h.ult + 8); if (mine) say('Đỡ chuẩn', .5); }
    return false;
  }
  if (h.anim === h.kit.dodge && h.animT < .22) { if (G.sq ? h.inv <= 0 : G.slow <= 0) { if (!G.sq) G.slow = .7; h.ult = Math.min(100, h.ult + 12); SFX.slow(); if (mine) say('Né chuẩn', .6); zone({ kind: 'ring', x: h.x, z: h.z, r0: 8, r1: 70, th: 4, c: h.kit.fx[1], life: .35 }); } h.inv = .5; return false; }
  if (h.inv > 0 || h.anim?.inv) return false;
  if (h.ward > 0) { const q = Math.min(h.ward, dmg); h.ward -= q; dmg -= q; burst(h.x, 18, h.z, 10, 130, h.kit.fx); if (!dmg) { h.inv = .4; SFX.hit(); return false; } }
  if (!G.demo) h.hp = Math.max(0, h.hp - dmg);
  // in a duel hits come fast, so only a heavy blow or a lot of damage staggers, and not twice in a row
  if (G.sq && h.hp > 0) { h.shock = (h.shock || 0) + dmg; h.inv = .08; if (h.kind === 'ult' && h.anim || G.time < (h.firm || 0) || !(o?.big || h.shock > h.max * .14)) { h.flash = .05; burst(h.x, 18, h.z, 3, 90, h.kit.fx); return true; } h.shock = 0; h.firm = G.time + 1.6; }
  h.flash = .1; h.inv = .55; h.stun = .24; h.anim = null; h.buf = null; const a = yawTo(from, h), d = fwd(a); h.vx = d[0] * 230; h.vz = d[1] * 230;
  burst(h.x, 18, h.z, 8, 120, h.kit.fx); quake(4); G.stop = .06; SFX.hurt(); G.combo = 0;
  if (h.hp <= 0) { burst(h.x, 18, h.z, 40, 180, h.kit.fx, { life: 1 }); const n = G.heroes.findIndex(q => q.hp > 0); if (n < 0) { if (G.side) as(0, () => { G.won = 1; say('Thắng', 1.2); later(1.1, () => finish(true)); }); else { G.over = true; G.slow = 1; later(1, () => finish(false)); } } else { say(`${h.kit.name} gục ngã`, 1); swap(n, true); } }
  return true;
}

// ---------- hero skills ----------
const launch = o => G.shots.push({ side: G.side, ...o });
const shot = o => launch({ y: 16, t: 0, life: 1.1, r: 10, seen: new Set, fx: hero().kit.fx, pow: hero().pow, ...o });
const ahead = (h, d) => { const v = fwd(h.yaw); return [h.x + v[0] * d, h.z + v[1] * d]; };
function aim(h, range = 170) { let best, b = 1e9; for (const f of alive()) { const d = dist(h, f), a = Math.abs(wrap(yawTo(h, f) - h.yaw)), s = d + a * (h.steer ? .9 : .25); if (d < range + f.r && s < b) { b = s; best = f; } } return best; }
function cut(h, o = 0, big) { const v = aim(h, 260), a = (v ? yawTo(h, v) : h.yaw) + o, d = fwd(a); shot({ kind: 'cres', x: h.x + d[0] * 18, z: h.z + d[1] * 18, vx: d[0] * 300, vz: d[1] * 300, yaw: a, dmg: big ? 36 : 38, kb: 110, r: 22, life: .75, pierce: 1 }); SFX.wind(); }
const FX = {
  // --- shared by every weapon class ---
  basic(h, o) {
    const v = aim(h, h.kit.range || 170), a0 = v ? yawTo(h, v) : h.yaw, n = o.n || 1, sp = { orb: 270, arrow: 460, bullet: 560, rocket: 330 }[o.kind]; h.yaw = a0;
    for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * (o.spread || 0) + (o.kind === 'bullet' && n < 2 ? rnd(-3, 3) : 0), d = fwd(a); shot({ kind: o.kind, x: h.x + d[0] * 16, z: h.z + d[1] * 16, vx: d[0] * sp, vz: d[1] * sp, yaw: a, dmg: o.dmg, kb: o.kb || 45, r: o.kind === 'orb' ? 9 : 7, life: (h.kit.range || 170) * 1.25 / sp, home: o.kind === 'orb' && n < 2 ? v : null, boom: o.kind === 'rocket' ? 1 : 0, big: o.big, small: 1 }); }
    if (o.kind === 'bullet' || o.kind === 'rocket') { const [x, z] = ahead(h, 20); zone({ kind: 'spark', x, y: 17, z, a: rnd(90), r: h.kit.fx, life: .07, up: 1, big: o.big }); SFX.gun(); if (o.big) quake(4); } else if (o.kind === 'arrow') SFX.bow(); else SFX.cast();
  },
  petals(h) { zone({ kind: 'ring', x: h.x, z: h.z, r0: 8, r1: 58, th: 6, c: h.kit.fx[1], life: .32 }); burst(h.x, 10, h.z, 34, 210, h.kit.fx, { life: .7, g: 120 }); quake(5); SFX.wind(); },
  crack(h) { const [x, z] = ahead(h, 30); zone({ kind: 'ring', x, z, r0: 4, r1: 34, th: 6, c: h.kit.fx[1], life: .25 }); burst(x, 10, z, 12, 150, h.kit.fx); quake(3); },
  snipe(h) { const v = aim(h, 340), a = v ? yawTo(h, v) : h.yaw, d = fwd(a); h.yaw = a; shot({ kind: 'lance', x: h.x + d[0] * 18, z: h.z + d[1] * 18, vx: d[0] * 640, vz: d[1] * 640, yaw: a, dmg: 82, kb: 180, r: 12, life: .55, pierce: 1, big: 1 }); zone({ kind: 'shock', x: h.x + d[0] * 20, z: h.z + d[1] * 20, y: 18, r: h.kit.fx, life: .18, up: 1 }); quake(5); SFX.bow(); SFX.boom(); },
  fan(h, o) { const k = { bow: 'arrow', gun: 'bullet', shield: 'bullet' }[h.kit.cls] || 'blade', n = o.n || 7, v = aim(h, 240), a0 = v ? yawTo(h, v) : h.yaw; for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 10, d = fwd(a); shot({ kind: k, x: h.x + d[0] * 14, z: h.z + d[1] * 14, vx: d[0] * 430, vz: d[1] * 430, yaw: a, dmg: 20, kb: 90, r: 8, life: .5, pierce: 1, small: 1 }); } quake(3); k === 'bullet' ? SFX.gun() : SFX.bow(); },
  bomb(h, o) { const v = aim(h, 220), n = o.n || 1; for (let i = 0; i < n; i++) { const p = v ? [v.x + v.vx * .1, v.z + v.vz * .1] : ahead(h, 80), a = i * 6.283 / n, k = n > 1 ? 26 : 0; const x1 = p[0] + Math.cos(a) * k, z1 = p[1] + Math.sin(a) * k; later(i * .09, () => { launch({ kind: 'bomb', lob: 1, x0: h.x, z0: h.z, x1, z1, x: h.x, z: h.z, y: 18, t: 0, life: .46, r: 0, dmg: n > 1 ? 34 : 62, fx: h.kit.fx, pow: h.pow, seen: new Set }); }); } SFX.dash(); },
  beam(h, o) { const L = o.big ? 270 : 210, w = o.big ? 20 : 11, n = o.big ? 11 : 6, v = aim(h, L); if (v) h.yaw = yawTo(h, v); const a = h.yaw, d = fwd(a), x = h.x + d[0] * 14, z = h.z + d[1] * 14; zone({ kind: 'beam', x, z, x1: x + d[0] * L, z1: z + d[1] * L, w, r: h.kit.fx, life: n * .085 + .1, up: 1 }); const pow = h.pow;
    for (let i = 0; i < n; i++) later(i * .085, () => { for (const f of alive()) { const X = f.x - x, Z = f.z - z, t = clamp(X * d[0] + Z * d[1], 0, L), q = Math.hypot(X - d[0] * t, Z - d[1] * t); if (q < w + f.r) hurtFoe(f, { dmg: o.big ? 40 : 18, kb: i === n - 1 ? 180 : 20, stop: .015, pow, ult: o.big, big: i === n - 1 }, d); } quake(o.big ? 4 : 2); SFX.zap(); }); },
  nova(h) { for (const [a, b] of [[6, 76], [3, 48]]) zone({ kind: 'ring', x: h.x, z: h.z, r0: a, r1: b, th: 9, c: h.kit.fx[b > 60 ? 2 : 1], life: .4 }); zone({ kind: 'cracks', x: h.x, z: h.z, r: 60, life: 1.2, seed: rnd(99) }); burst(h.x, 4, h.z, 36, 230, h.kit.fx, { s: 3 }); strike({ x: h.x, z: h.z, r: 66, arc: 180, dmg: 56, kb: 190, launch: 190, big: 1, stop: .1 }); quake(7); SFX.boom(); },
  rain(h, o) { const n = o.n || 11, big = o.big, v = aim(h, 260), c = v ? [v.x, v.z] : ahead(h, 60), R0 = o.r || 54, pow = h.pow, fx = h.kit.fx; zone({ kind: 'mark', x: c[0], z: c[1], r: R0, c: fx[2], life: n * .07 + .4 });
    for (let i = 0; i < n; i++) later(i * .07, () => { const l = alive().filter(f => Math.hypot(f.x - c[0], f.z - c[1]) < R0 + 60), t = l.length && Math.random() < .7 ? l[Math.random() * l.length | 0] : null, a = rnd(6.283), q = Math.sqrt(Math.random()) * R0, x = t ? t.x + rnd(-8, 8) : c[0] + Math.cos(a) * q, z = t ? t.z + rnd(-8, 8) : c[1] + Math.sin(a) * q;
      zone({ kind: 'drop', what: o.kind || 'star', x, z, r: fx, life: .2, up: 1 }); later(.18, () => { strike({ x, z, r: big ? 30 : 22, arc: 180, dmg: o.dmg || 21, kb: 25, stop: .02, pow, ult: big, fx, big: big && i === n - 1 }); burst(x, 2, z, 7, 140, fx); zone({ kind: 'ring', x, z, r0: 3, r1: big ? 30 : 20, th: 4, c: fx[1], life: .2 }); quake(big ? 3 : 1.5); (o.kind === 'rock' ? SFX.boom : SFX.hit)(); }); }); },
  field(h, o) { const v = aim(h, 240), p = v ? [v.x, v.z] : ahead(h, 56), big = o.big; launch({ kind: 'field', x: p[0], z: p[1], vx: 0, vz: 0, y: 0, t: 0, life: big ? 3.2 : 2.6, r: o.r || (big ? 80 : 46), fx: h.kit.fx, pow: h.pow, tick: .1, dmg: big ? 27 : 14, pull: o.pull, big, seen: new Set }); zone({ kind: 'ring', x: p[0], z: p[1], r0: 5, r1: big ? 90 : 52, th: 7, c: h.kit.fx[1], life: .35 }); quake(4); SFX.cast(); },
  strikes(h) { const pow = h.pow, fx = h.kit.fx, p = ahead(h, 50); for (let i = 0; i < 6; i++) later(i * .09, () => { const l = alive().filter(f => dist(f, h) < 230), t = l[i % (l.length || 1)], x = t ? t.x : p[0] + rnd(-40, 40), z = t ? t.z : p[1] + rnd(-40, 40); bolt(x + rnd(-16, 16), 190, z, x, 0, z, fx, 2); burst(x, 3, z, 8, 150, fx); strike({ x, z, r: 24, arc: 180, dmg: 24, kb: 30, stop: .025, pow, fx }); quake(3); SFX.zap(); }); },
  orbit(h, o) { launch({ kind: 'orbit', x: h.x, z: h.z, vx: 0, vz: 0, y: 14, t: 0, n: o.n || 5, R: o.r || 40, life: o.life || 4, dmg: o.dmg || 17, big: o.big, fx: h.kit.fx, pow: h.pow, last: new Map, seen: new Set, blade: /dual|sword|great/.test(h.kit.cls || '') }); SFX.wind(); },
  ward(h) { h.ward = Math.round(h.max * .35); h.wardT = 8; zone({ kind: 'ring', x: h.x, z: h.z, r0: 50, r1: 14, th: 5, c: h.kit.fx[1], life: .3 }); strike({ x: h.x, z: h.z, r: 44, arc: 180, dmg: 24, kb: 170 }); SFX.heal(); quake(3); },
  guard(h) { h.block = .75; SFX.swap(); },
  slam(h) { const [x, z] = ahead(h, 26); zone({ kind: 'ring', x, z, r0: 6, r1: 46, th: 8, c: h.kit.fx[1], life: .3 }); zone({ kind: 'scorch', x, z, r: 26, c: px('#3d2440'), life: 1.6 }); for (let i = 0; i < 26; i++) { const [a, b] = ahead(h, 14 + i * 1.7); bit(a + rnd(-7, 7), 2, b + rnd(-7, 7), { vy: rnd(60, 190), r: h.kit.fx, life: rnd(.25, .6), s: 3 }); } quake(4); SFX.fire(); },
  ember(h, o_) { const v = aim(h, 240); const n = o_?.n || 3; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 16, a = (v ? yawTo(h, v) : h.yaw) + o, d = fwd(a); shot({ kind: 'ember', x: h.x + d[0] * 12, z: h.z + d[1] * 12, vx: d[0] * 260, vz: d[1] * 260, dmg: o_?.dmg || 24, kb: 80, home: v, life: .9 }); } SFX.fire(); },
  comet(h) { SFX.dash(); SFX.fire(); const a = [h.x, h.z]; later(.13, () => zone({ kind: 'streak', x: a[0], z: a[1], x1: h.x, z1: h.z, r: h.kit.fx, life: .4 })); },
  firering(h) { zone({ kind: 'firering', on: h, r: 58, life: 1.02, fx: h.kit.fx }); SFX.fire(); later(.5, SFX.fire); },
  inferno(h) { for (const [a, b] of [[8, 120], [4, 86], [2, 50]]) zone({ kind: 'ring', x: h.x, z: h.z, r0: a, r1: b, th: 12, c: h.kit.fx[b > 100 ? 2 : 1], life: .5 }); zone({ kind: 'scorch', x: h.x, z: h.z, r: 70, c: px('#3d2440'), life: 2.4 }); burst(h.x, 4, h.z, 90, 300, h.kit.fx, { life: rnd(.6, 1), s: 4 }); G.flash = .1; quake(9); SFX.boom(); },
  spark(h) { const [x, z] = ahead(h, 30); bolt(x, 40, z, x, 0, z, h.kit.fx, 1); SFX.zap(); },
  thunderslam(h) { const [x, z] = ahead(h, 24); zone({ kind: 'ring', x, z, r0: 6, r1: 62, th: 6, c: h.kit.fx[2], life: .35 }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(.5); bolt(x, 3, z, x + Math.cos(a) * 56, 2, z + Math.sin(a) * 56, h.kit.fx, 1); } bolt(x, 130, z, x, 0, z, h.kit.fx, 2); quake(6); SFX.zap(); SFX.boom(); },
  staticring(h) { const v = aim(h, 260), a = v ? yawTo(h, v) : h.yaw, d = fwd(a); shot({ kind: 'ring', x: h.x + d[0] * 22, z: h.z + d[1] * 22, vx: d[0] * 190, vz: d[1] * 190, dmg: 17, kb: 24, r: 17, life: 1.25, multi: .16, arc: 1 }); SFX.zap(); },
  goldenwing(h) { const c = ramps(['#ffffff', '#fff3b0', '#ffd45e', '#e09a35', '#8a5a2c']); zone({ kind: 'wings', on: h, life: .75, r: c, up: 1 }); zone({ kind: 'ring', x: h.x, z: h.z, r0: 5, r1: 60, th: 5, c: c[2], life: .5 }); for (const q of G.heroes) if (q.hp > 0) q.hp = Math.min(q.max, q.hp + q.max * .25); G.nums.push({ x: h.x, y: 54, z: h.z, v: '+' + Math.round(h.max * .25), heal: 1, t: 0 }); for (let i = 0; i < 34; i++) bit(h.x + rnd(-24, 24), rnd(4), h.z + rnd(-18, 18), { vy: rnd(40, 110), r: c, life: rnd(.5, 1) }); SFX.heal(); },
  heavenbolt(h) {
    const v = aim(h, 260), p = v ? [v.x, v.z] : ahead(h, 60); zone({ kind: 'mark', x: p[0], z: p[1], r: 84, c: h.kit.fx[2], life: 1.1 });
    for (let i = 0; i < 7; i++) later(.08 + i * .1, () => { const t = alive()[Math.random() * alive().length | 0], x = t ? t.x : p[0] + rnd(-60, 60), z = t ? t.z : p[1] + rnd(-60, 60); bolt(x + rnd(-20, 20), 220, z, x, 0, z, h.kit.fx, 2); burst(x, 3, z, 9, 150, h.kit.fx); strike({ x, z, r: 26, arc: 180, dmg: 28, kb: 10, stop: .02, ult: 1 }); SFX.zap(); quake(3); });
    later(1.07, () => { for (const o of [-5, 0, 5]) bolt(p[0] + o * 3, 260, p[1], p[0], 0, p[1], h.kit.fx, 5); for (let i = 0; i < 10; i++) { const a = i * .628; bolt(p[0], 3, p[1], p[0] + Math.cos(a) * 100, 2, p[1] + Math.sin(a) * 100, h.kit.fx, 2); } zone({ kind: 'ring', x: p[0], z: p[1], r0: 10, r1: 130, th: 14, c: h.kit.fx[1], life: .45 }); zone({ kind: 'scorch', x: p[0], z: p[1], r: 60, c: px('#2a2450'), life: 2.4 }); burst(p[0], 5, p[1], 80, 300, h.kit.fx, { s: 3, life: rnd(.5, 1) }); strike({ x: p[0], z: p[1], r: 96, arc: 180, dmg: 260, kb: 280, launch: 200, big: 1, stop: .18, ult: 1 }); G.flash = .14; quake(11); SFX.boom(); SFX.zap(); });
  },
  uppercut(h) { const [x, z] = ahead(h, 18); for (let i = 0; i < 14; i++) bit(x + rnd(-6, 6), rnd(20), z + rnd(-4, 4), { vy: rnd(120, 260), r: h.kit.fx, life: .35, s: 2 }); },
  palm(h) { const [x, z] = ahead(h, 24); zone({ kind: 'shock', x, z, y: 18, r: h.kit.fx, life: .22, up: 1 }); zone({ kind: 'ring', x, z, r0: 6, r1: 52, th: 7, c: h.kit.fx[1], life: .28 }); quake(5); SFX.boom(); },
  raiserock(h) { const [x, z] = ahead(h, 20); h.rock = { x, z, t: 0 }; G.solids.push({ x, z, t: 0, life: .24, y: 0, draw(t) { this.y = clamp(t / .16, 0, 1) * 18; rock(t * 200, 9 * clamp(t / .1, .3, 1)); } }); burst(x, 2, z, 10, 90, ramps(['#cfa074', '#9b6a52', '#7c5148'])); },
  boulder(h) { const v = aim(h, 260), a = v ? yawTo(h, v) : h.yaw, d = fwd(a), p = ahead(h, 22); shot({ kind: 'rock', x: p[0], z: p[1], vx: d[0] * 330, vz: d[1] * 330, dmg: 52, kb: 190, r: 14, life: .9, boom: 1, big: 1, y: 18 }); zone({ kind: 'shock', x: p[0], z: p[1], y: 18, r: h.kit.fx, life: .18, up: 1 }); quake(4); SFX.boom(); },
  spikes(h) { const v = aim(h, 130), p = v ? [v.x, v.z] : ahead(h, 46); const mt = h.kit.mat || metal; spikeRing(p[0], p[1], 34, 12, 25, mt); later(.12, () => { spikeRing(p[0], p[1], 14, 6, 36, mt, .8); strike({ x: p[0], z: p[1], r: 42, arc: 180, dmg: 50, kb: 0, launch: 240, big: 1, stop: .1 }); }); strike({ x: p[0], z: p[1], r: 44, arc: 180, dmg: 26, kb: -40 }); zone({ kind: 'ring', x: p[0], z: p[1], r0: 10, r1: 50, th: 5, c: h.kit.fx[2], life: .3 }); quake(5); SFX.boom(); },
  rush(h) { for (let i = 0; i < 8; i++) later(i * .09, () => { const [x, z] = ahead(h, 24 + rnd(8)); zone({ kind: 'spark', x: x + rnd(-10, 10), y: rnd(12, 30), z, a: rnd(180), r: h.kit.fx, life: .12, up: 1, big: 1 }); SFX.swing(); }); },
  earthsplit(h) { [[26, 9, 22], [56, 15, 34], [88, 22, 44]].forEach(([r, n, hh], i) => later(i * .07, () => { spikeRing(h.x, h.z, r, n, hh, h.kit.mat || (i % 2 ? amber : metal), 1.1); burst(h.x, 4, h.z, 24, 220 + i * 60, h.kit.mat ? h.kit.fx : ramps(['#fff0b8', '#e9a53f', '#9b6a52', '#5a3b44']), { s: 4, life: .8 }); quake(8); })); for (const [a, b] of [[8, 130], [4, 80]]) zone({ kind: 'ring', x: h.x, z: h.z, r0: a, r1: b, th: 12, c: h.kit.fx[1], life: .45 }); zone({ kind: 'cracks', x: h.x, z: h.z, r: 104, life: 2.6, seed: rnd(99) }); G.flash = .1; quake(11); SFX.boom(); },
  windburst(h) { const [x, z] = ahead(h, 30); zone({ kind: 'ring', x, z, r0: 6, r1: 50, th: 6, c: h.kit.fx[1], life: .3 }); burst(x, 4, z, 22, 180, h.kit.fx); quake(4); SFX.wind(); },
  gale(h) { cut(h, 0); },
  crescent(h) { cut(h, -14, 1); cut(h, 14, 1); }, crescent2(h) { cut(h, 0, 1); },
  cyclone(h) { const v = aim(h, 240), p = v ? [v.x, v.z] : ahead(h, 50); launch({ kind: 'cyclone', x: p[0], z: p[1], vx: 0, vz: 0, y: 0, t: 0, life: 3.2, r: 60, fx: h.kit.fx, pow: h.pow, tick: 0, seen: new Set }); SFX.wind(); quake(4); },
};
function bolt(x0, y0, z0, x1, y1, z1, r, w) { const n = Math.max(4, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 11 | 0), p = []; for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? 7 : 0; p.push([mix(x0, x1, t) + rnd(-j, j), mix(y0, y1, t), mix(z0, z1, t) + rnd(-j, j)]); } zone({ kind: 'bolt', p, r, w, life: .2, up: 1, x: x1, z: z1 }); }
function rock(a, r) { const I = mm(rotY(a), rotX(a * 1.7)); R.ell([0, 0, 0], I, [r, r * .86, r * .92], q => q[0] + q[1] * .7 > .75 || Math.sin(q[0] * 9 + q[2] * 6) > .82 ? amber : ramp('#a9795a'), 1); }

// ---------- control ----------
const keys = {}, stick = { on: false, x: 0, z: 0 };
const MAP = { KeyJ: 'atk', KeyQ: 's1', KeyE: 's2', KeyR: 'ult', KeyK: 's1', KeyL: 's2', KeyI: 'ult', KeyU: 'ult', Space: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge' };
const press = k => { if (!G.demo && !G.paused) hero().buf = { k, t: G.time }; };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (G.demo) { UI.key(e); return; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { pause(); return; } if (G.paused) return;
  if (!e.repeat) { keys[e.code] = 1; if (MAP[e.code]) press(MAP[e.code]); const n = +e.code.replace('Digit', ''); if (n >= 1 && n <= G.heroes.length) swap(n - 1); }
  if (/Space|Arrow/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { delete keys[e.code]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
addEventListener('contextmenu', e => { if (!G.demo) e.preventDefault(); }); // the right button casts, also over the HUD
cv.addEventListener('pointerdown', e => {
  if (G.demo || G.paused) return;
  if (e.pointerType === 'mouse') { press(e.button === 2 ? 's1' : 'atk'); keys.mouse = e.button === 0; return; }
  document.body.classList.add('touch'); if (stick.on) return;
  Object.assign(stick, { on: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, z: 0 }); const s = $('#stick'); s.hidden = false; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.firstChild.style.transform = '';
});
addEventListener('pointermove', e => { if (!stick.on || e.pointerId !== stick.id) return; const x = e.clientX - stick.ox, y = e.clientY - stick.oy, l = Math.hypot(x, y) || 1, m = Math.min(l, 42); stick.x = l > 9 ? x / l : 0; stick.z = l > 9 ? y / l : 0; $('#stick i').style.transform = `translate(${x / l * m}px,${y / l * m}px)`; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { keys.mouse = 0; keys.hit = 0; if (stick.on && e.pointerId === stick.id) { Object.assign(stick, { on: false, x: 0, z: 0 }); $('#stick').hidden = true; } });
for (const [id, k] of [['hit', 'atk'], ['dash', 'dodge'], ['s1', 's1'], ['s2', 's2'], ['ult', 'ult']]) $('#' + id).addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') document.body.classList.add('touch'); press(k); if (k === 'atk') keys.hit = 1; });

function intent(h) {
  if (!G.demo && !G.side && !G.auto) { const x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.z, l = Math.hypot(x, z); return l > .1 ? [x / l, z / l] : null; }
  return brain(h, G.side ? G.run.duel.skill : G.demo ? .25 : .6);
}
// Plays a hero: skill 0..1 is how often it answers a threat in time.
const CLOSE = { nova: 1, guard: 1, ward: 1, orbit: 1, slam: 1 };
function threat(h) {
  for (const f of alive()) if (dist(h, f) < 62 + f.r && (f.state === 'act' || f.hero && f.anim && f.kind !== 'dodge' && f.animT < .3 && !f.kit.range)) return f;
  if (G.sq) return G.shots.find(s => (s.side || 0) !== G.side && s.vx !== undefined && Math.hypot(s.vx, s.vz) > 50 && dist(s, h) < 46);
  return G.eshots.find(s => !s.lob && dist(s, h) < 34);
}
function brain(h, skill) {
  const f = aim(h, 600), out = !G.demo && G.zones.find(z => (z.kind === 'warn' || z.bite) && Math.hypot(h.x - z.x, h.z - z.z) < z.r + 10); if (!f) { const l = Math.hypot(h.x, h.z - 20); return l > 14 ? [-h.x / l, (20 - h.z) / l] : null; }
  h.think = (h.think || 0) - DT; const d = dist(h, f), far = h.kit.range || 0, ready = k => h.cd[k] <= 0 && d < (CLOSE[h.kit[k].fx?.[0]?.[1]] || !h.kit[k].fx ? 60 : 150) + f.r && !(h.kit[k].fx?.some(q => q[1] === 'goldenwing') && G.heroes.every(q => q.hp <= 0 || q.hp > q.max * .75));
  if (h.think <= 0) {
    h.think = .1; const c = Math.random(), t = c < skill && threat(h), buf = k => { h.buf = { k, t: G.time }; };
    if (!G.demo && h.hp < h.max * .3 && G.time > (G['rest' + G.side] || 0)) { const i = G.heroes.findIndex(q => q !== h && q.hp > q.max * .4); if (i >= 0) { G['rest' + G.side] = G.time + 5; h.buf = null; swap(i); return null; } }
    if (t || out && c < skill * .5) buf('dodge'); else if (h.ult >= 100 && d < 120) buf('ult'); else if (c < .5 + skill * .4 && ready('s1')) buf('s1'); else if (ready('s2')) buf('s2'); else if (d < (far ? Math.min(130, far) : 40) + f.r) buf('atk');
  }
  if (out && Math.random() < skill + .3) { const X = h.x - out.x || 1, Z = h.z - out.z, l = Math.hypot(X, Z); return [X / l, Z / l]; }
  const go = d > (far ? 100 : 30) + f.r ? 1 : far && d < 55 ? -1 : 0, side = !go && !G.demo && !h.anim ? Math.sin(G.time * .9 + h.i) : 0; if (!go && Math.abs(side) < .4) return null; const X = (f.x - h.x) / d, Z = (f.z - h.z) / d; return go ? [X * go, Z * go] : [Z * Math.sign(side), -X * Math.sign(side)];
}
const cdOf = (kit, k) => kit[k].cd * FEEL.skillCd;
const paceOf = e => e.hero ? (e.kind === 'ult' ? 1 : e.kind === 'dodge' ? FEEL.dodge : FEEL.attack) : raging(e) ? FEEL.bossRage : 1;
function play(h, def, kind) { h.pose = { ...h.pose, sp: wrap(h.pose.sp), wa: wrap(h.pose.wa), ra: wrap(h.pose.ra), la: wrap(h.pose.la) }; Object.assign(h, { from: h.pose, anim: def, animT: 0, kind, hitN: 0, fxN: 0, seenOnce: new Set }); }
function face(h, mv, snap) { if (mv) h.yaw = Math.atan2(mv[0], mv[1]) / D2R; h.steer = !!mv; const f = aim(h, snap); if (f) h.yaw = yawTo(h, f); }
function act(h, mv) {
  if ((keys.KeyJ || keys.mouse || keys.hit) && !h.buf && !G.demo && !G.side) h.buf = { k: 'atk', t: G.time };
  const b = h.buf; if (!b) return; if (G.time - b.t > .28) { h.buf = null; return; }
  if (h.stun > 0) return;
  const free = !h.anim || h.animT >= h.anim.cancel * (h.kind === 'ult' ? 1 : FEEL.cancel), K = h.kit;
  if (b.k === 'dodge') { if (h.kind === 'ult' && !free || h.kind === 'dodge' && h.animT < .3) return; h.buf = null; if (mv) h.yaw = Math.atan2(mv[0], mv[1]) / D2R; play(h, K.dodge, 'dodge'); SFX.dash(); burst(h.x, 2, h.z, 8, 70, ramps(['#e8dfce', '#c6bcb2', '#9d97a3'])); return; }
  if (!free) return;
  if (b.k === 'atk') { h.buf = null; if (!(h.kind === 'atk' && h.anim) && G.time - h.stepT > .5) h.step = 0; face(h, mv, h.kit.range || 90); play(h, K.combo[h.step], 'atk'); h.step = (h.step + 1) % K.combo.length; return; }
  if (b.k === 'ult') { h.buf = null; if (h.ult < 100) return; h.ult = 0; face(h, mv, 200); play(h, K.ult, 'ult'); G.cut = calm ? 0 : .62; G.cutHero = h; if (!G.demo && !G.side) say(K.ult.name, .7, !calm); SFX.ult(); return; }
  h.buf = null; if (h.cd[b.k] > 0) return; h.cd[b.k] = cdOf(K, b.k); face(h, mv, 200); play(h, K[b.k], b.k);
}
function swap(i, force) {
  const a = hero(), b = G.heroes[i]; if (!b || i === G.cur || b.hp <= 0 || (!force && (G.demo ? 0 : a.kind === 'ult' && a.anim) || G.over)) return;
  // Swapping protects only once per swapGuard; otherwise tapping 1-4 quickly would make the team immortal.
  const guard = force || G.time >= G.guardAt; if (guard) G.guardAt = G.time + FEEL.swapGuard;
  Object.assign(b, { x: a.x, z: a.z, y: 0, px: a.x, pz: a.z, py: 0, yaw: a.yaw, anim: null, pose: { ...b.kit.stance }, inv: guard ? .5 : Math.max(0, a.inv), vx: 0, vz: 0, stun: 0, buf: null, lag: [0, 0, 0] }); for (const c of Object.values(b.ch)) c.p = null;
  a.anim = null; G.cur = i; tickRig(b);
  zone({ kind: 'ring', x: b.x, z: b.z, r0: 4, r1: 44, th: 6, c: b.kit.fx[1], life: .3 }); burst(b.x, 16, b.z, 26, 150, b.kit.fx); SFX.swap(); b.flash = .07; hud(true);
}

// ---------- rig update ----------
function runPose(e, sp) {
  const K = e.kit, s = Math.sin(e.phase), c = Math.cos(e.phase), boss = K.boss, p = { ...K.stance }, a = clamp(sp / 80, 0, 1), two = K.stance.two;
  p.lfz = s * 8.5 * a; p.rfz = -s * 8.5 * a; p.lfy = Math.max(0, c) * 5.5 * a; p.rfy = Math.max(0, -c) * 5.5 * a; p.lfx = boss ? 6 : 3; p.rfx = -p.lfx;
  p.y = -1 + Math.abs(c) * 1.6 * a; p.tp = K.stance.tp + 9 * a; p.hy = s * 12; p.np = -13;
  const cl = K.cls;
  if (cl === 'bow' || cl === 'shield') { p.ty = K.stance.ty * .7 - s * 6; p.ra += s * 14; } else if (cl === 'dual') { p.ty = -s * 12; p.ra = -104 + s * 12; p.la = 104 + s * 12; p.rr = p.lr = 10.5; p.wa = -162; p.wp = -6 + c * 5; } else if (two) { p.ty = -24 - s * 8; p.wa = 10; p.wp = 6 + c * 4; } else if (boss && !cl) { p.ty = -s * 14; p.ra += s * 40; p.la += s * 40; } else { p.ty = -s * 16; p.la = 88 + s * 62; p.lh = -8; p.lr = 8.5; if (K.fists) { p.ra = -88 + s * 62; p.rh = -8; p.rr = 8.5; } else { p.ra = -108 + s * 16; p.rr = 10; if (e.id === 'jinpei' || cl === 'great') { p.wa = 160; p.wp = -14; p.rh = -8; } else { p.wa = -158; p.wp = -8 + c * 5; } } }
  return p;
}
function tickRig(e) {
  const K = e.kit, boss = K.boss; e.time += DT; if (e.blinkT === undefined || e.blinkT < -.12) e.blinkT = rnd(1.5, 4); e.blinkT -= DT; e.blink = e.blinkT < 0; e.fierce = !!e.anim;
  const dx = e.x - e.px, dz = e.z - e.pz, dy = e.y - (e.py || 0), sp = Math.hypot(dx, dz) / DT;
  if (e.anim) {
    const d = e.anim, t0 = e.animT, dt = DT * paceOf(e), t1 = t0 + dt; e.animT = t1; e.pose = sample(d, t1, e.from);
    if (d.trail && t1 > d.trail[0] && t0 < d.trail[1]) for (let i = 1; i <= 4; i++) { const q = i / 4, J = solve(sample(d, t0 + dt * q, e.from), e.yaw, K.dim), w = [e.px + dx * q, e.y, e.pz + dz * q];
      for (const hnd of K.fists ? (d.hand === 'b' || boss ? ['l', 'r'] : [d.hand || 'r']) : d.hand === 'l' ? ['l'] : K.cls === 'dual' ? ['w', 'x'] : ['w']) { const [a, b] = hnd === 'x' ? [mad(J.l, J.WL, mix(K.reach[0], K.reach[1], .3)), mad(J.l, J.WL, K.reach[1] + 4)] : hnd === 'w' ? [mad(J.r, J.W, mix(K.reach[0], K.reach[1], .3)), mad(J.r, J.W, K.reach[1] + 5)] : [add(J[hnd], [0, -4, 0]), add(mad(J[hnd], J.B[2], 5), [0, 4, 0])]; ribbon(e, hnd, add(w, mul(a, e.k)), add(w, mul(b, e.k)), DT * (1 - q)); } }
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
function ribbon(e, key, a, b, age) { if (e.show) return; let r = G.ribbons.find(q => q.e === e && q.key === key && q.anim === e.anim); if (!r) { G.ribbons.push(r = { e, key, anim: e.anim, p: [], r: e.kit.fx }); if (e.hero) SFX.swing(); } r.p.push({ a, b, t: age }); }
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
  if (d) lifted(h, h.kind === 's1' || h.kind === 's2' || h.kind === 'ult' ? powerOf(h.kit, h.kind) * (POWER.cls[h.kit.cls] || 1) : 1, () => { const t = h.animT; while (d.hits && d.hits[h.hitN] && t >= d.hits[h.hitN].t) { const a = d.hits[h.hitN++]; strike({ ...a, x: h.x, z: h.z, yaw: h.yaw, ult: h.kind === 'ult' }); } while (d.fx && d.fx[h.fxN] && t >= d.fx[h.fxN][0]) { const q = d.fx[h.fxN++]; FX[q[1]](h, q[2] || {}); } });
  if (h.block > 0) h.block -= DT; if (h.ward > 0 && (h.wardT -= DT) <= 0) h.ward = 0;
  if (G.demo && (G.showT = (G.showT || 0) + DT) > 6 && !h.anim) { G.showT = 0; swap((G.cur + 1) % G.heroes.length); }
}

// ---------- monsters ----------
function tickFoe(f) {
  const h = hero(), K = f.kit, d = dist(f, h); f.t += DT; f.time += DT; f.jolt = null; if (f.flash > 0) f.flash -= DT; f.cool -= DT;
  if (f.state === 'spawn') { if (f.t > 0 && !f.seen) { f.seen = 1; zone({ kind: 'gate', x: f.x, z: f.z, r: f.r * 1.7 + 6, life: .7 }); } if (f.t > .5) { f.state = 'chase'; f.t = 0; f.y = 30; f.yaw = yawTo(f, h); burst(f.x, 6, f.z, 14, 110, [world.vort[4], world.vort[3], world.vort[2]]); } if (f.rig) { f.yaw = yawTo(f, h); tickRig(f); } return; }
  if (f.y > 0 || f.vy > 0) { f.vy -= 620 * DT; f.y += f.vy * DT; if (f.y <= 0) { f.y = 0; f.vy = 0; f.squash = .55; if (K.boss && f.state === 'chase') { quake(6); SFX.boom(); } } }
  f.x += f.vx * DT; f.z += f.vz * DT; f.vx *= .86; f.vz *= .86;
  const busy = G.foes.filter(q => q !== f && (q.state === 'wind' || q.state === 'act')).length;
  if (K.tick) K.tick(f, h, d, ACT); else if (K.rig) bossMind(f, h, d); else if (K.slam) golemMind(f, h, d); else if (K.shoots && f.state !== 'hurt') wispMind(f, h, d); else if (f.state === 'hurt') { if (f.t > f.hurtFor && f.y <= 0) { f.state = 'chase'; f.t = 0; f.cool = Math.max(f.cool, .35); } f.squash = mix(f.squash, 1 + Math.sin(f.t * 30) * .12, .3); f.kick = mix(f.kick, .3, .2); }
  else if (f.state === 'chase') {
    f.yaw += wrap(yawTo(f, h) - f.yaw) * .1; const want = K.range * .75, go = d > want ? 1 : d < want * .55 ? -.5 : 0, v = fwd(f.yaw), side = Math.sin(f.time * .6 + f.max + f.x * .01) * .5, cyc = (f.time * (K.jelly ? 1.7 : 2.6) * FEEL.foeSpeed) % 1, air_ = cyc < .6;
    f.hop = air_ ? Math.sin(cyc / .6 * Math.PI) * (go || K.jelly ? 8 : 2) : 0; f.squash = mix(f.squash, air_ ? 1.16 : .78, .25); f.stretch = mix(f.stretch, air_ && go ? 1.16 : .94, .3); f.kick = mix(f.kick, air_ && go ? .7 : 0, .3); if (K.jelly) { f.y = Math.max(f.y, 0); }
    if (air_) { const sp = K.speed * 1.5 * FEEL.foeSpeed * DT; f.x += (v[0] * go + v[1] * side) * sp; f.z += (v[1] * go - v[0] * side) * sp; }
    if (d < K.range && f.cool <= 0 && busy < FEEL.atOnce && !G.over) { f.state = 'wind'; f.t = 0; }
  } else if (f.state === 'wind') { const wind = K.wind * FEEL.foeWind; if (f.t < wind * .7) f.yaw += wrap(yawTo(f, h) - f.yaw) * .2; f.hop = 0; f.squash = mix(f.squash, .55 + Math.sin(f.t * 60) * .04, .2); f.stretch = mix(f.stretch, .78, .2); f.kick = mix(f.kick, 0, .3); if (f.t > wind) { f.state = 'act'; f.t = 0; f.did = 0; f.reach = clamp(d + 14, 40, K.range + 30); } }
  else if (f.state === 'act') { const D = K.jelly ? .42 : .3, v = fwd(f.yaw), q = f.t / D; f.x += v[0] * f.reach / D * DT; f.z += v[1] * f.reach / D * DT; f.hop = Math.sin(Math.min(1, q) * Math.PI) * (K.jelly ? 26 : 7); f.squash = 1.25; f.stretch = 1.35; f.kick = 1;
    if (!f.did && (K.jelly ? q > .6 : q > .1) && d < f.r + 16) { f.did = 1; hurtHero(Math.round(K.dmg * FEEL.foeDmg), f); } if (q >= 1) { f.state = 'rest'; f.t = 0; f.hop = 0; f.squash = .55; } }
  else if (f.state === 'rest') { f.squash = mix(f.squash, 1, .12); f.stretch = mix(f.stretch, 1, .15); f.kick = mix(f.kick, 0, .15); if (f.t > .6) { f.state = 'chase'; f.t = 0; f.cool = rnd(1.2, 2.6) * FEEL.foeRest; } }
  if (!f.rig) { f.py0 = f.y; }
  for (const q of G.foes) if (q !== f && q.hp > 0 && q.state !== 'spawn') { const e = dist(f, q), m = f.r + q.r; if (e < m && e > .1) { const p = (m - e) * .25 * (q.kit.boss ? 1 : f.kit.boss ? 0 : .6); f.x += (f.x - q.x) / e * p; f.z += (f.z - q.z) / e * p; } }
  if (d < f.r + 7 && d > .1 && f.state !== 'act' && h.kind !== 'dodge') { const p = (f.r + 7 - d) * .4; h.x += (h.x - f.x) / d * p; h.z += (h.z - f.z) / d * p; }
  inside(f); if (f.rig) tickRig(f);
}
// an enemy projectile; slow and bright so it can be read and dodged
function lob(f, a, v, dmg, y = 16) { const d = fwd(a); G.eshots.push({ x: f.x + d[0] * f.r, z: f.z + d[1] * f.r, y, vx: d[0] * v, vz: d[1] * v, dmg, t: 0, life: 2.4, r: 6, from: { x: f.x, z: f.z }, fx: f.pal.fx }); }
const raging = f => f.fury || f.hp < f.max / 2;
const heave = (f, a, x, z, dmg, pool) => G.eshots.push({ pool, lob: 1, x0: f.x, z0: f.z, x1: x, z1: z, x: f.x, z: f.z, y: 50, dmg, t: 0, life: .95, r: 30, from: { x: f.x, z: f.z }, fx: f.pal.fx });
function wispMind(f, h, d) {
  const K = f.kit; f.yaw += wrap(yawTo(f, h) - f.yaw) * .14; f.squash = 1;
  if (f.state === 'chase') {
    const v = fwd(f.yaw), go = d > 135 ? 1 : d < 85 ? -1 : 0, side = Math.sin(f.time * .7 + f.max) * .8, sp = K.speed * FEEL.foeSpeed * DT; f.x += (v[0] * go + v[1] * side) * sp; f.z += (v[1] * go - v[0] * side) * sp;
    if (d < K.range && f.cool <= 0 && !G.over) { f.state = 'wind'; f.t = 0; }
  } else if (f.state === 'wind') { if (f.t > K.wind * FEEL.foeWind) { f.state = 'rest'; f.t = 0; for (const o of G.lv.hp > 2 ? [-14, 0, 14] : [0]) lob(f, f.yaw + o, 125, Math.round(K.dmg * FEEL.foeDmg)); SFX.cast(); } }
  else if (f.state === 'rest' && f.t > .5) { f.state = 'chase'; f.t = 0; f.cool = rnd(1.8, 3) * FEEL.foeRest; }
}
function golemMind(f, h, d) {
  const K = f.kit, boss = K.boss, rage = raging(f), sp = boss ? FEEL.bossRage * (rage ? 1.15 : 1) : 1;
  if (f.state === 'hurt') { f.arm = 0; if (f.t > f.hurtFor) { f.state = 'chase'; f.t = 0; f.cool = Math.max(f.cool, .3); } return; }
  if (f.state === 'chase') {
    f.arm = mix(f.arm || 0, 0, .15); f.yaw += wrap(yawTo(f, h) - f.yaw) * .07; if (d > K.range * .6) { const v = fwd(f.yaw), q = K.speed * FEEL.foeSpeed * (rage && boss ? 1.5 : 1) * DT; f.x += v[0] * q; f.z += v[1] * q; }
    const busy = G.foes.some(q => q !== f && q.kit.slam && q.state === 'wind');
    if (f.cool <= 0 && !G.over && !busy && (d < K.range || boss)) { f.state = 'wind'; f.t = 0; f.did = 0; f.what = !boss || d < 95 ? 'slam' : Math.random() < .6 ? 'throw' : 'wave'; if (boss && f.what === 'slam' && Math.random() < .25) f.what = 'wave'; if (f.what === 'slam') { const v = fwd(yawTo(f, h)), l = Math.min(d, K.slam * .7); f.goal = [f.x + v[0] * l, f.z + v[1] * l]; zone({ kind: 'warn', x: f.goal[0], z: f.goal[1], r: K.slam, life: K.wind * (boss ? 1 : FEEL.foeWind) / sp }); } }
  } else if (f.state === 'wind') {
    const w = K.wind * (boss ? 1 : FEEL.foeWind) / sp; f.arm = Math.min(1, f.t / w * 1.5); if (f.goal && f.what === 'slam') f.yaw += wrap(yawTo(f, { x: f.goal[0], z: f.goal[1] }) - f.yaw) * .2; else f.yaw += wrap(yawTo(f, h) - f.yaw) * .1;
    if (f.t > w) { f.state = 'rest'; f.t = 0; f.arm = -1; quake(boss ? 7 : 3); SFX.boom(); const dmg = Math.round(K.dmg * FEEL.foeDmg);
      if (f.what === 'slam') { const [x, z] = f.goal; zone({ kind: 'ring', x, z, r0: 8, r1: K.slam + 6, th: 9, c: f.pal.fx[1], life: .35 }); zone({ kind: 'cracks', x, z, r: K.slam * .9, life: 1, seed: rnd(99) }); burst(x, 3, z, boss ? 36 : 16, boss ? 220 : 140, f.gib, { s: 3 }); if (Math.hypot(h.x - x, h.z - z) < K.slam + 5) hurtHero(dmg, f); }
      else if (f.what === 'throw') { for (let i = 0; i < (rage ? 5 : 3); i++) { const a = i * 6.283 / (rage ? 4 : 2), q = i ? 44 : 0; heave(f, 0, h.x + Math.cos(a) * q, h.z + Math.sin(a) * q, dmg); } }
      else { const n = rage ? 16 : 11, o = rnd(30); for (let i = 0; i < n; i++) lob(f, o + i * 360 / n, 105, Math.round(dmg * .7), 10); zone({ kind: 'ring', x: f.x, z: f.z, r0: 10, r1: 70, th: 8, c: f.pal.fx[1], life: .3 }); } }
  } else if (f.t > (boss ? .55 : .8)) { f.state = 'chase'; f.t = 0; f.cool = boss ? rnd(.7, 1.4) * (rage ? .6 : 1) : rnd(1.2, 2.2); }
}
function tickEshot(s) {
  s.t += DT; const h = hero(), fx = s.fx;
  if (s.lob) { const q = s.t / s.life; if (!s.seen) { s.seen = 1; zone({ kind: 'warn', x: s.x1, z: s.z1, r: s.r, life: s.life }); } s.x = mix(s.x0, s.x1, q); s.z = mix(s.z0, s.z1, q); s.y = mix(50, 0, q) + Math.sin(q * Math.PI) * 70; if (q < 1) return true; burst(s.x, 3, s.z, 16, 170, fx, { s: 3 }); zone({ kind: 'ring', x: s.x, z: s.z, r0: 5, r1: s.r + 6, th: 7, c: fx[1], life: .3 }); quake(4); SFX.boom(); if (s.pool) zone({ kind: 'pool', x: s.x, z: s.z, r: s.r, c: fx, life: 6, bite: s.pool }); if (Math.hypot(h.x - s.x, h.z - s.z) < s.r + 5) hurtHero(s.dmg, s.from); return false; }
  s.x += s.vx * DT; s.z += s.vz * DT; if (Math.random() < .35) bit(s.x, s.y, s.z, { vy: rnd(10), r: fx, life: .3, s: 2 });
  if (dist(s, h) < s.r + 7 && h.hp > 0) {
    if (h.block > 0) { hurtHero(0, s.from); const a = yawTo(s, s.from), d = fwd(a); shot({ kind: 'orb', x: s.x, z: s.z, vx: d[0] * 320, vz: d[1] * 320, yaw: a, dmg: 40, kb: 90, r: 10, life: 1, big: 1 }); return false; }
    if (h.kind === 'dodge' || h.inv > 0) { hurtHero(s.dmg, s.from); return true; } hurtHero(s.dmg, s.from); burst(s.x, s.y, s.z, 10, 130, fx); return false; }
  return s.t < s.life && Math.hypot(s.x, s.z) < ROAM + 20;
}
function bossMind(f, h, d) {
  const K = f.kit;
  if (f.state === 'hurt') { if (f.t > f.hurtFor) { f.state = 'chase'; f.t = 0; f.cool = .3; } return; }
  if (f.state === 'chase') {
    f.yaw += wrap(yawTo(f, h) - f.yaw) * .07; if (d > 52) { const v = fwd(f.yaw), s = K.speed * FEEL.bossSpeed * (raging(f) ? 1.4 : 1); f.x += v[0] * s * DT; f.z += v[1] * s * DT; }
    if (f.cool <= 0 && !G.over) { const n = K.pick ? K.pick(d, raging(f)) : d < 85 ? (Math.random() < .65 ? 'swipe' : 'leap') : Math.random() < .5 ? 'charge' : 'leap'; f.mv = K.moves[n]; f.mvName = n; play(f, f.mv, 'boss'); f.state = 'wind'; f.t = 0; f.did = 0; f.n = 0; f.sn = 0; f.goal = null; if (f.mv.warn) zone({ kind: 'warn', x: f.x, z: f.z, r: f.mv.r, life: f.mv.hits[0] / paceOf(f) }); }
    return;
  }
  if (f.anim) f.t += DT * (paceOf(f) - 1);
  const m = f.mv, t = f.t; if (t < m.wind) { f.yaw += wrap(yawTo(f, h) - f.yaw) * .1; if (m.leap && t > m.wind - .05 && !f.goal) { const l = Math.min(d, 190); const v = fwd(yawTo(f, h)); f.goal = [f.x, f.z, f.x + v[0] * l, f.z + v[1] * l]; zone({ kind: 'warn', x: f.goal[2], z: f.goal[3], r: m.r, life: (m.leap[1] - m.wind + .05) / paceOf(f) }); } }
  else if (f.state === 'wind') { f.state = 'act'; if (f.mvName !== 'leap') SFX.dash(); }
  if (m.leap && f.goal && t >= m.leap[0] && t <= m.leap[1]) { const q = (t - m.leap[0]) / (m.leap[1] - m.leap[0]); f.x = mix(f.goal[0], f.goal[2], q); f.z = mix(f.goal[1], f.goal[3], q); f.y = Math.sin(q * Math.PI) * 82; f.vy = 0; } else if (m.leap && t > m.leap[1]) f.y = 0;
  drive(f);
  while (m.shoot && f.sn < m.shoot.length && t >= m.shoot[f.sn][0]) { const [, n, sp] = m.shoot[f.sn++], a = yawTo(f, h); for (let i = 0; i < n; i++) lob(f, a + (i - (n - 1) / 2) * sp, 150, Math.round(m.dmg * .6 * FEEL.foeDmg)); SFX.cast(); }
  if (m.rain && t >= m.rain[0] && !f.sn) { f.sn = 1; for (let i = 0; i < m.rain[1]; i++) later(i * .13, () => { if (f.hp > 0) { const q = hero(), k = i % 3 ? 55 : 0; heave(f, 0, q.x + rnd(-k, k), q.z + rnd(-k, k), Math.round(m.dmg * .8 * FEEL.foeDmg)); } }); }
  while (f.n < m.hits.length && t >= m.hits[f.n]) { f.n++; if (m.fx) { spikeRing(f.x, f.z, 62, 14, 20, f.pal.fire?.[2] || ramp('#4aa35a'), .6); for (const [a, b] of [[10, 92], [6, 60]]) zone({ kind: 'ring', x: f.x, z: f.z, r0: a, r1: b, th: 10, c: K.fx[1], life: .4 }); burst(f.x, 3, f.z, 40, 220, ramps(['#e8dfce', '#b8b0ae', '#7c5148']), { s: 3 }); quake(8); SFX.boom(); }
    if (f.did && m.once) continue; const a = Math.abs(wrap(yawTo(f, h) - f.yaw)), l = dist(f, h); if (l < m.r + 6 && (a < m.arc || l < f.r + 8)) if (hurtHero(Math.round(m.dmg * FEEL.foeDmg), f)) f.did = 1; }
  if (!f.anim) { f.state = 'chase'; f.t = 0; f.cool = (raging(f) ? rnd(.5, 1.1) : rnd(1, 1.9)) * FEEL.bossRest; }
}

// ---------- projectiles ----------
function tickShot(s) {
  s.t += DT; if (s.home && s.home.hp > 0) { const a = Math.atan2(s.home.x - s.x, s.home.z - s.z), v = Math.hypot(s.vx, s.vz), c = Math.atan2(s.vx, s.vz), n = c + clamp(wrap((a - c) / D2R) * D2R, -.07, .07); s.vx = Math.sin(n) * v; s.vz = Math.cos(n) * v; }
  if (s.lob) { const q = s.t / s.life; s.x = mix(s.x0, s.x1, q); s.z = mix(s.z0, s.z1, q); s.y = 18 * (1 - q) + Math.sin(q * Math.PI) * 60; bit(s.x, s.y, s.z, { vy: 20, r: s.fx, life: .25 }); if (q < 1) return true; strike({ x: s.x, z: s.z, r: 42, arc: 180, dmg: s.dmg, kb: 170, launch: 170, big: 1, stop: .07, pow: s.pow, fx: s.fx }); burst(s.x, 4, s.z, 34, 240, s.fx, { s: 3 }); zone({ kind: 'ring', x: s.x, z: s.z, r0: 5, r1: 54, th: 9, c: s.fx[1], life: .3 }); zone({ kind: 'scorch', x: s.x, z: s.z, r: 26, c: px('#3d2440'), life: 1.6 }); quake(6); SFX.boom(); return false; }
  if (s.kind === 'orbit') {
    const h = hero(); s.x = h.x; s.z = h.z; const sp = 5.2;
    for (let i = 0; i < s.n; i++) { const a = i / s.n * 6.283 + s.t * sp, x = s.x + Math.cos(a) * s.R, z = s.z + Math.sin(a) * s.R; if (Math.random() < .2) bit(x, 14, z, { vy: 12, r: s.fx, life: .3 }); for (const f of alive()) if (Math.hypot(f.x - x, f.z - z) < 9 + f.r && G.time - (s.last.get(f) || -9) > .3) { s.last.set(f, G.time); hurtFoe(f, { dmg: s.dmg, kb: 45, stop: .02, pow: s.pow, fx: s.fx, ult: s.big }, [Math.cos(a), Math.sin(a)]); } }
    G.eshots = G.eshots.filter(q => q.lob || Math.hypot(q.x - s.x, q.z - s.z) > s.R || Math.random() > .25);
    if (s.t < s.life) return true; zone({ kind: 'ring', x: s.x, z: s.z, r0: s.R * .5, r1: s.R + 50, th: 8, c: s.fx[1], life: .35 }); strike({ x: s.x, z: s.z, r: s.R + 30, arc: 180, dmg: s.big ? 130 : 30, kb: 200, big: 1, stop: .1, pow: s.pow, fx: s.fx, ult: s.big }); quake(s.big ? 9 : 4); if (s.big) { G.flash = .1; SFX.boom(); } return false;
  }
  if (s.kind === 'field') {
    if (s.pull) for (const f of alive()) { const d = dist(f, s) || 1; if (d < s.r + 50 && !f.kit.boss) { const p = 110 * DT / d * (f.kit.heavy || 1); f.x += (s.x - f.x) * Math.min(p, .2); f.z += (s.z - f.z) * Math.min(p, .2); } }
    if ((s.tick -= DT) <= 0) { s.tick = .27; strike({ x: s.x, z: s.z, r: s.r, arc: 180, dmg: s.dmg, kb: 0, stop: .012, pow: s.pow, fx: s.fx, ult: s.big }); }
    for (let i = 0; i < (s.big ? 4 : 2); i++) { const a = rnd(6.283), q = Math.sqrt(Math.random()) * s.r; bit(s.x + Math.cos(a) * q, 1, s.z + Math.sin(a) * q, { vx: s.pull ? -Math.cos(a) * 60 : 0, vz: s.pull ? -Math.sin(a) * 60 : 0, vy: rnd(40, 120), r: s.fx, life: .5, s: 3 }); }
    if (s.t < s.life) return true; if (s.big) { strike({ x: s.x, z: s.z, r: s.r + 14, arc: 180, dmg: 150, kb: 240, launch: 200, big: 1, stop: .15, pow: s.pow, fx: s.fx, ult: 1 }); burst(s.x, 10, s.z, 70, 290, s.fx, { s: 4, life: .8 }); zone({ kind: 'ring', x: s.x, z: s.z, r0: 10, r1: 130, th: 13, c: s.fx[1], life: .45 }); G.flash = .1; quake(9); SFX.boom(); } return false;
  }
  s.x += s.vx * DT; s.z += s.vz * DT;
  if (s.kind === 'cyclone') {
    const t = alive().sort((a, b) => dist(a, s) - dist(b, s))[0]; if (t) { const d = dist(t, s) || 1; s.x += (t.x - s.x) / d * 34 * DT; s.z += (t.z - s.z) / d * 34 * DT; }
    for (const f of alive()) { const d = dist(f, s); if (d < 120 && !f.kit.boss) { const p = (d < 14 ? -60 : 130) * DT / (d || 1); f.x += (s.x - f.x) * p + (s.z - f.z) * p * .9; f.z += (s.z - f.z) * p - (s.x - f.x) * p * .9; if (d < 60 && !f.hero) { f.vy = Math.max(f.vy, 0); f.y = mix(f.y, 30 + Math.sin(s.t * 6 + f.max) * 12, .1); } } }
    if ((s.tick -= DT) <= 0) { s.tick = .2; strike({ x: s.x, z: s.z, r: s.r, arc: 180, dmg: 19, kb: 0, stop: .012, ult: 1, fx: s.fx, pow: s.pow }); quake(2); if (Math.random() < .5) SFX.wind(); }
    for (let i = 0; i < 2; i++) { const a = rnd(6.283), r = rnd(20, 70); bit(s.x + Math.cos(a) * r, rnd(4), s.z + Math.sin(a) * r, { vx: -Math.sin(a) * 160, vz: Math.cos(a) * 160, vy: rnd(40, 150), r: s.fx, life: .6 }); }
    if (s.t >= s.life) { strike({ x: s.x, z: s.z, r: 80, arc: 180, dmg: 120, kb: 260, launch: 200, big: 1, stop: .15, ult: 1, pow: s.pow, fx: s.fx }); burst(s.x, 20, s.z, 70, 280, s.fx, { s: 3, life: .8 }); zone({ kind: 'ring', x: s.x, z: s.z, r0: 10, r1: 120, th: 12, c: s.fx[1], life: .45 }); quake(8); SFX.boom(); return false; }
    return true;
  }
  if ((s.kind === 'orb' || s.kind === 'rocket' || s.kind === 'lance') && Math.random() < .6) bit(s.x, s.y + rnd(-2, 2), s.z, { vy: rnd(16), r: s.fx, life: .28, s: 2 });
  if (s.kind === 'ember') bit(s.x, s.y + rnd(-2, 2), s.z, { vy: rnd(30), r: s.fx, life: .35, s: rnd() < .5 ? 3 : 2 }); if (s.kind === 'rock') bit(s.x, s.y, s.z, { vy: rnd(20), r: ramps(['#ffe0a0', '#cfa074', '#7c5148']), life: .3 });
  if (s.kind === 'ring' && Math.random() < .3) { const a = rnd(6.283); bolt(s.x, s.y, s.z, s.x + Math.cos(a) * 34, rnd(24), s.z + Math.sin(a) * 34, s.fx, 1); }
  if (s.multi && (s.tk = (s.tk || 0) - DT) <= 0) { s.tk = s.multi; s.seen.clear(); }
  const n = strike({ x: s.x, z: s.z, r: s.r, arc: 180, dmg: s.dmg, kb: s.kb, seen: s.seen, yaw: Math.atan2(s.vx, s.vz) / D2R, fx: s.fx, pow: s.pow, big: s.big, stop: s.multi ? .02 : s.small && !s.big ? .022 : undefined });
  if (n && s.multi) { s.vx *= .55; s.vz *= .55; }
  if ((n && !s.pierce && !s.multi) || s.t > s.life || Math.hypot(s.x, s.z) > ROAM + 30) { if (s.kind !== 'cres') { burst(s.x, s.y, s.z, s.small ? 5 : s.boom ? 34 : 12, s.boom ? 220 : 130, s.fx, { s: s.small ? 2 : 3 }); if (!s.small || s.boom) zone({ kind: 'ring', x: s.x, z: s.z, r0: 4, r1: s.boom ? 54 : 26, th: 6, c: s.fx[1], life: .28 }); if (s.boom) { strike({ x: s.x, z: s.z, r: 46, arc: 180, dmg: s.small ? 9 : 24, kb: 120, seen: s.seen, pow: s.pow, fx: s.fx }); quake(s.small ? 2.5 : 6); SFX.boom(); } } return false; }
  return true;
}

// what makes a run more than plain waves: holding out against a clock, and the harder boss trials
function twists(run) {
  if (G.over || G.won) return; G.spawnT -= DT;
  if (run.hold) {
    if (G.clock >= run.hold) { for (const f of G.foes) { burst(f.x, 12, f.z, 18, 150, f.gib, { s: 3 }); f.hp = 0; } G.eshots = []; G.won = 1; say('Trụ vững', 1.2); later(1.1, () => finish(true)); return; }
    if (!G.wave) { if (G.clock > .8) { nextWave(); G.spawnT = 3; } } else if (G.spawnT <= 0 && G.foes.length < run.cap) { const l = run.waves[0], [t, , , a] = l[Math.random() * l.length | 0], r = rnd(6.283); G.spawnT = 1; if (t !== 'golem' || !G.foes.some(f => f.type === t)) makeFoe(t, Math.cos(r) * 150, Math.sin(r) * 150, 0, a); }
  }
  const boss = run.tier && G.foes.find(f => f.kit.boss && f.state !== 'spawn'); if (!boss || G.spawnT > 0) return;
  if (run.tier === 1) { G.spawnT = 13; if (G.foes.length < 4) run.adds.forEach((t, i) => { const r = rnd(6.283); makeFoe(t, Math.cos(r) * 150, Math.sin(r) * 150, i * .2); }); }
  else { G.spawnT = 5.5; for (let i = 0; i < 4; i++) later(i * .22, () => { if (boss.hp > 0) heave(boss, 0, hero().x + (i ? rnd(-80, 80) : 0), hero().z + (i ? rnd(-80, 80) : 0), Math.round(boss.kit.dmg * .6 * FEEL.foeDmg)); }); }
}

function tick() {
  G.time += DT; G.comboT -= DT; if (G.comboT <= 0) G.combo = 0;
  for (const h of G.heroes) if (h !== hero()) { for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - DT); }
  if (!G.demo && !G.over && !G.won) G.clock += DT;
  if (G.sq) { face2face(); tickHero(hero()); face2face(); as(1, () => { for (const h of G.heroes) if (h !== hero()) for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - DT); if (hero().hp > 0 && !G.over) tickHero(hero()); }); face2face(); }
  else { tickHero(hero()); for (const f of [...G.foes]) if (f.hp > 0) tickFoe(f); G.foes = G.foes.filter(f => f.hp > 0); if (G.run && !G.demo) twists(G.run); }
  { const l = G.shots; G.shots = []; const k = l.filter(s => as(s.side || 0, () => tickShot(s))); G.shots = k.concat(G.shots); } { const l = G.eshots; G.eshots = []; const k = l.filter(tickEshot); G.eshots = G.over ? [] : k.concat(G.eshots); }
  const due = G.later; G.later = []; for (const l of due) if ((l.t -= DT) <= 0) l.f(); else G.later.push(l);
  for (const b of G.bits) { b.t += DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; b.vy -= b.g * DT; b.vx *= b.drag; b.vz *= b.drag; if (b.y < 0) { b.y = 0; b.vy *= -.35; } } G.bits = G.bits.filter(b => b.t < b.life);
  for (const k of ['zones', 'solids']) { for (const z of G[k]) { z.t += DT; if (z.bite && !G.over && z.t > .3 && G.time > (z.next || 0) && Math.hypot(hero().x - z.x, hero().z - z.z) < z.r) { z.next = G.time + .8; hurtHero(z.bite, z); } } G[k] = G[k].filter(z => z.t < z.life); }
  for (const r of G.ribbons) { for (const p of r.p) p.t += DT; r.p = r.p.filter(p => p.t < .17); } G.ribbons = G.ribbons.filter(r => r.p.length);
  for (const n of G.nums) n.t += DT; G.nums = G.nums.filter(n => n.t < .8); for (const q of G.ghosts) q.t += DT; G.ghosts = G.ghosts.filter(q => q.t < .28);
  if (Math.random() < (world.id === 'forest' ? .12 : .35)) bit(hero().x + rnd(-220, 220), rnd(10, 50), hero().z + rnd(-200, 200), { vx: world.wind[0] * rnd(.6, 1.4), vy: world.wind[1] * rnd(.6, 1.4), r: world.air, life: rnd(1.5, 3), s: world.id === 'forest' ? 1 : 2, drag: 1 });
  if (!G.sq && !G.run?.hold && !G.foes.length && !G.over && !G.won) {
    if (G.wave > G.paid) { G.paid = G.wave; waveCleared(); G.eshots = []; }
    if ((G.next -= DT) <= 0) { G.next = 1.4; if (!G.demo && G.run.waves && G.wave >= G.run.waves.length) { G.won = 1; say('Qua màn', 1.2); later(1.1, () => finish(true)); } else nextWave(); }
  }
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
    case 'lane': { const v = fwd(z.yaw), at = (l, s) => [sx(z.x + v[0] * l + v[1] * z.w * s), sy(0, z.z + v[1] * l - v[0] * z.w * s)], red = [px('#ff5a4d')]; for (const [l, b] of [[z.len, .85], [z.len * q, .5]]) { const [A, B, D, E_] = [at(0, -1), at(l, -1), at(l, 1), at(0, 1)]; low.tri([...A, b], [...B, b], [...D, b], red); low.tri([...A, b], [...D, b], [...E_, b], red); } for (const s of [-1, 1]) low.line(...at(0, s), ...at(z.len, s), 1, red[0]); break; }
    case 'pool': { const o = z.r * Math.min(1, q * 8, (1 - q) * 5); low.ring(X, Y, o, o, z.c[2], .35); low.ring(X, Y, o, 2, z.c[1]); low.ring(X, Y, o * (z.t * .8 % 1), 2, z.c[0], .3); break; }
    case 'mark': L.ring(X, Y, z.r * Math.min(1, q * 5), 2, z.c); L.ring(X, Y, z.r * (1 - q), 2, z.c); break;
    case 'gate': { const o = Math.sin(q * Math.PI) ** .5 * z.r; low.ring(X, Y, o, o, world.vort[1]); low.ring(X, Y, o * .8, o * .3, world.vort[2], .3); low.ring(X, Y, o, 2, world.vort[4]); break; }
    case 'beam': { const a = [sx(z.x), sy(16, z.z)], b = [sx(z.x1), sy(16, z.z1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = z.w * Math.min(1, q * 8, (1 - q) * 6) * (.85 + .15 * Math.sin(z.t * 60)), nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w; for (const s of [-1, 1]) { top.tri([a[0], a[1], 0], [b[0], b[1], 0], [b[0] + nx * s, b[1] + ny * s, .98], z.r); top.tri([a[0], a[1], 0], [b[0] + nx * s, b[1] + ny * s, .98], [a[0] + nx * s, a[1] + ny * s, .98], z.r); } top.disc(...a, w * .8 | 0, z.r); top.disc(...b, w * 1.1 | 0, z.r); break; }
    case 'drop': { const e = 1 - q, x = X + 26 * e | 0, y = Y - 150 * e | 0; if (z.what === 'rock') { top.disc(x, y, 8, z.r); top.tri([x - 6, y, .4], [x + 6, y, .4], [x + 14, y - 34, 1], z.r); } else if (z.what === 'arrow') { top.line(x, y, x + 4, y - 22, 1, z.r[1]); top.line(x, y, x + 1, y - 6, 3, z.r[0]); } else if (z.what === 'blade') { top.line(x, y, x + 5, y - 30, 3, z.r[1]); top.line(x, y, x + 5, y - 30, 1, z.r[0]); top.line(x - 1, y - 24, x + 10, y - 22, 2, z.r[3]); } else if (z.what === 'shard') { top.tri([x, y, 0], [x - 5, y - 20, .5], [x + 7, y - 22, .8], z.r); } else { top.disc(x, y, 5, z.r); top.line(x, y, x + 10, y - 40, 2, z.r[2]); } low.ring(X, Y, 14 * q + 3, 2, z.r[2]); break; }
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
  else if (s.kind === 'orb') { top.disc(X, Y, s.big ? 7 : 5, f); }
  else if (s.kind === 'arrow' || s.kind === 'bullet' || s.kind === 'lance' || s.kind === 'rocket') { const a = Math.atan2(s.vx, s.vz), l = { arrow: 15, bullet: 9, lance: 40, rocket: 9 }[s.kind], x1 = X - Math.sin(a) * l, y1 = Y - Math.cos(a) * l * S, w = s.kind === 'lance' ? 5 : s.kind === 'rocket' ? 5 : s.big ? 3 : 2; if (s.kind === 'lance') top.line(X, Y, x1, y1, 9, f[2]); top.line(X, Y, x1, y1, w, f[1]); top.line(X, Y, mix(X, x1, .5), mix(Y, y1, .5), Math.max(1, w - 1), f[0]); if (s.kind === 'arrow') top.line(X, Y, mix(X, x1, .2), mix(Y, y1, .2), 3, f[0]); }
  else if (s.kind === 'blade') { const a = s.t * 26; for (const o of [0, 1.571]) top.line(X - Math.cos(a + o) * 7, Y - Math.sin(a + o) * 6, X + Math.cos(a + o) * 7, Y + Math.sin(a + o) * 6, 2, f[o ? 2 : 1]); top.disc(X, Y, 2, f); }
  else if (s.kind === 'bomb') { top.disc(X, Y, 7, [px('#6a6480'), px('#3a3450'), px('#1a1530')]); top.rect(X + 2, Y - 10, 3, 3, f[(s.t * 30 | 0) % 2]); }
  else if (s.kind === 'orbit') for (let i = 0; i < s.n; i++) { const a = i / s.n * 6.283 + s.t * 5.2, R1 = s.R * Math.min(1, s.t * 5), x = sx(s.x + Math.cos(a) * R1), y = sy(15, s.z + Math.sin(a) * R1); if (s.blade) { const X1 = Math.cos(a + .3), Y1 = Math.sin(a + .3) * S; top.line(x - X1 * 4, y - Y1 * 4, x + X1 * 15, y + Y1 * 15, 4, f[3]); top.line(x - X1 * 4, y - Y1 * 4, x + X1 * 15, y + Y1 * 15, 2, f[0]); } else top.disc(x, y, 6, f); }
  else if (s.kind === 'field') { const o = Math.min(1, s.t * 5, (s.life - s.t) * 5), y0 = sy(0, s.z), R1 = s.r * o; low.ring(X, y0, R1, R1, f[3], .5); low.ring(X, y0, R1, 3, f[1]); low.ring(X, y0, R1 * ((s.pull ? 1 - s.t * 1.4 % 1 : s.t * 1.4 % 1)), 3, f[2], .2); const n = s.big ? 5 : 3; for (let k = 0; k < n; k++) for (let j = 0; j < 22; j++) { const q = j / 22, a = k / n * 6.283 + q * 2.6 + s.t * (s.pull ? 5 : 2.4), d = R1 * (1 - q); top.rect(X + Math.cos(a) * d, y0 + Math.sin(a) * d * S - 2 - q * (s.pull ? 12 : 4), 3, 3, f[q > .7 ? 0 : q > .35 ? 1 : 2]); } }
  else if (s.kind === 'ring') { for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + s.t * 9, r = 15 + Math.sin(i * 3 + s.t * 40) * 2; top.rect(X + Math.cos(a) * r, Y + Math.sin(a) * r * .8, 3, 3, f[i % 4 ? 2 : 3]); top.rect(X + Math.cos(a) * r * .9, Y + Math.sin(a) * r * .72, 2, 2, f[i % 3 ? 1 : 0]); } top.disc(X, Y, 4, f); }
  else if (s.kind === 'cres') { const a = s.yaw * D2R, q = s.t / s.life; let l; for (let i = -10; i <= 10; i++) { const u = i / 10 * 1.35, ox = Math.sin(a + u) * 26, oz = Math.cos(a + u) * 26, th = 13 * Math.cos(i / 10 * 1.57), ix = Math.sin(a) * -th + ox, iz = Math.cos(a) * -th + oz, b = [Math.sin(a) * 12, Math.cos(a) * 12], p = [sx(s.x + ox - b[0]), sy(16, s.z + oz - b[1]), q * .5], n = [sx(s.x + ix - b[0]), sy(16, s.z + iz - b[1]), .75 + q * .4]; if (l) { top.tri(l[0], p, n, f); top.tri(l[0], n, l[1], f); } l = [p, n]; } }
  else if (s.kind === 'cyclone') { const o = Math.min(1, s.t * 4) * Math.min(1, (s.life - s.t) * 6); for (let y = 0; y < 92; y += 1) { const r = (9 + y * .42 + Math.sin(y * .13 + s.t * 8) * 4) * o, cx = sx(s.x + Math.sin(y * .06 + s.t * 5) * 7), cy = sy(y, s.z), n = r * 2.2 | 0; for (let i = 0; i < n; i++) { const a = i / n * 6.283, band = Math.sin(a * 2 + y * .22 - s.t * 22); if (band < .15) continue; const back = Math.sin(a) < 0; if (back && band < .7) continue; top.pt(cx + Math.cos(a) * r, cy + Math.sin(a) * r * S, f[clamp((1 - band) * 4 + (Math.cos(a) > .3 ? 1 : 0) + (back ? 1 : 0) | 0, 0, 4)]); } } }
}
function drawEshot(s) { const X = sx(s.x), Y = sy(s.y, s.z), n = s.lob ? 11 : 7; top.disc(X, Y, n + 2, [px('#1a1530')]); top.disc(X, Y, n, [s.fx[0], s.fx[1], s.fx[2], px('#ff4338')]); }
function drawAura(h) { const X = sx(h.x), Y = sy(16, h.z), f = h.kit.fx; if (h.block > 0) { const v = fwd(h.yaw); for (let i = -7; i <= 7; i++) { const a = h.yaw * D2R + i * .13; top.rect(sx(h.x + Math.sin(a) * 25) - 1, sy(8, h.z + Math.cos(a) * 25) - 14, 3, 20, f[Math.abs(i) > 5 ? 2 : 1 - (i & 1)]); } } else if (h.ward > 0) for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283; top.rect(X + Math.cos(a) * 21, Y - 6 + Math.sin(a) * 25, 2, 2, f[(i + (h.time * 14 | 0)) % 9 < 3 ? 0 : 2]); } }
function draw() {
  const h = hero(), sh = G.shake; G.cx = Math.round(G.cam[0] - vw / 2 + (sh ? rnd(-sh, sh) : 0)); G.cy = Math.round(G.cam[1] - vh / 2 + (sh ? rnd(-sh, sh) : 0));
  g.fillStyle = world.back; g.fillRect(0, 0, vw, vh); g.drawImage(world.ground, -GX - G.cx, -GY - G.cy);
  for (const z of G.zones) if (!z.up) drawZone(z); low.flush();
  for (const p of world.props) if (Math.abs(p.x - G.cam[0]) < vw) shadow(p.x + 3, p.z + 2, p.sh, .3);
  const list = [];
  for (const p of world.props) { const X = sx(p.x) - OX, Y = sy(0, p.z) - OY; if (X < vw && X > -RW && Y < vh && Y > -RH) list.push([p.z, () => { const c = p.frames ? p.frames[(performance.now() / 90 | 0) % 8] : p.cv, hide = p.z > h.z && p.z < h.z + 130 && Math.abs(p.x - h.x) < 34 && !p.frames; g.globalAlpha = hide ? .45 : 1; g.drawImage(c, X, Y); g.globalAlpha = 1; }]); }
  const sprite = (e, k) => { const j = G.stop > 0 && e.jolt && !calm ? ((performance.now() / 28 | 0) % 2 ? 3 : -1) : 0; paint(e, k); g.drawImage(R.end(e.flash > 0 ? 0xffffffff : 0), sx(e.x + (j ? e.jolt[0] * j : 0)) - OX, sy(e.y + (e.hop && e.kit.jelly ? e.hop : 0), e.z) - OY); };
  if (h.hp > 0 && h.J) { shadow(h.x, h.z, 10); list.push([h.z, () => { if (h.inv > 0 && !h.anim && (h.inv * 24 | 0) % 2 && h.flash <= 0) return; sprite(h); }]); }
  if (G.sq) for (const [e, c] of [[h, '#7be08a'], [G.foes[0], '#ff5a4d']]) if (e?.hp > 0) low.ring(sx(e.x), sy(0, e.z), 15, 2, px(c)); if (G.sq) low.flush();
  for (const f of G.foes) if (f.state !== 'spawn' && f.hp > 0) { shadow(f.x, f.z, f.r * (1 - clamp(f.y / 160, 0, .5)) + 1); list.push([f.z, () => { sprite(f); if (f.hero) return; if (f.hp < f.max && !f.kit.boss && !f.buried) { const X = sx(f.x) - 9, Y = sy(f.y + f.hop + (f.kit.tall || (f.type === 'golem' ? 40 : 34)), f.z); top.rect(X - 1, Y - 1, 20, 4, px('#1a1530')); top.rect(X, Y, Math.ceil(18 * f.hp / f.max), 2, px('#ff6a5a')); } if (f.state === 'wind' && !f.rig) { const Y = sy(f.y + (f.kit.boss ? 74 : f.type === 'golem' ? 54 : 44), f.z); top.rect(sx(f.x) - 1, Y, 3, 6, px('#ff5a4d')); top.rect(sx(f.x) - 1, Y + 8, 3, 2, px('#ff5a4d')); } }]); }
  for (const q of G.ghosts) list.push([q.z - 2, () => { g.globalAlpha = .5 * (1 - q.t / .28); g.drawImage(q.c, sx(q.x) - OX, sy(q.y, q.z) - OY); g.globalAlpha = 1; }]);
  for (const s of G.solids) if (s.t > 0) list.push([s.z, () => { R.begin(1); s.draw(s.t); g.drawImage(R.end(), sx(s.x) - OX, sy(s.y || 0, s.z) - OY); }]);
  for (const s of G.shots) if (s.kind === 'rock') { shadow(s.x, s.z, 9); list.push([s.z, () => { R.begin(1); rock(s.t * 900, 11); g.drawImage(R.end(), sx(s.x) - OX, sy(s.y, s.z) - OY); }]); }
  list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const r of G.ribbons) for (let i = 1; i < r.p.length; i++) { const p = r.p[i - 1], q = r.p[i], P = (v, t) => [v[0] - G.cx, v[2] * S - v[1] * C - G.cy, t], a = p.t / .17, b = q.t / .17; const A = P(p.b, a * .95), B = P(q.b, b * .95), D = P(q.a, .62 + b * .7), E_ = P(p.a, .62 + a * .7); top.tri(A, B, D, r.r); top.tri(A, D, E_, r.r); }
  for (const s of G.shots) { if (s.side && s.kind !== 'orbit' && s.kind !== 'field' && s.kind !== 'cyclone') top.ring(sx(s.x), sy(s.y, s.z), 10, 2, px('#ff4338')); drawShot(s); } for (const s of G.eshots) { shadow(s.x, s.z, 5, .3); drawEshot(s); } if (h.hp > 0) drawAura(h); if (G.sq && G.foes[0]?.hp > 0) drawAura(G.foes[0]);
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
  if (G.side) return; if (G.run) purse();
  const h = hero(); document.querySelectorAll('#party button').forEach((b, i) => { const q = G.heroes[i], bar = b.querySelector('.bar'); bar.firstChild.style.transform = `scaleX(${q.hp / q.max})`; bar.classList.toggle('low', q.hp < q.max * .3); b.classList.toggle('on', i === G.cur); b.classList.toggle('out', q.hp <= 0); });
  if (all) { document.documentElement.style.setProperty('--hue', h.kit.hue); for (const k of ['s1', 's2', 'ult']) $(`#${k} span`).textContent = h.kit[k].name; }
  for (const k of ['s1', 's2']) $(`#${k} i`).style.transform = `scaleY(${h.cd[k] / cdOf(h.kit, k)})`; $('#ult i').style.transform = `scaleY(${1 - h.ult / 100})`; $('#ult').classList.toggle('ready', h.ult >= 100);
  const b = G.sq ? G.foes[0] : G.foes.find(f => f.kit.boss); $('#boss').hidden = !b; if (b) { const t = G.sq ? `${b.kit.name} · còn ${G.sq[1].heroes.filter(q => q.hp > 0).length}/${G.sq[1].heroes.length}` : b.title || b.kit.name; if ($('#boss span').textContent !== t) $('#boss span').textContent = t; $('#boss i').style.transform = `scaleX(${Math.max(0, b.hp / b.max)})`; }
  const c = $('#combo'); if (c) c.textContent = G.combo > 2 ? `${G.combo} đòn liên tiếp` : '';
}
const BARS = ['#skills', '#party', '#wave', '#tools'];
const HOME = $('#home');
function attract() { G.run = null; G.sq = null; G.side = 0; for (const q of [...BARS, '#boss', '#pause']) $(q).hidden = true; $('#say').classList.remove('on'); reset(true); }
function begin(run) { audio(); ac?.resume?.(); UI.hide(); G.run = { earned: 0, joined: [], ...run }; enter(run.theme || META.endlessWave(run.from).theme); setLevel(run.level || 1); if (run.tough) G.lv.hp *= run.tough; if (run.duel) G.lv = { hp: 1, dmg: 1 }; for (const q of BARS) $(q).hidden = false; for (const k in keys) delete keys[k]; document.activeElement?.blur?.(); reset(false); }
function pause(on = !G.paused) { if (G.demo || G.over || G.won) return; G.paused = on; $('#pause').hidden = !on; if (on) $('#resume').focus(); else for (const k in keys) delete keys[k]; }
$('#stop').onclick = () => pause(true); $('#resume').onclick = () => pause(false); $('#quit').onclick = () => { const run = G.run; $('#pause').hidden = true; attract(); run.mode === 'endless' && run.earned ? UI.result({ run, win: false, quit: true, gold: run.earned, joined: run.joined }) : UI.home(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
$('#mute').onclick = e => { muted = !muted; e.target.textContent = muted ? 'Bật tiếng' : 'Tắt tiếng'; e.target.setAttribute('aria-pressed', muted); e.target.blur(); };
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

// ---------- loop ----------
let last = 0, acc = 0, frame = 0;
G.step = dt => {
  if (G.paused) return; acc += Math.min(.05, dt); while (acc >= DT) { acc -= DT;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - DT * 22); if (G.flash > 0) G.flash -= DT;
    if (G.cut > 0) { G.cut -= DT; if (!G.demo) continue; } if (G.stop > 0) { G.stop -= DT; for (const f of G.foes) if (f.flash > 0) f.flash -= DT; continue; } // white only for the first frames of the freeze
    if (G.slow > 0) { G.slow -= DT; if ((frame++ & 3) !== 0) continue; }
    tick();
  }
  const h = hero(), v = fwd(h.yaw), f = aim({ ...h, steer: 0 }, 200), tx = f ? mix(h.x, f.x, .25) : h.x + v[0] * 14, tz = (f ? mix(h.z, f.z, .25) : h.z + v[1] * 14) * S - 14 + (G.demo ? (vw > vh && !HOME.hidden ? 8 : 34) : 0);
  G.cam[0] = mix(G.cam[0], clamp(tx, -GX + vw / 2, GX - vw / 2), .08); G.cam[1] = mix(G.cam[1], clamp(tz, -GY + vh / 2, GY - vh / 2), .08);
};
// the next frame is booked first, so one bad frame can never stop the game
function loop(t) { requestAnimationFrame(loop); G.step((t - last) / 1000 || 0); last = t; draw(); if (!G.demo) hud(); else UI.frame(); }
// an ad is on screen: everything stands still and is silent
G.rest = on => { G.paused = on; try { if (on) ac?.suspend(); else ac?.resume(); } catch { } }; G.muted = () => muted; G.cheer = () => { const d = G.demo; G.demo = false; SFX.coin(); G.demo = d; };
// what monsters in beasts.js may use
const ACT = { G, DT, FEEL, SFX, ROAM, fwd, yawTo, dist, hero, alive, zone, burst, bit, quake, lob, heave, hurtHero, strike, later, makeFoe, bolt, world: () => world };
Object.assign(G, { draw, begin, swap, paint, tickRig, play, bust, rigged, enter, attract, pause, press: k => { hero().buf = { k, t: G.time }; } });
enter(META.stage(Math.min(META.STAGES, META.s.stage + 1)).theme); attract();
G.launch = () => requestAnimationFrame(loop); // ui.js starts it once the menus exist
}
