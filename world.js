// The arena, painted once into canvases: forest floor, a ruined stone plaza, trees, pillars and the portal.
const GW = 1080, GH = 760, GX = 540, GY = 380; // ground size and where world (0,0) sits on it
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(h2(xi, yi), h2(xi + 1, yi), a), mix(h2(xi, yi + 1), h2(xi + 1, yi + 1), a), b);
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .28 + noise(x * 4.3, y * 4.3 + 5) * .17;
const PLAZA = 188, ROAM = 262;
// One look per region. Every arena shares the plaza; ground, stone, plants and air differ.
const THEMES = {
  forest: { back: '#14474a', grass: ['#14474a', '#1d5f55', '#2b7a5c', '#419161', '#62a866'], dirt: ['#7c5148', '#9b6a52', '#b98560', '#cfa074'], tiles: ['#9d97a3', '#aaa3a8', '#b8b0ae', '#c6bcb2', '#d6cab9'], joint: '#665f78', jointG: '#2f6a58', lit: '#e8dfce', moss: ['#2f7459', '#4b9360'], gold: ['#8f5c3a', '#d39a4c', '#f4cf7a'], teal: ['#175468', '#1f7484', '#32a0a4'], petals: ['#ffd9cf', '#ff9d85', '#fff3dc', '#8fe3dc'],
    tree: 'leaf', leaf: ['#ee7f68', '#2f8d78', '#f2a86a', '#e4685f', '#3fa07c'], bark: '#5b4350', bush: ['#35927a', '#f08e74', '#4aa678'], rock: '#8e8aa0', cap: '#4c9468', stone: '#c0b6b4', ivy: '#3d8a62', vort: ['#0c2b4a', '#125a78', '#1f98a4', '#5fe0d2', '#e2fff2'], air: ['#fff6c9', '#9df0e2', '#5fc9c0'], wind: [9, 1] },
  desert: { back: '#8a4f3c', grass: ['#a8623f', '#c27a48', '#d89356', '#e8ac68', '#f3c684'], dirt: ['#8a4f3c', '#a4603f', '#b87148', '#c98455'], tiles: ['#b88a6c', '#c89a78', '#d6aa86', '#e2bb96', '#eecca8'], joint: '#7c4a42', jointG: '#a8623f', lit: '#ffe6c2', moss: ['#c27a48', '#d89356'], gold: ['#1f6a74', '#2f9aa0', '#7fdcd0'], teal: ['#7a2f3c', '#a8443f', '#d0684a'], petals: ['#fff0c8', '#e07a4a', '#8fb86a', '#f7d79a'],
    tree: 'cactus', leaf: ['#5a9a5c', '#3f8a68', '#7aa854', '#5a9a5c', '#4a8f60'], bark: '#7a4a3a', bush: ['#8fa052', '#c98a4a', '#a8a860'], rock: '#b5704c', cap: '#dc9a62', stone: '#dcae84', ivy: '#c27a48', vort: ['#4a1f3a', '#8a3a48', '#d0684a', '#f6b45b', '#fff0c0'], air: ['#ffe9bf', '#f3c684', '#d89356'], wind: [46, 0] },
  ice: { back: '#5a86b8', grass: ['#6f9fd0', '#93bfe2', '#b8d8f0', '#d6eaf8', '#f0f8fd'], dirt: ['#5a86b8', '#74a2cc', '#8ab8dc', '#a4cce8'], tiles: ['#7d92bc', '#8ea4ca', '#a0b6d8', '#b4c8e4', '#cadbf0'], joint: '#51649a', jointG: '#a8cdea', lit: '#f4faff', moss: ['#d6eaf8', '#f0f8fd'], gold: ['#4a6ab8', '#6f9ce8', '#d8f4ff'], teal: ['#2c3f8c', '#3f63b8', '#5f94dc'], petals: ['#ffffff', '#c8ecff', '#a8b8f4', '#e2f6ff'],
    tree: 'pine', leaf: ['#3f7f94', '#346c8c', '#4a8f9c', '#3a6f9a', '#457f8c'], bark: '#54506c', bush: ['#cfe8f8', '#8fc4e4', '#dff2fc'], rock: '#7f94c4', cap: '#eef8ff', stone: '#a9bcdc', ivy: '#eef8ff', vort: ['#1a2a68', '#2f54a8', '#5a98e0', '#a8e0fa', '#ffffff'], air: ['#ffffff', '#e2f6ff', '#c8ecff'], wind: [-16, -14] },
  lava: { back: '#2a1a28', grass: ['#33202c', '#442934', '#56333a', '#6a3f40', '#7e4c46'], dirt: ['#c23a24', '#e85f28', '#ff8a2b', '#ffc24a'], tiles: ['#5c4a58', '#6b5662', '#7a636c', '#8a7076', '#9c8082'], joint: '#2c1c2a', jointG: '#e0502a', lit: '#c4a49a', moss: ['#c23a24', '#f0702f'], gold: ['#a83224', '#f0702f', '#ffc24a'], teal: ['#4a1628', '#7a2030', '#b03434'], petals: ['#ff8a2b', '#ffc24a', '#e0432a', '#8a5a58'],
    tree: 'dead', leaf: ['#ff8a2b', '#e0432a', '#ffb03a', '#ff6a2b', '#e0432a'], bark: '#3a2834', bush: ['#6a3f40', '#a83a2c', '#54343c'], rock: '#5a4450', cap: '#e0552a', stone: '#86707a', ivy: '#e0552a', vort: ['#3a0f20', '#8a1f28', '#e0432a', '#ff9a34', '#fff0b0'], air: ['#ffe08a', '#ff8a2b', '#e0432a'], wind: [6, 30] },
  void: { back: '#17102e', grass: ['#1d1438', '#291c4a', '#37275e', '#483474', '#5d468c'], dirt: ['#4a2f80', '#6440a4', '#8455c8', '#a872e8'], tiles: ['#4a4470', '#575080', '#655d90', '#756ca0', '#887eb4'], joint: '#221840', jointG: '#8a55d0', lit: '#b8a8e0', moss: ['#6440a4', '#a872e8'], gold: ['#8a2f7c', '#d0509c', '#ffa0cc'], teal: ['#160f34', '#2a1a58', '#432a80'], petals: ['#e0a0ff', '#8c7af0', '#ff8cc4', '#c4b4ff'],
    tree: 'crystal', leaf: ['#a872e8', '#d0509c', '#7a78f0', '#c060e0', '#8c5ae0'], bark: '#2f2450', bush: ['#5d468c', '#8a3f9c', '#4a3f90'], rock: '#54487c', cap: '#a872e8', stone: '#7d72a8', ivy: '#a872e8', vort: ['#0c0620', '#3a1660', '#8a30b0', '#e070e0', '#ffe4ff'], air: ['#f0c4ff', '#a872e8', '#6a5ae0'], wind: [0, 12] },
  swamp: { back: '#1f3a34', grass: ['#24443a', '#33593f', '#487046', '#62874c', '#829e58'], dirt: ['#3a4a3a', '#54603f', '#6e7446', '#8c8a52'], tiles: ['#6a7466', '#788270', '#87907a', '#979e86', '#a9ae94'], joint: '#38453f', jointG: '#5a8a3a', lit: '#cdd2a8', moss: ['#5a8a3a', '#86ac48'], gold: ['#7a3f6a', '#b05a92', '#e89ac4'], teal: ['#2a3f2c', '#4a6a34', '#84a03c'], petals: ['#e8f0a0', '#e07a9a', '#c0d860', '#9a7ac8'],
    tree: 'fungus', leaf: ['#d0586a', '#8a5ab0', '#d98a4a', '#5a9a8a', '#b84a7a'], bark: '#d8ccb0', bush: ['#5f8a3f', '#8a9a48', '#3f6f4a'], rock: '#6f7a68', cap: '#7aa048', stone: '#8f9882', ivy: '#5f9a3f', vort: ['#142a1c', '#2f5a2c', '#6a9a34', '#c0e04a', '#fbffd0'], air: ['#f0ffa0', '#b8e04a', '#7ab83f'], wind: [3, 7] },
  sky: { back: '#6fa8e0', grass: ['#9cc8f0', '#bcdcf8', '#d8ecfc', '#eef7ff', '#ffffff'], dirt: ['#e0a848', '#f0c060', '#f8d888', '#fff0b8'], tiles: ['#c8c4e0', '#d6d2ea', '#e2dff2', '#eeecf8', '#fbfaff'], joint: '#8f8ac0', jointG: '#e8c060', lit: '#ffffff', moss: ['#e8c060', '#f8e0a0'], gold: ['#c07a2a', '#f0b040', '#fff0a0'], teal: ['#3f5cb0', '#5a80d8', '#86acf0'], petals: ['#fff0b8', '#f8b8c8', '#ffffff', '#b8d0ff'],
    tree: 'cloud', leaf: ['#ffffff', '#f4ecff', '#fff4dc', '#e4f2ff', '#fbe6ee'], bark: '#e8c878', bush: ['#ffffff', '#dcecff', '#fff0d0'], rock: '#b8b4dc', cap: '#ffe9a0', stone: '#e4e0f4', ivy: '#f0c860', vort: ['#2f4a9c', '#5a84d8', '#9cc4f8', '#ffe88a', '#ffffff'], air: ['#ffffff', '#fff0a8', '#c8e0ff'], wind: [34, 4] },
};

