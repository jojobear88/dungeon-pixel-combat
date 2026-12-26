// Monsters with a mind of their own: each brings its drawing and tick(f, hero, distance, A), where A is what game.js
// lends them (ACT). Then the two late bosses and the colours of the two late regions.
{
const { FOES, K, M, red, ink, shine } = CAST;
const P_ = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'vein' || k === 'fx' ? ramps(v) : k === 'fire' ? v.map(ramp) : ramp(v)]));
Object.assign(CAST.PALS, {
  swamp: P_({ slime: '#a8c83f', slime2: '#c05a9a', fur: '#5a6a3a', petal: '#e07a5a', belly: '#c8c080', stone: '#7a8468', moss: '#5a8a3a', core: '#d8f04f', scale: '#5f8f4a', scaleD: '#34583a', bellyG: '#d8d08a', vein: ['#7a9a2a', '#b8d83f', '#e0f07a', '#fbffd0'], fire: ['#fbffd0', '#e0f07a', '#a8d03f', '#5f9a34', '#2f5a34'], fx: ['#fbffd0', '#e0f07a', '#a8d03f', '#5f9a34', '#2f5a34'] }),
  sky: P_({ slime: '#8fd8f8', slime2: '#f8c86a', fur: '#e8ecfa', petal: '#f6b84a', belly: '#c8b8d8', stone: '#b8c0dc', moss: '#f0d88a', core: '#ffe98a', scale: '#8fa8dc', scaleD: '#5a6cae', bellyG: '#f4eed8', vein: ['#f0a83a', '#ffd45e', '#fff0a8', '#ffffff'], fire: ['#ffffff', '#fff6c0', '#ffd45e', '#e89a3a', '#6a5aa8'], fx: ['#ffffff', '#fff6c0', '#ffd45e', '#7ab8f0', '#4a5cae'] }),
});
const pal = e => e.P ||= { ...M, ...CAST.PALS.forest, ...e.pal };
const body = e => { const B = rotY(e.yaw), y = (e.hop || 0); return [B, (a, b, c) => add([0, y, 0], app(B, [a, b, c]))]; };
const eyes = (e, B, f, x, y, z, calm = ['kr', 'rr']) => { for (const s of [-1, 1]) if (app(B, [s * .5, 0, 1])[2] > .1) R.stamp(f(s * x, y, z), e.state === 'wind' ? ['yr', 'rr'] : calm, { ...red, w: shine, n: ink }, 5); };
const hit = (f, A, k = 1) => Math.round(f.kit.dmg * A.FEEL.foeDmg * k);

// ---------- shared moves ----------
// true while the monster is reeling from a blow
function reeling(f) {
  if (f.state !== 'hurt') return false;
  if (f.t > f.hurtFor && f.y <= 0) { f.state = 'chase'; f.t = 0; f.cool = Math.max(f.cool, .3); }
  return true;
}
const face = (f, h, A, k = .1) => { f.yaw += wrap(A.yawTo(f, h) - f.yaw) * k; };
const step = (f, A, v) => { const d = A.fwd(f.yaw); f.x += d[0] * v * A.DT; f.z += d[1] * v * A.DT; };
const trot = (f, on, sp = 9) => { f.kick = on ? Math.sin(f.time * sp) : mix(f.kick, 0, .2); f.hop = on ? Math.abs(Math.sin(f.time * sp)) * 2 : 0; };
const ready = (f, A) => f.cool <= 0 && !A.G.over && A.G.foes.filter(q => q !== f && (q.state === 'wind' || q.state === 'act')).length < A.FEEL.atOnce;
const to = (f, s) => { f.state = s; f.t = 0; f.did = 0; };
const rest = (f, a, b) => { to(f, 'chase'); f.cool = rnd(a, b) * .6; };

