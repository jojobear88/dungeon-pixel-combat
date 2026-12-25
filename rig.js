// 3D skeleton -> pixel sprite. No image files: every body part is a small solid
// drawn into a low-resolution buffer with a depth test, four-tone shading and an outline.
//
// Space: x = right on screen when facing the camera, y = up, z = towards the camera.
// Yaw 0 faces the camera. A character's own left is +x.

const S = .6, C = .8;            // camera pitch: sin and cos
const RW = 224, RH = 224;        // sprite buffer
const OX = 112, OY = 164;        // where the feet land in it
const D2R = Math.PI / 180;

// ---------- vectors and 3x3 frames (three axis vectors) ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const wrap = d => { d = (d + 180) % 360; return (d < 0 ? d + 360 : d) - 180; };

const rotY = d => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [[c, 0, -s], [0, 1, 0], [s, 0, c]]; };
const rotX = d => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [[1, 0, 0], [0, c, s], [0, -s, c]]; };
const rotZ = d => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [[c, s, 0], [-s, c, 0], [0, 0, 1]]; };
const app = (M, v) => [
  M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2],
  M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2],
  M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];
const mm = (A, B) => [app(A, B[0]), app(A, B[1]), app(A, B[2])];

// ---------- colour ----------
const pack = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const px = h => pack(...hex(h));
// deep, shade, base, light: shadows lean violet, highlights lean warm
function ramp(h) {
  const b = hex(h);
  const dark = blend(b.map(v => v * .5), [38, 24, 78], .38), shade = blend(b.map(v => v * .78), [66, 48, 120], .2);
  return [pack(...dark), pack(...shade), pack(...b), pack(...blend(b, [255, 250, 226], .36))];
}
const ramps = list => list.map(px);

// ---------- raster ----------
const Lw = norm([-.52, .74, .5]);
const LX = Lw[0], LY = Lw[1] * C - Lw[2] * S, LZ = Lw[1] * S + Lw[2] * C;