function paintGround(T) {
  const cv = canvas(GW, GH), g = cv.getContext('2d'), im = g.createImageData(GW, GH), o = new Uint32Array(im.data.buffer);
  const grass = ramps(T.grass), dirt = ramps(T.dirt);
  const tiles = T.tiles.map(px), joint = px(T.joint), jointG = px(T.jointG), lit = px(T.lit), moss = ramps(T.moss);
  const gold = ramps(T.gold), teal = ramps(T.teal);
  const pick = (r, v, b) => r[clamp(Math.floor(v * r.length + (b - .5) * .9), 0, r.length - 1)];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const X = x - GX, Z = (y - GY) / S, r = Math.hypot(X, Z), an = Math.atan2(Z, X), b = BAYER[(y & 3) * 4 + (x & 3)];
    const n = fbm(x / 58, y / 40), fine = h2(x, y);
    let c = pick(grass, .18 + n * .8 - clamp((r - 280) / 300, 0, .45), b);
    const wob = (noise(x / 14, y / 11) - .5) * 26, pathX = Math.sin(Z / 90) * 34;
    const path = Z > 90 ? Math.abs(X - pathX) - 40 : Math.abs(Z - 40 - X * .12) - 30;
    if ((Z > 90 || X < -100) && path + wob < 0) c = path + wob > -4 ? dirt[0] : pick(dirt, .3 + n * .7 + (fine > .97 ? .3 : 0), b);
    const ring = Math.floor(r / 25), mid = (ring + .5) * 25, seg = Math.max(6, Math.round(mid * 6.283 / 36)), u = (an / 6.283 + 1 + h2(ring, 7)) * seg, ti = Math.floor(u) % seg, id = h2(ring * 31 + 5, ti);
    const gone = r > 138 && id < (r - 138) / 74, edge = PLAZA + (noise(an * 6 + 40, 3) - .5) * 26;
    if (r < edge && !gone) {
      const fr = r - ring * 25, fu = (u % 1) * mid * 6.283 / seg, wide = mid * 6.283 / seg, m = fbm(x / 26 + 50, y / 19);
      const near = Math.min(fr, 25 - fr, fu, wide - fu);
      c = pick(tiles, .1 + id * .55 + n * .45, b);
      if (near < 1.1) c = m > .52 ? jointG : joint; else if (fr < 2.4 && Math.sin(an) > 0 || (25 - fr < 2.4 && Math.sin(an) < 0)) c = lit;
      const crack = Math.abs(noise(x / 9 + id * 90, y / 8) - .5); if (id > .72 && crack < .035) c = joint;
      if (m > .63 && near > 1) c = moss[b > .5 ? 1 : 0];
      if ((r > 97 && r < 103) || (r > 53 && r < 58)) c = r % 45 < 9 && (r < 98 || r > 102 || r < 54 || r > 57) ? gold[0] : gold[n + b * .3 > .62 ? 2 : 1];
      if (r < 53) {
        c = pick(teal, n + .1, b);
        const k = (an + 6.283 + 1.5708) % .7854 / .7854 - .5, long = Math.round((an + 1.5708) / .7854) % 2 === 0;
        const f = Math.abs(((an + 1.5708 + .3927 + 6.283) % .7854) - .3927), tip = long ? 48 : 30;
        if (r < tip && f < .34 * (1 - r / tip)) c = ((an + 1.5708 + .3927 + 6.283) % .7854) > .3927 ? gold[1] : gold[2];
        if (r < 6) c = gold[2];
        if (Math.abs(r - 34) < .9 && fine > .2) c = gold[1];
      }
    } else if (r < edge + 5 && !gone) c = grass[0];
    o[y * GW + x] = c;
  }
  // tufts, flowers and pebbles
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < GW && y < GH) o[y * GW + x] = c; }, green = new Set(grass);
  for (let i = 0; i < 15000; i++) {
    const x = Math.random() * GW | 0, y = Math.random() * GH | 0, at = o[y * GW + x]; if (!green.has(at)) continue;
    const v = grass.indexOf(at), hi = grass[Math.min(4, v + 1)], lo = grass[Math.max(0, v - 1)];
    set(x, y, hi); set(x, y - 1, hi); set(x + 1, y, lo); if (i % 3) { set(x - 1, y - 1, hi); set(x + 2, y - 1, hi); set(x + 1, y + 1, lo); }
  }
  const petals = T.petals.map(px);
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * GW | 0, y = Math.random() * GH | 0;
    if (!green.has(o[y * GW + x]) || noise(x / 30 + 80, y / 22) < .6) continue;
    const c = petals[(noise(x / 60, y / 50) * 5 + i % 2) % 4 | 0]; set(x, y, c); set(x + 1, y, c); if (i % 2) { set(x, y - 1, c); set(x, y + 1, grass[0]); }
  }
  g.putImageData(im, 0, 0);
  return cv;
}