// ---------- charger: paws the ground, runs a straight line, and stuns itself on anything solid ----------
FOES.boar = { name: 'Lợn lòi', hp: 150, r: 12, speed: 58, dmg: 22, range: 185, wind: .8, tint: 'fur', tall: 36,
  soak: f => f.state === 'dizzy' ? 1.6 : 1,
  tick(f, h, d, A) {
    if (reeling(f)) return;
    if (f.state === 'chase') { face(f, h, A, .08); const on = d > 95; trot(f, on || d < 60); if (on) step(f, A, this.speed * A.FEEL.foeSpeed); else if (d < 60) step(f, A, -this.speed * .7); if (d < this.range && ready(f, A)) { to(f, 'wind'); f.yaw = A.yawTo(f, h); A.zone({ kind: 'lane', x: f.x, z: f.z, yaw: f.yaw, len: 230, w: f.r + 4, life: this.wind * A.FEEL.foeWind }); } }
    else if (f.state === 'wind') { f.kick = Math.sin(f.t * 30); if (Math.random() < .3) A.bit(f.x, 1, f.z, { vx: rnd(-40, 40), vy: 40, vz: rnd(-40, 40), g: 200, r: f.pal.fx, life: .3 }); if (f.t > this.wind * A.FEEL.foeWind) { to(f, 'act'); A.SFX.dash(); } }
    else if (f.state === 'act') {
      trot(f, 1, 26); step(f, A, 330); if (Math.random() < .5) A.bit(f.x, 2, f.z, { vy: 30, g: 120, r: f.pal.fx, life: .35, s: 3 });
      if (!f.did && d < f.r + 13) { f.did = 1; A.hurtHero(hit(f, A), f); }
      if (Math.hypot(f.x, f.z) > A.ROAM - f.r - 3 || A.world().pillars.some(p => Math.hypot(p.x - f.x, p.z - f.z) < 16 + f.r)) { to(f, 'dizzy'); A.quake(5); A.SFX.boom(); A.burst(f.x, 14, f.z, 18, 160, f.gib, { s: 3 }); }
      else if (f.t > .68) rest(f, 1.4, 2.6);
    } else if (f.state === 'dizzy') { trot(f, 0); f.hop = 0; if (f.t > 1.8) rest(f, .8, 1.6); }
  },
  draw(e) {
    const P = pal(e), [B, f] = body(e), low = e.state === 'wind' || e.state === 'act' ? -3 : 0, w = e.kick || 0, mane = q => q[1] > .55 ? P.petal : P.fur;
    for (const [s, z] of [[-1, 5], [1, 5], [-1, -6], [1, -6]]) R.limb(f(s * 5, 7, z), f(s * 5.4, 1.2, z + s * w * 3 * Math.sign(z)), 2.4, 1.8, P.fur, 1);
    R.ell(f(0, 10, -2), B, [8.4, 7.6, 11], mane, 2); R.ell(f(0, 12, 5), B, [7, 7, 7], mane, 3);
    R.ell(f(0, 10 + low, 12), B, [5.6, 5.4, 6], P.fur, 4); R.ell(f(0, 8.6 + low, 17), B, [3.2, 2.7, 2.6], P.belly, 5);
    for (const s of [-1, 1]) { R.path([f(s * 3.2, 7 + low, 15), f(s * 6, 8 + low, 18), f(s * 5.8, 12.5 + low, 19)], 1.5, .4, ramp('#f3ead8'), 6); R.limb(f(s * 4, 15 + low, 9), f(s * 6, 19 + low, 8), 1.8, .6, P.petal, 6); }
    R.limb(f(0, 12, -12), f(2, 15, -15), 1, .6, P.petal, 6); eyes(e, B, f, 3.4, 12.4 + low, 16);
    if (e.state === 'dizzy') for (let i = 0; i < 3; i++) { const a = e.time * 6 + i * 2.1; R.ball(f(Math.cos(a) * 9, 24, 8 + Math.sin(a) * 6), 1.7, ramp('#ffd45e'), 9); }
  } };