const R = {
  col: new Uint32Array(RW * RH), dep: new Float32Array(RW * RH), id: new Uint8Array(RW * RH),
  k: 1, rough: 0, x0: RW, y0: RH, x1: 0, y1: 0,
  cv: Object.assign(document.createElement('canvas'), { width: RW, height: RH }),

  begin(k = 1, rough = 0) {
    this.k = k; this.rough = rough;
    this.col.fill(0); this.dep.fill(-1e9);
    this.x0 = RW; this.y0 = RH; this.x1 = 0; this.y1 = 0;
  },
  box(x0, y0, x1, y1) {
    x0 = Math.max(1, Math.floor(x0)); y0 = Math.max(1, Math.floor(y0));
    x1 = Math.min(RW - 2, Math.ceil(x1)); y1 = Math.min(RH - 2, Math.ceil(y1));
    if (x0 < this.x0) this.x0 = x0; if (y0 < this.y0) this.y0 = y0;
    if (x1 > this.x1) this.x1 = x1; if (y1 > this.y1) this.y1 = y1;
    return [x0, y0, x1, y1];
  },
  tone(l, x, y) {
    if (this.rough) l += (((x >> 1) * 73856093 ^ (y >> 1) * 19349663) & 255) / 255 * this.rough - this.rough / 2;
    return l > .74 ? 3 : l > .2 ? 2 : l > -.3 ? 1 : 0;
  },
  ball(p, r, m, id) {
    const k = this.k, cx = OX + p[0] * k, cy = OY - (p[1] * C - p[2] * S) * k, cd = (p[1] * S + p[2] * C) * k;
    r *= k; const r2 = r * r, [x0, y0, x1, y1] = this.box(cx - r, cy - r, cx + r, cy + r);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + .5 - cx, dy = cy - y - .5, q = r2 - dx * dx - dy * dy;
      if (q < 0) continue;
      const nz = Math.sqrt(q), i = y * RW + x, d = cd + nz;
      if (d <= this.dep[i]) continue;
      this.dep[i] = d; this.id[i] = id;
      this.col[i] = m[this.tone((dx * LX + dy * LY + nz * LZ) / r, x, y)];
    }
  },
  // Ellipsoid. m is a ramp, or a function of the point on the unit sphere that returns a ramp.
  ell(p, M, a, m, id) {
    const k = this.k, cx = OX + p[0] * k, cy = OY - (p[1] * C - p[2] * S) * k, cd = (p[1] * S + p[2] * C) * k;
    const r = Math.max(...a) * k, V = M.map((v, i) => { const q = 1 / (a[i] * k); return [v[0] * q, (v[1] * C - v[2] * S) * q, (v[1] * S + v[2] * C) * q]; });
    const A = V[0][2] ** 2 + V[1][2] ** 2 + V[2][2] ** 2, fn = typeof m === 'function', q = [0, 0, 0];
    const [x0, y0, x1, y1] = this.box(cx - r, cy - r, cx + r, cy + r);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + .5 - cx, dy = cy - y - .5;
      const a0 = dx * V[0][0] + dy * V[0][1], a1 = dx * V[1][0] + dy * V[1][1], a2 = dx * V[2][0] + dy * V[2][1];
      const B = a0 * V[0][2] + a1 * V[1][2] + a2 * V[2][2], disc = B * B - A * (a0 * a0 + a1 * a1 + a2 * a2 - 1);
      if (disc < 0) continue;
      const t = (Math.sqrt(disc) - B) / A, i = y * RW + x, d = cd + t;
      if (d <= this.dep[i]) continue;
      q[0] = a0 + V[0][2] * t; q[1] = a1 + V[1][2] * t; q[2] = a2 + V[2][2] * t;
      const mat = fn ? m(q) : m;
      if (!mat) continue;
      const nx = V[0][0] * q[0] + V[1][0] * q[1] + V[2][0] * q[2], ny = V[0][1] * q[0] + V[1][1] * q[1] + V[2][1] * q[2], nz = V[0][2] * q[0] + V[1][2] * q[1] + V[2][2] * q[2];
      this.dep[i] = d; this.id[i] = id;
      this.col[i] = mat[this.tone((nx * LX + ny * LY + nz * LZ) / Math.hypot(nx, ny, nz), x, y)];
    }
  },
  // Tapered limb. m may be a function of the position along it (0..1).
  limb(a, b, r0, r1, m, id) {
    const n = Math.max(1, Math.ceil(len(sub(b, a)) * this.k / 1.1)), fn = typeof m === 'function';
    for (let i = 0; i <= n; i++) { const t = i / n; this.ball(mix3(a, b, t), mix(r0, r1, t), fn ? m(t) : m, id); }
  },
  path(pts, r0, r1, m, id) {
    const n = pts.length - 1, fn = typeof m === 'function';
    for (let i = 0; i < n; i++) this.limb(pts[i], pts[i + 1], mix(r0, r1, i / n), mix(r0, r1, (i + 1) / n), fn ? t => m((i + t) / n) : m, id);
  },
  tri(a, b, c, m, id) {
    const k = this.k, P = [a, b, c].map(p => [OX + p[0] * k, OY - (p[1] * C - p[2] * S) * k, (p[1] * S + p[2] * C) * k]);
    const [[ax, ay, ad], [bx, by, bd], [cx, cy, cd]] = P, area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < .01) return;
    const u = sub(b, a), v = sub(c, a);
    let n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    if (n[1] * S + n[2] * C < 0) n = mul(n, -1);
    const l = dot(n, Lw);
    const [x0, y0, x1, y1] = this.box(Math.min(ax, bx, cx) - .5, Math.min(ay, by, cy) - .5, Math.max(ax, bx, cx) + .5, Math.max(ay, by, cy) + .5);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + .5, Y = y + .5;
      const w1 = ((X - ax) * (cy - ay) - (cx - ax) * (Y - ay)) / area, w2 = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / area, w0 = 1 - w1 - w2;
      if (w0 < -.03 || w1 < -.03 || w2 < -.03) continue;
      const i = y * RW + x, d = w0 * ad + w1 * bd + w2 * cd;
      if (d <= this.dep[i]) continue;
      this.dep[i] = d; this.id[i] = id; this.col[i] = m[this.tone(l, x, y)];
    }
  },
  quad(a, b, c, d, m, id) { this.tri(a, b, c, m, id); this.tri(a, c, d, m, id); },
  // Flat pixels stamped on a surface: eyes, marks. rows is a list of strings, key maps letters to colours.
  stamp(p, rows, key, slack = 3) {
    const k = this.k, s = Math.max(1, Math.round(k)), w = rows[0].length;
    const sx = Math.round(OX + p[0] * k - w * s / 2), sy = Math.round(OY - (p[1] * C - p[2] * S) * k - rows.length * s / 2), d = (p[1] * S + p[2] * C) * k;
    rows.forEach((row, j) => { for (let c = 0; c < w; c++) {
      const col = key[row[c]]; if (!col) continue;
      for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) {
        const x = sx + c * s + u, y = sy + j * s + v, i = y * RW + x;
        if (x < 1 || y < 1 || x > RW - 2 || y > RH - 2 || !this.col[i] || this.dep[i] > d + slack * k) continue;
        this.col[i] = col;
      }
    } });
  },
  // Outline, inner contour lines, then into the shared canvas.
  end(flash = 0) {
    const { col, dep, id } = this, W = RW;
    const g = this.cv.getContext('2d'), im = this.im ||= g.createImageData(RW, RH), out = this.out ||= new Uint32Array(im.data.buffer);
    out.fill(0);
    const x0 = Math.max(1, this.x0 - 1), y0 = Math.max(1, this.y0 - 1), x1 = Math.min(RW - 2, this.x1 + 1), y1 = Math.min(RH - 2, this.y1 + 1);
    const dim = (c, f) => pack(((c & 255) * f + 20 * (1 - f)) | 0, ((c >> 8 & 255) * f + 12 * (1 - f)) | 0, ((c >> 16 & 255) * f + 40 * (1 - f)) | 0);
    const gap = 2.6 * Math.max(1, this.k * .8);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, c = col[i];
      if (!c) {
        const n = col[i - 1] || col[i + 1] || col[i - W] || col[i + W];
        if (n) out[i] = flash ? 0xffffffff : dim(n, .2);
        continue;
      }
      if (flash) { out[i] = flash; continue; }
      const d = dep[i] + gap, me = id[i];
      const edge = (col[i - 1] && id[i - 1] !== me && dep[i - 1] > d) || (col[i + 1] && id[i + 1] !== me && dep[i + 1] > d) ||
        (col[i - W] && id[i - W] !== me && dep[i - W] > d) || (col[i + W] && id[i + W] !== me && dep[i + W] > d);
      out[i] = edge ? dim(c, .42) : c;
    }
    g.putImageData(im, 0, 0);
    return this.cv;
  },
};