const snap = k => { const c = canvas(RW, RH); c.getContext('2d').drawImage(R.end(), 0, 0); return c; };
function paintTree(leaf, seed, T) {
  const m = ramp(leaf), bark = ramp(T.bark), r = (i, a, b) => a + h2(seed, i) * (b - a), I = rotY(0);
  R.begin(1, T.tree === 'leaf' ? .55 : .3);
  if (T.tree === 'cactus') {
    const H = r(1, 40, 66), rib = q => Math.sin(Math.atan2(q[0], q[2]) * 9) > .55 ? ramp(T.leaf[(seed + 2) % 5]) : m;
    for (let y = 4; y < H; y += 2) R.ell([0, y, 0], I, [8, 3, 8], rib, 1); R.ell([0, H, 0], I, [8, 7, 8], rib, 1); R.ball([0, H + 7, 1], 3, ramp('#f2789a'), 4);
    for (const s of seed % 2 ? [-1, 1] : [1]) { const b = r(4 + s, 16, 28), t = b + r(7 + s, 14, 24); R.path([[s * 6, b, 1], [s * 18, b + 2, 2], [s * 19, t, 2]], 5.4, 5, m, 2); }
    return snap();
  }
  if (T.tree === 'pine') {
    R.limb([0, 0, 0], [0, 26, 0], 5, 4, bark, 1); const n = 5, sn = ramp('#eef8ff');
    for (let i = 0; i < n; i++) { const y = 20 + i * 14, w = 25 - i * 4.4; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + i; R.limb([0, y + 11, 0], [Math.cos(a) * w, y - 3, Math.sin(a) * w], 6, 3, (t => t > .72 ? sn : m), 2 + i); } R.ball([0, y + 12, 0], 6, i % 2 ? sn : m, 2 + i); }
    return snap();
  }
  if (T.tree === 'dead') {
    R.path([[0, 0, 0], [r(1, -5, 5), 24, 0], [r(2, -9, 9), 50, 0]], 7, 3.4, bark, 1);
    for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1, y = 20 + i * 5.5, x = r(i + 8, 12, 26) * s; R.path([[0, y, 0], [x * .6, y + 8, r(i, -5, 5)], [x, y + r(i + 20, 14, 26), 0]], 3, .8, t => t > .8 ? m : bark, 1); }
    for (const s of [-1, 1]) R.limb([s * 2, 3, 2], [s * 12, 0, 5], 3.5, 1, bark, 1);
    return snap();
  }
  if (T.tree === 'crystal') {
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + seed, d = i ? 9 : 0, h = i ? r(i, 24, 48) : r(9, 64, 84), l = i ? .32 : .04; const p = [Math.cos(a) * d, 0, Math.sin(a) * d * .7], q = [p[0] + Math.cos(a) * h * l, h, p[2]]; R.limb(p, mix3(p, q, .72), i ? 5 : 8, i ? 4.4 : 7, i % 2 ? m : ramp(T.leaf[(seed + i) % 5]), i + 1); R.limb(mix3(p, q, .72), q, i ? 4.4 : 7, .5, i % 2 ? m : ramp(T.leaf[(seed + i) % 5]), i + 1); }
    return snap();
  }
  if (T.tree === 'fungus') { // a giant toadstool with two young ones
    const cap = (x, h, w, id) => { R.path([[x, 0, 0], [x + r(id, -3, 3), h * .5, 0], [x, h, 0]], w * .3, w * .2, bark, id); R.ell([x, h + w * .15, 0], I, [w, w * .55, w], q => q[1] < -.25 ? bark : Math.sin(q[0] * 7 + seed) * Math.sin(q[2] * 7) > .45 ? ramp('#fff0d8') : m, id + 1); };
    cap(0, r(3, 54, 78), r(4, 24, 32), 1); cap(r(5, 16, 22), r(6, 18, 28), 11, 4); cap(-r(7, 14, 20), r(8, 10, 18), 8, 7); return snap();
  }
  if (T.tree === 'cloud') { // a gilded post holding up a bank of cloud
    R.limb([0, 0, 0], [0, 36, 0], 3.4, 2.4, bark, 1); R.ball([0, 3, 0], 6, bark, 2);
    for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 4 + (i % 5) * 5.6; R.ell([Math.cos(a) * d * 1.3, 50 + r(i + 5, -5, 13) - d * .3, Math.sin(a) * d * .7], I, [r(i + 30, 11, 16), r(i + 60, 8, 12), 11], i % 4 ? m : ramp(T.leaf[(seed + i) % 5]), 3); }
    return snap();
  }
  R.path([[0, 0, 0], [r(1, -3, 3), 22, 0], [r(2, -6, 6), 46, 0]], 6.5, 4, bark, 1);
  for (const s of [-1, 1]) R.limb([s * 2, 3, 2], [s * 10, 0, 5], 3.5, 1, bark, 1);
  R.limb([0, 28, 0], [18, 52, 4], 3.5, 2, bark, 1); R.limb([0, 32, 0], [-18, 56, 0], 3.5, 2, bark, 1);
  for (let i = 0; i < 17; i++) { const a = i * 2.4, d = 6 + (i % 6) * 5; R.ell([Math.cos(a) * d * 1.15, 66 + r(i + 5, -9, 17) - d * .35, Math.sin(a) * d * .8], rotY(0), [r(i + 30, 12, 18), r(i + 60, 10, 14), 13], m, 2 + i % 3); }
  return snap();
}
function paintPillar(hgt, seed, T) {
  const st = ramp(T.stone), gr = ramp(T.ivy), li = ramp(T.lit), I = rotY(0);
  R.begin(1, .28);
  R.ell([0, 2, 0], I, [15, 4, 15], st, 1); R.ell([0, 6, 0], I, [12.5, 4, 12.5], st, 2);
  for (let y = 7; y < hgt; y += 1) { const f = y % 13 < 1; R.ell([0, y, 0], I, [f ? 8.2 : 9.4, 1.2, f ? 8.2 : 9.4], st, 3); }
  R.ell([0, hgt, 0], I, [9.4, 1.4, 9.4], li, 4);
  if (hgt > 50) { R.ell([0, hgt + 3, 0], I, [13, 3.6, 13], st, 5); R.ell([0, hgt + 7, 0], I, [15, 2.6, 15], li, 6); }
  for (let i = 0; i < 9; i++) { const a = h2(seed, i) * 2.6 + .3; R.ell([Math.cos(a) * 9.5, 6 + h2(i, seed) * hgt * .75, Math.sin(a) * 9.5], I, [3.4, 3, 2.4], gr, 7); }
  return snap();
}
function paintRock(seed, T) {
  R.begin(1, .5); const st = ramp(T.rock), I = rotY(seed * 40);
  for (let i = 0; i < 5; i++) R.ell([(h2(seed, i) - .5) * 20, 3 + h2(i, seed) * 5, (h2(seed, i + 9) - .5) * 12], I, [6 + h2(i, 3) * 5, 5 + h2(i, 4) * 5, 6], i ? st : ramp(T.cap), i);
  return snap();
}
function paintBush(c, seed) {
  R.begin(1, .6); const m = ramp(c);
  for (let i = 0; i < 8; i++) R.ell([(h2(seed, i) - .5) * 32, 5 + h2(i, seed) * 8, (h2(seed, i + 9) - .5) * 16], rotY(0), [9, 7, 8], m, i);
  return snap();
}
// Eight frames of a stone ring with a turning vortex
function paintPortal(T) {
  const st = ramp(T.stone), gem = ramp(T.vort[3]), I = rotY(0), vort = ramps(T.vort);
  return [...Array(8)].map((_, f) => {
    R.begin(1, .3);
    for (const s of [-1, 1]) { R.ell([s * 40, 5, 0], I, [16, 7, 14], st, 1); R.ell([s * 42, 14, 0], I, [11, 6, 11], st, 2); }
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; R.ell([Math.sin(a) * 40, 46 + Math.cos(a) * 40, 0], rotZ(-a * 57.3), [5.6, 6.6, 7], st, 3 + i % 2); if (i % 13 === 0 || i === 6 || i === 20) R.ball([Math.sin(a) * 40, 46 + Math.cos(a) * 40, 6], 3.4, gem, 6); }
    const cx = OX, cy = OY - 46 * C;
    for (let y = -30; y <= 30; y++) for (let x = -36; x <= 36; x++) {
      const r = Math.hypot(x, y / C), i = (cy + y | 0) * RW + cx + x; if (r > 36 || R.col[i]) continue;
      const v = .5 + .5 * Math.sin(Math.atan2(y / C, x) * 3 + r * .32 + f / 8 * 6.283), b = BAYER[(y & 3) * 4 + (x & 3)];
      R.col[i] = vort[clamp(Math.floor((v * .6 + (1 - r / 36) * .55) * 5 + b - .6), 0, 4)]; R.dep[i] = -99; R.id[i] = 9;
    }
    return snap();
  });
}