// ---------- burrower: hunts from below, out of reach, then bursts up and has to catch its breath ----------
FOES.mole = { name: 'Chuột chũi', hp: 130, r: 10, speed: 96, dmg: 22, range: 30, wind: .75, tint: 'fur', tall: 34,
  tick(f, h, d, A) {
    f.buried = f.state === 'chase' || f.state === 'wind'; if (reeling(f)) return; f.hop = 0;
    if (f.state === 'chase') {
      face(f, h, A, .15); if (d > 8) step(f, A, this.speed * A.FEEL.foeSpeed); if (Math.random() < .5) A.bit(f.x + rnd(-6, 6), 1, f.z + rnd(-4, 4), { vy: rnd(30, 70), g: 260, r: f.gib, life: .35, s: 3 });
      if ((d < 16 || f.t > 4) && f.t > .7 && ready(f, A)) { to(f, 'wind'); A.zone({ kind: 'warn', x: f.x, z: f.z, r: 34, life: this.wind * A.FEEL.foeWind }); }
    } else if (f.state === 'wind') { if (f.t > this.wind * A.FEEL.foeWind) { to(f, 'act'); f.buried = false; f.vy = 190; f.y = 1; A.zone({ kind: 'cracks', x: f.x, z: f.z, r: 34, life: 1, seed: rnd(99) }); A.burst(f.x, 3, f.z, 24, 190, f.gib, { s: 3 }); A.quake(4); A.SFX.boom(); if (d < 36) A.hurtHero(hit(f, A), f); } }
    else if (f.state === 'act') { face(f, h, A, .05); f.kick = Math.sin(f.t * 12); if (f.t > 2.6) { f.cool = 0; to(f, 'chase'); A.burst(f.x, 3, f.z, 14, 110, f.gib, { s: 3 }); } }
  },
  draw(e) {
    const P = pal(e), [B, f] = body(e);
    if (e.buried) { const s = e.state === 'wind' ? 1.25 + Math.sin(e.time * 50) * .12 : 1; for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.yaw; R.ell([Math.cos(a) * 6 * s, 1, Math.sin(a) * 5 * s], B, [4.6 * s, (3 + i % 2) * s, 4.2 * s], i % 2 ? P.stone : P.belly, 1 + i % 2); } R.ell([0, 2, 0], B, [6 * s, 5 * s, 6 * s], P.stone, 4); return; }
    R.ell(f(0, 9, 0), B, [8, 9, 7.4], P.fur, 1); R.ell(f(0, 7, 3.4), B, [5.6, 6.4, 5], P.belly, 2); R.ell(f(0, 17, 1.6), B, [6.4, 5.6, 6.4], P.fur, 3);
    R.limb(f(0, 16.4, 6), f(0, 16.8, 11), 2.6, 1.2, P.belly, 4); R.ball(f(0, 17, 12), 1.7, ramp('#f2789a'), 5);
    for (const s of [-1, 1]) { const u = (e.kick || 0) * s * 3; R.limb(f(s * 7, 11, 1), f(s * 11, 8 + u, 6), 2.8, 3, P.fur, 6); for (const c of [-1, 0, 1]) R.limb(f(s * 11 + c * 1.8, 8 + u, 7), f(s * 11.4 + c * 2.4, 6.4 + u, 12), 1.1, .4, ramp('#f3ead8'), 7); R.ell(f(s * 3.6, 1.6, 3), B, [3, 1.8, 4], P.belly, 6); }
    for (const s of [-1, 1]) R.limb(f(s * 1.6, 19.4, 6.6), f(s * 4.6, 19.8, 5.6), 1.5, 1.5, K.dark, 8);
  } };

// ---------- shield bearer: blows from the front glance off, so step round it or break its guard with a heavy one ----------
FOES.turtle = { name: 'Rùa giáp', hp: 190, r: 13, speed: 36, dmg: 20, range: 62, wind: .7, tint: 'stone', tall: 34,
  soak(f, o, dir, A) {
    if (f.open > 0 || f.state === 'rest' || f.state === 'hurt') return 1.15; const v = A.fwd(f.yaw); if (dir[0] * v[0] + dir[1] * v[1] > -.35) return 1;
    if (o.big) { f.open = 2.6; A.burst(f.x, 14, f.z, 16, 170, f.pal.fx, { s: 3 }); return 1; }
    A.zone({ kind: 'shock', x: f.x + v[0] * 14, z: f.z + v[1] * 14, y: 12, r: f.pal.fx, life: .15, up: 1 }); return .15;
  },
  tick(f, h, d, A) {
    if (f.open > 0) f.open -= A.DT; if (reeling(f)) return;
    if (f.state === 'chase') { face(f, h, A, .045); trot(f, d > 34, 6); if (d > 34) step(f, A, this.speed * A.FEEL.foeSpeed); if (d < this.range && ready(f, A)) to(f, 'wind'); }
    else if (f.state === 'wind') { face(f, h, A, .05); f.hop = 0; f.kick = 0; if (f.t > this.wind * A.FEEL.foeWind) { to(f, 'act'); A.SFX.dash(); } }
    else if (f.state === 'act') { step(f, A, 270); if (!f.did && d < f.r + 14) { f.did = 1; A.hurtHero(hit(f, A), f); } if (f.t > .28) to(f, 'rest'); }
    else if (f.t > 1.3) rest(f, 1, 2);
  },
  draw(e) {
    const P = pal(e), [B, f] = body(e), open = e.open > 0 || e.state === 'rest' || e.state === 'hurt', w = e.kick || 0, plate = q => Math.sin(q[0] * 7) * Math.sin(q[2] * 7 + q[1] * 3) > .3 ? P.moss : P.stone;
    for (const [s, z] of [[-1, 5], [1, 5], [-1, -6], [1, -6]]) R.limb(f(s * 7, 6, z), f(s * 8, 1.4, z + s * w * 2.4 * Math.sign(z)), 3, 2.6, P.bellyG, 1);
    R.ell(f(0, 9, -1), B, [11, 9, 11.4], plate, 2); R.ell(f(0, 5.6, 0), B, [11.8, 2.6, 12], P.bellyG, 3); for (let i = 0; i < 3; i++) R.limb(f(0, 17.4 - i * 1.4, 1 - i * 4.6), f(0, 21 - i * 1.6, -1 - i * 4.8), 1.8, .5, P.petal, 4);
    R.ell(f(0, open ? 11 : 9, open ? 13 : 10), B, [4.4, 4.2, 5], P.bellyG, 5); eyes(e, B, f, 2.5, open ? 12.6 : 10.6, open ? 17 : 14);
    const sh = open ? [9, 4, 10] : [0, 9, 17]; R.ell(f(...sh), mm(B, rotY(open ? 60 : 0)), [9, 9.6, 2.2], q => Math.hypot(q[0], q[1]) < .35 ? P.petal : Math.hypot(q[0], q[1]) > .82 ? P.moss : P.stone, 7);
  } };