// ---------- skeleton ----------
// Hands are polar around the neck (angle 0 = straight ahead, + = own left), so swings sweep in true arcs.
const REST = {
  x: 0, y: -1, z: 0, hy: 0, ty: 0, tp: 4, tr: 0, ny: 0, np: -10,
  ra: -75, rr: 9, rh: -9, la: 75, lr: 9, lh: -9, wa: -60, wp: -20, two: 0,
  rfx: -4, rfy: 0, rfz: 0, lfx: 4, lfy: 0, lfz: 0, sp: 0, up: 0,
};
const PK = Object.keys(REST);
const DIM = { hip: 12, torso: 9, sw: 7, hw: 3.2, arm: 6.2, fore: 6.2, thigh: 6.2, shin: 6, head: 8.4, grip: -9 };

const lerpPose = (a, b, t) => { const o = {}; for (const k of PK) o[k] = a[k] + (b[k] - a[k]) * t; return o; };

function ik(a, b, l1, l2, pole) {
  let v = sub(b, a), d = len(v) || .01;
  const max = (l1 + l2) * .995;
  if (d > max) { v = mul(v, max / d); d = max; b = add(a, v); }
  const u = mul(v, 1 / d), c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * d), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
  const q = norm(mad(pole, u, -dot(pole, u)));
  return [mad(mad(a, u, c), q, h), b];
}

function solve(p, yaw, dim) {
  const B = rotY(yaw + p.sp), J = { B };
  J.P = add(app(B, [p.x, 0, p.z]), [0, dim.hip + p.y + p.up, 0]);
  J.HM = mm(B, rotY(p.hy));
  J.TM = mm(mm(B, rotY(p.ty)), mm(rotX(p.tp), rotZ(p.tr)));
  J.HD = mm(mm(B, rotY(p.ny)), mm(rotX(p.np), rotZ(p.tr * .4)));
  J.T = add(J.P, app(J.TM, [0, dim.torso * .62, 0]));
  J.N = add(J.P, app(J.TM, [0, dim.torso + 1, 0]));
  J.H = add(J.N, app(J.HD, [0, dim.head, dim.hz || .8]));
  const w = p.wp * D2R, wa = p.wa * D2R;
  J.W = app(B, [Math.sin(wa) * Math.cos(w), Math.sin(w), Math.cos(wa) * Math.cos(w)]);
  J.WL = app(B, [-Math.sin(wa) * Math.cos(w), Math.sin(w), Math.cos(wa) * Math.cos(w)]); // the off-hand blade mirrors the main one
  const hand = (a, r, h) => add(J.N, app(B, [Math.sin(a * D2R) * r, h, Math.cos(a * D2R) * r]));
  J.rs = add(J.N, app(J.TM, [-dim.sw, -1.6, 0])); J.ls = add(J.N, app(J.TM, [dim.sw, -1.6, 0]));
  [J.re, J.r] = ik(J.rs, hand(p.ra, p.rr, p.rh), dim.arm, dim.fore, app(J.TM, [-.7, -.7, -.5]));
  let lt = hand(p.la, p.lr, p.lh);
  if (p.two > 0) lt = mix3(lt, mad(J.r, J.W, dim.grip), p.two);
  [J.le, J.l] = ik(J.ls, lt, dim.arm, dim.fore, app(J.TM, [.7, -.7, -.5]));
  J.rp = add(J.P, app(J.HM, [-dim.hw, 0, 0])); J.lp = add(J.P, app(J.HM, [dim.hw, 0, 0]));
  const foot = (x, y, z) => add(app(B, [x, 0, z]), [0, y + 1.6 + p.up, 0]);
  [J.rk, J.rf] = ik(J.rp, foot(p.rfx, p.rfy, p.rfz), dim.thigh, dim.shin, app(B, [-.25, .1, 1]));
  [J.lk, J.lf] = ik(J.lp, foot(p.lfx, p.lfy, p.lfz), dim.thigh, dim.shin, app(B, [.25, .1, 1]));
  return J;
}