function buildWorld(id = 'forest') {
  const T = THEMES[id], trees = T.leaf.map((c, i) => paintTree(c, i + 1, T));
  const bushes = T.bush.map((c, i) => paintBush(c, i + 1)), rocks = [1, 2, 3].map(n => paintRock(n, T));
  const props = [], put = (cv, x, z, sh) => props.push({ cv, x, z, sh });
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.283; put(paintPillar([70, 34, 62, 18, 70, 26, 48, 70][i], i + 1, T), Math.cos(a) * 212, Math.sin(a) * 212, 17); }
  for (let i = 0; i < 62; i++) {
    const a = i * 2.39996, r = 318 + h2(i, 3) * 200, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.02;
    if (Math.abs(x) < 80 && z < 0 && z > -420) continue;
    if ((z > 90 && Math.abs(x - Math.sin(z / 90) * 34) < 62) || (x < -100 && Math.abs(z - 40 - x * .12) < 50)) continue;
    put(trees[Math.floor(h2(i, 8) * 5)], x, z, 30);
  }
  for (let i = 0; i < 34; i++) { const a = i * 1.7 + 1, r = 278 + h2(i, 13) * 70, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 70 || Math.abs(z - 40) < 45) continue; put(i % 4 === 0 ? rocks[i % 3] : bushes[i % 3], x, z, 15); }
  const pillars = props.filter(p => p.sh === 17);
  const portal = { frames: paintPortal(T), x: 0, z: -258, sh: 46 };
  props.push(portal);
  return { id, back: T.back, vort: ramps(T.vort), air: ramps(T.air), wind: T.wind, ground: paintGround(T), props, pillars, portal };
}