// ---------- splitter: a fat slime that comes apart into quick little ones ----------
FOES.slime.jelly = 1; FOES.slime.tall = 0;
FOES.mini = { ...FOES.slime, name: 'Slime con', hp: 34, r: 7, k: .72, speed: 66, dmg: 9, range: 46, wind: .42, tint: 'slime', tall: 22 };
FOES.mother = { ...FOES.slime, name: 'Slime mẹ', hp: 210, r: 16, k: 1.6, speed: 32, dmg: 22, range: 62, wind: .65, heavy: .5, tint: 'slime', tall: 46,
  dies(f, A) { for (let i = 0; i < 3; i++) { const a = i * 2.1 + f.yaw, m = A.makeFoe('mini', f.x + Math.sin(a) * 14, f.z + Math.cos(a) * 14, 0, f.alt); m.state = 'chase'; m.vx = Math.sin(a) * 260; m.vz = Math.cos(a) * 260; m.vy = 150; m.y = 4; m.cool = rnd(.7, 1.4); m.yaw = f.yaw; } } };

// ---------- healer: hangs back and mends the others, so it should fall first ----------
FOES.shroom = { name: 'Nấm thầy thuốc', hp: 115, r: 9, speed: 56, dmg: 14, range: 60, wind: .7, tint: 'petal', tall: 36,
  tick(f, h, d, A) {
    if (reeling(f)) return; const hurt = A.alive().filter(q => q !== f && q.hp < q.max * .92 && A.dist(q, f) < 170).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
    if (f.state === 'chase') {
      face(f, h, A, .12); const go = d < 130 ? -1 : d > 190 ? 1 : 0; trot(f, go, 10); step(f, A, go * this.speed * A.FEEL.foeSpeed);
      if (f.cool <= 0 && !A.G.over && (hurt || d < this.range)) { to(f, 'wind'); f.mend = d < 48 ? null : hurt; if (!f.mend) A.zone({ kind: 'warn', x: f.x, z: f.z, r: 44, life: this.wind }); }
    } else if (f.state === 'wind') {
      f.hop = 0; f.kick = 0; if (f.t > this.wind) {
        if (f.mend?.hp > 0) { const q = f.mend, n = Math.round(Math.min(q.max - q.hp, q.max * (q.kit.boss ? .03 : .22))), g = ramps(['#ffffff', '#d8ffd0', '#8ff0a0', '#3fae6a', '#1f6a4a']); q.hp += n; A.G.nums.push({ x: q.x, y: 40, z: q.z, v: '+' + n, heal: 1, t: 0 }); A.bolt(f.x, 22, f.z, q.x, 14, q.z, g, 2); A.burst(q.x, 8, q.z, 14, 80, g); A.SFX.coin(); }
        else { A.zone({ kind: 'ring', x: f.x, z: f.z, r0: 6, r1: 48, th: 9, c: f.pal.fx[2], life: .4 }); A.burst(f.x, 12, f.z, 26, 130, f.pal.fx, { life: .8, g: 40 }); if (d < 48) A.hurtHero(hit(f, A), f); }
        f.mend = null; rest(f, 3.2, 4.6);
      }
    }
  },
  draw(e) {
    const P = pal(e), [B, f] = body(e), g = e.state === 'wind' ? 1.12 + Math.sin(e.time * 20) * .04 : 1, spot = q => Math.sin(q[0] * 8 + 1) * Math.sin(q[2] * 8 + q[1] * 3) > .5 ? ramp('#fff6e6') : P.petal;
    for (const s of [-1, 1]) R.ell(f(s * 3.4, 1.6, 1 + s * (e.kick || 0) * 3), B, [2.8, 1.8, 3.6], P.belly, 1);
    R.ell(f(0, 8, 0), B, [5.4, 7.6, 5.2], ramp('#f3e4c8'), 2); R.ell(f(0, 17, 0), B, [12 * g, 7 * g, 12 * g], q => q[1] < -.35 ? ramp('#e8cfae') : spot(q), 3);
    for (const s of [-1, 1]) R.limb(f(s * 5, 9, 1), f(s * 8.4, 6 + (e.state === 'wind' ? 6 : 0), 4), 1.8, 1.6, ramp('#f3e4c8'), 4);
    R.limb(f(8.4, 3, 5), f(9.4, 21, 5), .9, .9, K.leather, 5); R.ball(f(9.6, 23, 5), 2.6, e.state === 'wind' ? ramp('#ffffff') : ramp('#8ff0a0'), 6); eyes(e, B, f, 2.3, 10, 5.2, ['nn', 'nn']);
  } };