// ---------- key-framed clips ----------
const EASE = { l: t => t, s: t => t * t * (3 - 2 * t), o: t => 1 - (1 - t) ** 3, i: t => t * t * t, b: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
// keys: [time, changes, ease]. Changes build on the key before, starting at the stance.
function clip(stance, def) {
  let p = { ...stance };
  def.keys = def.keys.map(([t, ch, e = 's']) => [t, p = ch === 0 ? { ...stance, sp: p.sp } : { ...p, ...ch }, EASE[e]]);
  def.dur = def.keys.at(-1)[0];
  return def;
}
function sample(def, t, from) {
  let a = from, t0 = 0;
  for (const [t1, p, e] of def.keys) {
    if (t <= t1) return lerpPose(a, p, e(clamp((t - t0) / (t1 - t0 || 1), 0, 1)));
    a = p; t0 = t1;
  }
  return { ...a };
}

// ---------- cloth, tails and hair: points that follow with delay ----------
class Chain {
  constructor(n, seg, dir, stiff = .14, damp = .84) { Object.assign(this, { n, seg, dir, stiff, damp }); this.p = null; }
  // dir(i) gives the resting direction of segment i in the character's frame
  tick(anchor, B, shift, time) {
    if (!this.p) { this.p = [anchor]; for (let i = 1; i <= this.n; i++) this.p.push(mad(this.p[i - 1], app(B, norm(this.dir(i, time))), this.seg)); this.o = this.p.map(v => v); }
    this.p[0] = anchor;
    for (let i = 1; i <= this.n; i++) {
      const cur = sub(this.p[i], shift), old = sub(this.o[i], shift), rest = mad(this.p[i - 1], app(B, norm(this.dir(i, time))), this.seg);
      // shift takes out the character's own step, so the points lag behind in the world
      let q = add(cur, mul(sub(cur, old), this.damp));
      q = mix3(q, rest, this.stiff);
      q = mad(this.p[i - 1], norm(sub(q, this.p[i - 1])), this.seg);
      if (q[1] < 1) q[1] = 1;
      this.o[i] = cur; this.p[i] = q;
    }
  }
}

// Skirts, jacket hems, long coats and capes are all one open cone around the hips.
function skirt(c, M, o, e, feet) {
  const n = o.n || 12, gap = o.gap || 0, rows = [[], [], []], from = o.from ?? gap, to = o.to ?? 360 - gap;
  const down = norm(add([0, -1, 0], mul(M[1], -.7))), spin = 1 + e.whirl * .9;
  for (let i = 0; i <= n; i++) {
    const a = (from + (to - from) * i / n) * D2R, dir = app(M, [Math.sin(a) * o.rx, 0, Math.cos(a) * o.rz]), out = norm(dir);
    const wave = Math.sin(e.time * 5 + i * 1.3) * .35, top = add(c, dir);
    let push = 0;
    for (const f of feet || []) { const v = sub(f, c); v[1] = 0; const reach = dot(v, out) + 2 - len(dir) * (1 + o.flare); if (reach > push) push = reach; }
    const bot = add(mad(mad(top, down, o.len * (1 - e.whirl * .35)), dir, o.flare * spin + wave * .06), mad(mul(e.lag, o.len / 14), out, push * .8));
    if (bot[1] < 1) bot[1] = 1;
    rows[0].push(top); rows[2].push(bot);
    rows[1].push(add(mix3(top, bot, .5), mul(e.lag, -o.len / 60)));
  }
  for (let v = 0; v < 2; v++) for (let i = 0; i < n; i++) {
    const m = o.mat(from + (to - from) * (i + .5) / n, v);
    if (m) R.quad(rows[v][i], rows[v][i + 1], rows[v + 1][i + 1], rows[v + 1][i], m, o.id);
  }
}
