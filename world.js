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

function paintGround() {
  const cv = canvas(GW, GH), g = cv.getContext('2d'), im = g.createImageData(GW, GH), o = new Uint32Array(im.data.buffer);
  const grass = ramps(['#14474a', '#1d5f55', '#2b7a5c', '#419161', '#62a866']), dirt = ramps(['#7c5148', '#9b6a52', '#b98560', '#cfa074']);
  const tiles = ['#9d97a3', '#aaa3a8', '#b8b0ae', '#c6bcb2', '#d6cab9'].map(px), joint = px('#665f78'), jointG = px('#2f6a58'), lit = px('#e8dfce'), moss = ramps(['#2f7459', '#4b9360']);
  const gold = ramps(['#8f5c3a', '#d39a4c', '#f4cf7a']), teal = ramps(['#175468', '#1f7484', '#32a0a4']);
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
  const petals = ['#ffd9cf', '#ff9d85', '#fff3dc', '#8fe3dc'].map(px);
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * GW | 0, y = Math.random() * GH | 0;
    if (!green.has(o[y * GW + x]) || noise(x / 30 + 80, y / 22) < .6) continue;
    const c = petals[(noise(x / 60, y / 50) * 5 + i % 2) % 4 | 0]; set(x, y, c); set(x + 1, y, c); if (i % 2) { set(x, y - 1, c); set(x, y + 1, grass[0]); }
  }
  g.putImageData(im, 0, 0);
  return cv;
}

const snap = k => { const c = canvas(RW, RH); c.getContext('2d').drawImage(R.end(), 0, 0); return c; };
function paintTree(leaf, seed) {
  const m = ramp(leaf), bark = ramp('#5b4350'), r = (i, a, b) => a + h2(seed, i) * (b - a);
  R.begin(1, .55);
  R.path([[0, 0, 0], [r(1, -3, 3), 22, 0], [r(2, -6, 6), 46, 0]], 6.5, 4, bark, 1);
  for (const s of [-1, 1]) R.limb([s * 2, 3, 2], [s * 10, 0, 5], 3.5, 1, bark, 1);
  R.limb([0, 28, 0], [18, 52, 4], 3.5, 2, bark, 1); R.limb([0, 32, 0], [-18, 56, 0], 3.5, 2, bark, 1);
  for (let i = 0; i < 17; i++) { const a = i * 2.4, d = 6 + (i % 6) * 5; R.ell([Math.cos(a) * d * 1.15, 66 + r(i + 5, -9, 17) - d * .35, Math.sin(a) * d * .8], rotY(0), [r(i + 30, 12, 18), r(i + 60, 10, 14), 13], m, 2 + i % 3); }
  return snap();
}
function paintPillar(hgt, seed) {
  const st = ramp('#c0b6b4'), gr = ramp('#3d8a62'), I = rotY(0);
  R.begin(1, .28);
  R.ell([0, 2, 0], I, [15, 4, 15], st, 1); R.ell([0, 6, 0], I, [12.5, 4, 12.5], st, 2);
  for (let y = 7; y < hgt; y += 1) { const f = y % 13 < 1; R.ell([0, y, 0], I, [f ? 8.2 : 9.4, 1.2, f ? 8.2 : 9.4], st, 3); }
  R.ell([0, hgt, 0], I, [9.4, 1.4, 9.4], ramp('#ded3c4'), 4);
  if (hgt > 50) { R.ell([0, hgt + 3, 0], I, [13, 3.6, 13], st, 5); R.ell([0, hgt + 7, 0], I, [15, 2.6, 15], ramp('#ded3c4'), 6); }
  for (let i = 0; i < 9; i++) { const a = h2(seed, i) * 2.6 + .3; R.ell([Math.cos(a) * 9.5, 6 + h2(i, seed) * hgt * .75, Math.sin(a) * 9.5], I, [3.4, 3, 2.4], gr, 7); }
  return snap();
}
function paintRock(seed) {
  R.begin(1, .5); const st = ramp('#8e8aa0'), I = rotY(seed * 40);
  for (let i = 0; i < 5; i++) R.ell([(h2(seed, i) - .5) * 20, 3 + h2(i, seed) * 5, (h2(seed, i + 9) - .5) * 12], I, [6 + h2(i, 3) * 5, 5 + h2(i, 4) * 5, 6], i ? st : ramp('#4c9468'), i);
  return snap();
}
function paintBush(c, seed) {
  R.begin(1, .6); const m = ramp(c);
  for (let i = 0; i < 8; i++) R.ell([(h2(seed, i) - .5) * 32, 5 + h2(i, seed) * 8, (h2(seed, i + 9) - .5) * 16], rotY(0), [9, 7, 8], m, i);
  return snap();
}
// Eight frames of a stone ring with a turning vortex
function paintPortal() {
  const st = ramp('#aaa2b4'), gem = ramp('#66e6e0'), I = rotY(0), vort = ramps(['#0c2b4a', '#125a78', '#1f98a4', '#5fe0d2', '#e2fff2']);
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

function buildWorld() {
  const trees = [['#ee7f68', 1], ['#2f8d78', 2], ['#f2a86a', 3], ['#e4685f', 4], ['#3fa07c', 5]].map(a => paintTree(...a));
  const bushes = [['#35927a', 1], ['#f08e74', 2], ['#4aa678', 3]].map(a => paintBush(...a)), rocks = [1, 2, 3].map(paintRock);
  const props = [], put = (cv, x, z, sh) => props.push({ cv, x, z, sh });
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.283; put(paintPillar([70, 34, 62, 18, 70, 26, 48, 70][i], i + 1), Math.cos(a) * 212, Math.sin(a) * 212, 17); }
  for (let i = 0; i < 62; i++) {
    const a = i * 2.39996, r = 318 + h2(i, 3) * 200, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.02;
    if (Math.abs(x) < 80 && z < 0 && z > -420) continue;
    if ((z > 90 && Math.abs(x - Math.sin(z / 90) * 34) < 62) || (x < -100 && Math.abs(z - 40 - x * .12) < 50)) continue;
    put(trees[Math.floor(h2(i, 8) * 5)], x, z, 30);
  }
  for (let i = 0; i < 34; i++) { const a = i * 1.7 + 1, r = 278 + h2(i, 13) * 70, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 70 || Math.abs(z - 40) < 45) continue; put(i % 4 === 0 ? rocks[i % 3] : bushes[i % 3], x, z, 15); }
  const pillars = props.filter(p => p.sh === 17);
  const portal = { frames: paintPortal(), x: 0, z: -258, sh: 46 };
  props.push(portal);
  return { ground: paintGround(), props, pillars, portal };
}