// ---------- bomber: runs in and blows up, on you or on its friends ----------
FOES.beetle = { name: 'Bọ nổ', hp: 70, r: 8, speed: 104, dmg: 32, range: 36, wind: .85, tint: 'fur', tall: 26,
  boom(f, A) { f.hp = 0; A.zone({ kind: 'ring', x: f.x, z: f.z, r0: 6, r1: 66, th: 12, c: f.pal.fx[1], life: .35 }); A.zone({ kind: 'scorch', x: f.x, z: f.z, r: 30, c: px('#3d2440'), life: 1.6 }); A.burst(f.x, 8, f.z, 44, 260, f.pal.fx, { s: 4, life: .7 }); A.quake(7); A.SFX.boom(); A.strike({ x: f.x, z: f.z, r: 52, arc: 180, dmg: 70, pow: A.G.lv.hp, kb: 170, ult: 1, fx: f.pal.fx }); if (A.dist(f, A.hero()) < 58) A.hurtHero(hit(f, A), f); },
  tick(f, h, d, A) {
    if (reeling(f)) return;
    if (f.state === 'chase') { face(f, h, A, .12); trot(f, 1, 16); step(f, A, this.speed * A.FEEL.foeSpeed); if (d < this.range && !A.G.over) { to(f, 'fuse'); A.zone({ kind: 'warn', x: f.x, z: f.z, r: 52, life: this.wind }); } }
    else { f.hop = 0; f.kick = 0; f.vx = f.vz = 0; if (f.t > this.wind) this.boom(f, A); }
  },
  draw(e) {
    const P = pal(e), [B, f] = body(e), lit = e.state === 'fuse' && (e.time * 16 | 0) % 2, s_ = e.state === 'fuse' ? 1 + e.t * .3 : 1, w = e.kick || 0;
    for (const s of [-1, 1]) for (const z of [-4, 0, 4]) R.path([f(s * 5, 4, z), f(s * 9, 6, z + w * s * 2), f(s * 11, .8, z + w * s * 3)], 1.1, .7, K.dark, 1);
    R.ell(f(0, 7, -1), B, [7.4 * s_, 6.4 * s_, 8.4 * s_], q => Math.abs(q[0]) < .1 ? P.fire[0] : lit ? P.fire[1] : Math.sin(q[2] * 8) > .5 ? P.fire[2] : P.scaleD, 2);
    R.ell(f(0, 5.4, 8), B, [4.4, 3.8, 3.6], ramp('#3a3448'), 3); for (const s of [-1, 1]) R.path([f(s * 1.6, 8, 10), f(s * 3.4, 12, 13), f(s * 5, 12.6, 16)], .8, .5, P.scaleD, 4); eyes(e, B, f, 2.4, 6, 11.4, ['yy']);
    R.path([f(0, 13, -2), f(1, 17, -3), f(-1, 20, -3)], .8, .6, ramp('#f3ead8'), 5); R.ball(f(-1, 20.6, -3), lit ? 3 : 1.6, P.fire[lit ? 0 : 2], 6);
  } };

// ---------- boss: the toad of the mire. Leaps, a long tongue, and pools that stay ----------
FOES.toad = { name: 'Cóc chúa', hp: 3300, r: 30, k: 1.9, speed: 44, dmg: 43, range: 200, wind: .7, boss: 1, tint: 'slime', tall: 62,
  tick(f, h, d, A) {
    if (reeling(f)) return; const mad = f.fury || f.hp < f.max / 2, pace = mad ? 1.25 : 1;
    if (f.state === 'chase') {
      face(f, h, A, .06); f.tongue = 0; const c = (f.time * 1.1) % 1; f.squash = mix(f.squash, c < .4 ? 1.08 : .96, .2); if (d > 70 && c < .4) step(f, A, this.speed * 2.6);
      if (f.cool > 0 || A.G.over) return; const r = Math.random(), few = A.G.foes.length < 3;
      f.what = mad && few && r < .18 ? 'call' : d > 60 && r < .5 ? 'tongue' : r < .78 ? 'leap' : 'spit'; to(f, 'wind');
      if (f.what === 'tongue') { f.yaw = A.yawTo(f, h); A.zone({ kind: 'lane', x: f.x, z: f.z, yaw: f.yaw, len: 235, w: 15, life: .75 / pace }); }
      if (f.what === 'leap') { const l = Math.min(d, 210), v = A.fwd(A.yawTo(f, h)); f.goal = [f.x, f.z, f.x + v[0] * l, f.z + v[1] * l]; A.zone({ kind: 'warn', x: f.goal[2], z: f.goal[3], r: 72, life: 1.2 / pace }); }
    } else if (f.state === 'wind') {
      const w = (f.what === 'tongue' ? .75 : f.what === 'leap' ? .55 : .6) / pace; f.squash = mix(f.squash, .72, .15); if (f.t < w) return; to(f, 'act'); A.SFX.dash();
      if (f.what === 'spit') { const n = mad ? 6 : 4; for (let i = 0; i < n; i++) { const a = i * 6.283 / (n - 1), q = i ? 62 : 0; heavePool(f, h, a, q, A); } to(f, 'rest'); }
      if (f.what === 'call') { for (const [t, s] of [['mini', -1], ['mini', 1], ['beetle', 0]]) { const v = A.fwd(f.yaw + s * 60); A.makeFoe(t, f.x + v[0] * 60, f.z + v[1] * 60, 0, s > 0); } A.SFX.cast(); to(f, 'rest'); }
    } else if (f.state === 'act') {
      if (f.what === 'tongue') {
        const q = f.t / .5; f.tongue = Math.sin(Math.min(1, q) * Math.PI) * 225; const v = A.fwd(f.yaw); if (f.tongue > 30) A.zone({ kind: 'beam', x: f.x + v[0] * 28, z: f.z + v[1] * 28, x1: f.x + v[0] * f.tongue, z1: f.z + v[1] * f.tongue, w: 7, r: ramps(['#ffc4d0', '#f0788f', '#c8486c', '#7a2440', '#7a2440']), life: .05, up: 1 }); const X = h.x - f.x, Z = h.z - f.z, l = X * v[0] + Z * v[1], s = Math.abs(X * v[1] - Z * v[0]);
        if (!f.did && l > 0 && l < f.tongue + 10 && s < 20) { f.did = 1; if (A.hurtHero(hit(f, A, .9), f)) { h.vx = -v[0] * 620; h.vz = -v[1] * 620; } } if (q >= 1) { f.tongue = 0; to(f, 'rest'); }
      } else { const q = Math.min(1, f.t * pace / .65), g = f.goal; f.x = mix(g[0], g[2], q); f.z = mix(g[1], g[3], q); f.y = Math.sin(q * Math.PI) * 90; f.vy = 0; f.squash = 1.2; if (q < 1) return; f.y = 0; f.squash = .6; A.quake(9); A.SFX.boom(); A.zone({ kind: 'ring', x: f.x, z: f.z, r0: 10, r1: 92, th: 12, c: f.pal.fx[1], life: .4 }); A.zone({ kind: 'cracks', x: f.x, z: f.z, r: 70, life: 1.2, seed: rnd(99) }); A.burst(f.x, 4, f.z, 40, 230, f.gib, { s: 4 }); if (A.dist(f, h) < 78) A.hurtHero(hit(f, A), f); if (mad) for (let i = 0; i < 10; i++) A.lob(f, i * 36, 110, hit(f, A, .6), 10); to(f, 'rest'); }
    } else { f.squash = mix(f.squash, 1, .1); if (f.t > .8 / pace) rest(f, .9, 1.8); }
  },
  draw(e) {
    const P = pal(e), q_ = e.squash || 1, B = rotY(e.yaw), f = (a, b, c) => app(B, [a, b * q_, c]), wart = q => Math.sin(q[0] * 9 + 1) * Math.sin(q[2] * 8) * Math.sin(q[1] * 7 + 1) > .28 ? P.moss : q[2] > .3 && q[1] < .05 ? P.bellyG : P.scale;
    for (const s of [-1, 1]) { R.limb(f(s * 11, 7, -5), f(s * 17, 9, 1), 5.4, 4, P.scale, 1); R.limb(f(s * 17, 9, 1), f(s * 15, 1.6, -4), 4, 3, P.scaleD, 1); R.ell(f(s * 15, 1.4, 1), B, [4, 1.6, 6.6], P.scaleD, 2); R.limb(f(s * 8, 8, 8), f(s * 11, 1.6, 14), 3.4, 2.4, P.scale, 3); R.ell(f(s * 11, 1.2, 16), B, [3.6, 1.4, 4], P.scaleD, 3); }
    R.ell(f(0, 11, -1), B, [15, 11.4 * q_, 14.6], wart, 4); R.ell(f(0, 14, 9), B, [12.4, 7.4 * q_, 8.6], wart, 5);
    for (const s of [-1, 1]) { R.ball(f(s * 7, 21, 9), 4.4, P.scale, 6); if (app(B, [s * .4, 0, 1])[2] > 0) R.stamp(f(s * 7.4, 21.6, 14), e.state === 'wind' ? ['rry', 'ryr'] : ['yyy', 'yky'], red, 6); }
    R.path([f(-9.4, 12, 14.6), f(0, 10, 18), f(9.4, 12, 14.6)], .8, .8, K.dark, 7); if (e.what === 'tongue' && e.state === 'wind') R.ell(f(0, 11, 16.6), B, [6, 3.4, 2.4], ramp('#7a2440'), 8);
    for (const [x, z] of [[-6, -6], [3, -9], [7, -2]]) R.limb(f(x, 20, z), f(x * 1.1, 25, z - 2), 2.2, 1, P.petal, 9); // little mushrooms on its back
    R.limb(f(-3, 24, 4), f(-3, 29, 4), 1, 1, P.vein, 10); for (const s of [-1, 0, 1]) R.limb(f(-3 + s * 2.6, 27, 4), f(-3 + s * 4.4, 31 + (s ? 0 : 1.4), 4), 1.3, .7, ramp('#ffd24f'), 10);
  } };
const heavePool = (f, h, a, q, A) => A.heave(f, 0, h.x + Math.cos(a) * q, h.z + Math.sin(a) * q, hit(f, A, .7), hit(f, A, .3));

// ---------- boss: the eye of the storm. Lightning that follows you, a sweeping ray, and a pull before the blast ----------
FOES.eye = { name: 'Mắt bão', hp: 3500, r: 24, k: 1.75, speed: 62, dmg: 46, range: 240, wind: .8, boss: 1, tint: 'fx', tall: 78,
  tick(f, h, d, A) {
    if (reeling(f)) return; const mad = f.fury || f.hp < f.max / 2, pace = mad ? 1.2 : 1;
    if (f.state === 'chase') {
      face(f, h, A, .08); const go = d > 150 ? 1 : d < 80 ? -.7 : 0, v = A.fwd(f.yaw), s = Math.sin(f.time * .5) * .8; f.x += (v[0] * go + v[1] * s) * this.speed * A.DT; f.z += (v[1] * go - v[0] * s) * this.speed * A.DT;
      if (f.cool > 0 || A.G.over) return; const r = Math.random(); f.what = d < 95 && r < .45 ? 'gust' : r < .4 ? 'bolts' : r < .72 ? 'ray' : 'ring'; to(f, 'wind'); f.n = 0;
      if (f.what === 'ray') { f.turn = Math.random() < .5 ? -1 : 1; f.yaw = A.yawTo(f, h) - f.turn * 48; A.zone({ kind: 'lane', x: f.x, z: f.z, yaw: f.yaw, len: 280, w: 12, life: .95 / pace }); }
      if (f.what === 'gust') A.zone({ kind: 'warn', x: f.x, z: f.z, r: 96, life: 1.35 / pace });
    } else if (f.state === 'wind') {
      if (f.what === 'gust') { const p = 78 * A.DT / (d || 1); h.x += (f.x - h.x) * p; h.z += (f.z - h.z) * p; const a = rnd(6.283); A.bit(f.x + Math.cos(a) * 95, 4, f.z + Math.sin(a) * 95, { vx: -Math.cos(a) * 170, vz: -Math.sin(a) * 170, r: f.pal.fx, life: .5, s: 3, drag: 1 }); }
      if (f.t < (f.what === 'gust' ? 1.35 : f.what === 'ray' ? .95 : .6) / pace) return; to(f, 'act');
      if (f.what === 'gust') { A.zone({ kind: 'ring', x: f.x, z: f.z, r0: 10, r1: 118, th: 15, c: f.pal.fx[1], life: .45 }); A.burst(f.x, 20, f.z, 60, 290, f.pal.fx, { s: 4, life: .7 }); A.quake(9); A.SFX.boom(); if (d < 102) A.hurtHero(hit(f, A, 1.1), f); to(f, 'rest'); }
      if (f.what === 'ring') { for (let k = 0; k < (mad ? 3 : 2); k++) A.later(k * .4, () => { if (f.hp > 0) for (let i = 0; i < 13; i++) A.lob(f, k * 13.8 + i * 27.7, 125, hit(f, A, .6), 20); }); A.SFX.cast(); to(f, 'rest'); }
      if (f.what === 'bolts') { for (let i = 0; i < (mad ? 8 : 5); i++) A.later(i * .3, () => { if (f.hp <= 0) return; const q = A.hero(), x = q.x + (i % 3 === 2 ? rnd(-50, 50) : 0), z = q.z + (i % 3 === 2 ? rnd(-50, 50) : 0); A.zone({ kind: 'warn', x, z, r: 27, life: .62 }); A.later(.62, () => { if (f.hp <= 0) return; A.bolt(x + rnd(-14, 14), 200, z, x, 0, z, f.pal.fx, 4); A.burst(x, 3, z, 14, 180, f.pal.fx); A.quake(4); A.SFX.zap(); if (Math.hypot(A.hero().x - x, A.hero().z - z) < 32) A.hurtHero(hit(f, A, .85), { x, z }); }); }); to(f, 'rest'); }
    } else if (f.state === 'act') { // the ray turns slowly enough to outrun
      f.yaw += f.turn * 62 * pace * A.DT; const v = A.fwd(f.yaw), x = f.x + v[0] * 20, z = f.z + v[1] * 20; if ((f.n++ & 3) === 0) A.zone({ kind: 'beam', x, z, x1: f.x + v[0] * 280, z1: f.z + v[1] * 280, w: 13, r: f.pal.fx, life: .12, up: 1 }); if (f.n % 14 === 1) A.SFX.zap();
      const X = h.x - f.x, Z = h.z - f.z, l = X * v[0] + Z * v[1]; if (l > 0 && l < 285 && Math.abs(X * v[1] - Z * v[0]) < 17) A.hurtHero(hit(f, A, .8), f); if (f.t > 1.7 / pace) to(f, 'rest');
    } else { face(f, h, A, .05); if (f.t > .7 / pace) rest(f, .9, 1.8); }
  },
  draw(e) {
    const P = pal(e), B = rotY(e.yaw), y = 26 + Math.sin(e.time * 2) * 2, f = (a, b, c) => add([0, y, 0], app(B, [a, b, c])), hot = e.state === 'wind' || e.state === 'act', sp = hot ? 5 : 1.8;
    R.ell(f(0, 0, 0), B, [12, 12, 11.6], q => { const r = Math.hypot(q[0], q[1] - .06); return q[2] > 0 && r < .2 ? K.dark : q[2] > 0 && r < .5 ? (hot ? ramp('#ff5a4d') : P.fire[2]) : q[1] > .72 ? P.stone : ramp('#f6f2ff'); }, 1);
    R.path([-1, -.5, 0, .5, 1].map(t => f(t * 12, 7 - t * t * 6 + (hot ? 1.4 : -.6), 9 - t * t * 7)), 2.4, 2.4, P.stone, 2);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + e.time * sp, p = [Math.cos(a) * 20, y + Math.sin(a * 2 + e.time) * 3, Math.sin(a) * 20]; R.limb(add(p, [0, 5, 0]), add(p, [0, -5, 0]), 2.8, 1, i % 2 ? P.stone : P.moss, 3 + i); R.ball(add(p, [0, 1, 0]), 1.6, P.fire[1], 9); }
    for (let i = 0; i < 9; i++) { const a = i * .7 + e.time * 4, r = 9 - i * .8; R.ball([Math.cos(a) * r, y - 13 - i * 1.5, Math.sin(a) * r], 3.4 - i * .28, i % 2 ? P.slime : P.stone, 10); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = Math.sin(e.time * 5 - i * .4) * 5; R.limb(f(s * 10, 6 - i * 2, -5), f(s * (27 - i * 3), 17 - i * 6 + w, -9), 2.6, .8, i % 2 ? P.fur : P.moss, 11 + i); }
  } };
}
