// Who is in the fight: looks, stances, attack clips. Skills keep the names from the main game's data.
{
const K = {
  dark: ramp('#2b2838'), white: ramp('#f3efe6'), cream: ramp('#f1dfbf'), steel: ramp('#c9d6e6'), gold: ramp('#e6ae4a'), leather: ramp('#6b4a38'), wood: ramp('#7d5a4d'),
  orange: ramp('#f09a3e'), stripe: ramp('#4a3230'), beard: ramp('#7d4a33'), nose: ramp('#b8605a'),
  blue: ramp('#2f79c4'), navy: ramp('#333c5c'),
  bear: ramp('#719148'), bearD: ramp('#3c3b35'), coat: ramp('#f1e9e1'), lining: ramp('#2f7a5c'), shirt: ramp('#403c42'), olive: ramp('#8f9079'), red: ramp('#c23b45'),
  wolf: ramp('#a9c4d8'), royal: ramp('#2c4ea8'), wave: ramp('#58b6e6'), gem: ramp('#69e3f2'), tuft: ramp('#e0e9ef'),
  fox: ramp('#eba964'), foxD: ramp('#8a5642'), hair: ramp('#f6e3bd'), green: ramp('#3f8067'), corset: ramp('#ae6233'), bow: ramp('#6a4a40'),
};
const ink = px('#231a33'), shine = px('#ffffff');
const sides = [-1, 1];
const at = J => (x, y, z) => add(J.H, app(J.HD, [x, y, z]));

function eyes(J, e, o) {
  const h = at(J), key = { k: ink, w: shine, a: px(o.iris), b: px(o.light), s: px(o.brow || '#231a33') };
  for (const s of sides) {
    const n = app(J.HD, [s * .55, 0, 1]), face = n[1] * S + n[2] * C;
    if (face < .25) continue;
    const outer = s * J.HD[0][0] > 0, wide = face > .62;
    let rows = e.blink ? ['  ', 'kk', '  '] : e.fierce ? ['kk', 'wa', 'wb'] : ['kk', 'wa', 'ab'];
    if (!e.blink && outer) rows = rows.map(r => r[1] + r[0]);
    if (!wide) rows = rows.map(r => r.replace('w', '')[0]);
    if (o.brow) rows = [wide ? 'ss' : 's', ...rows];
    R.stamp(h(s * o.x, o.y, o.z), rows, key, 3.5);
  }
}
function body(J, e, c) {
  const b = c.bulk || 1, fwd = J.B[2];
  for (const [hip, knee, foot, id] of [[J.rp, J.rk, J.rf, 1], [J.lp, J.lk, J.lf, 3]]) {
    R.limb(hip, knee, 3.5 * b, 3 * b, c.pants, id);
    R.limb(knee, foot, 3 * b, 2.4 * b, c.shin || c.pants, id);
    R.ell(add(foot, mul(fwd, 1.2)), J.B, [2.6 * b, 2.1, 4 * b], c.boot, id + 1);
  }
  R.ell(J.P, J.HM, [5.8 * b, 4.4, 4.7 * b], c.pants, 1);
  R.ell(J.T, J.TM, [7.4 * b, 7.2, 5.4 * b], c.torso, 5);
  for (const [sh, el, ha, id] of [[J.rs, J.re, J.r, 6], [J.ls, J.le, J.l, 8]]) {
    R.limb(sh, el, 3.2 * b, 2.7 * b, c.up, id);
    R.limb(el, ha, 2.7 * b, 2.2 * b, c.fore, id);
    R.ball(ha, (c.fist || 2.6) * b, c.hand, id + 1);
  }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const tailDir = (up, sway = 14) => (i, t) => [Math.sin(t * 2.4 - i * .7) * sway / 60, up(i), -1];

// ---------- heroes ----------
const HEROES = {
  kosu: {
    name: 'Kosu', el: 'fire', rare: 5, kin: 'Hổ · hệ Hỏa · kiếm', hue: '#f0742f', fx: ramps(['#fff6c9', '#ffd24f', '#ff8a2b', '#e0432a', '#8a1f3a']),
    hp: 320, speed: 118, reach: [3, 21], dim: DIM,
    stance: { ty: -28, hy: -22, tp: 7, ny: -4, ra: -78, rr: 10, rh: -9, la: 38, lr: 9, lh: -8, wa: -118, wp: -32, rfx: -5, rfz: -4, lfx: 4.5, lfz: 4 },
    chains: { tail: ['P', [0, -1, -4], 7, 3, tailDir(i => i < 2 ? -.7 : i < 5 ? .25 : 1.3), .16] },
    draw(J, e) {
      const h = at(J);
      body(J, e, {
        bulk: 1.08, pants: K.white, boot: K.dark, hand: K.orange,
        torso: q => q[2] > 0 && Math.abs(q[0]) < .34 ? K.navy : q[2] > 0 && Math.abs(q[0]) < .5 ? K.white : K.blue,
        up: t => t > .82 ? K.white : K.blue, fore: t => t > .82 ? K.navy : (t * 5 | 0) % 2 ? K.stripe : K.orange,
      });
      R.ell(J.P, J.HM, [6.7, 1.6, 5.5], K.leather, 5);
      skirt(add(J.P, app(J.HM, [0, 3.4, 0])), J.HM, { rx: 7.2, rz: 5.4, len: 8, flare: .22, gap: 28, id: 10, mat: a => a < 48 || a > 312 ? K.white : K.blue }, e, [J.rk, J.lk]);
      R.ell(add(J.N, app(J.TM, [0, -.4, -3.4])), J.TM, [5.6, 3, 3.4], K.blue, 11);
      R.path(e.ch.tail.p, 1.9, 1.5, t => (t * 8 | 0) % 2 ? K.stripe : K.orange, 12);
      R.ell(J.H, J.HD, [9.4, 8.6, 8.6], q => {
        const x = Math.abs(q[0]), y = q[1];
        if (q[2] > 0) return y < -.28 || (x > .62 && y < .12) ? K.white : (y > .34 && y < .47 && x < .3) || (y > .56 && y < .68 && x < .2) || (x > .72 && y > .28 && y < .42) ? K.stripe : K.orange;
        return Math.sin(y * 11) > .55 ? K.stripe : K.orange;
      }, 13);
      R.ell(h(0, -6.4, 4.6), J.HD, [4.6, 2.7, 3.6], K.beard, 13);
      R.ell(h(0, -3.6, 7.2), J.HD, [3.5, 2.4, 2.7], K.white, 13);
      R.ball(h(0, -2.2, 9.7), 1.15, K.nose, 14);
      for (const s of sides) {
        R.ell(h(s * 7.2, 7, -.6), J.HD, [3.1, 3.2, 1.7], q => q[2] > .3 && Math.hypot(q[0], q[1]) < .62 ? K.white : K.stripe, 15);
        R.limb(h(s * 7.4, -3, 2), h(s * 11, -5.4, .6), 2.3, .4, K.white, 13);
        R.limb(h(s * 7.8, -.4, 1), h(s * 11, -1.6, -.4), 1.9, .4, K.white, 13);
      }
      for (const [a, b, r] of [[[0, 7.2, 3.5], [-3.8, 12.4, 5], 2.8], [[1.5, 7.4, 1.5], [1.8, 13.6, 2.4], 2.9], [[2.6, 7, 3], [6, 10.8, 4.6], 2.3], [[0, 7, -2], [-.6, 11.8, -4], 2.8]]) R.limb(h(...a), h(...b), r, .5, K.white, 16);
      eyes(J, e, { x: 3.9, y: .2, z: 8, iris: '#7a4bc4', light: '#c79bf2' });
      const g = norm(cross(J.W, [0, 1, .01])), w = J.W;
      R.limb(mad(J.r, w, -3), mad(J.r, w, 2), .9, .9, K.leather, 17);
      R.limb(mad(mad(J.r, w, 2.6), g, -2.8), mad(mad(J.r, w, 2.6), g, 2.8), .9, .9, K.gold, 17);
      R.limb(mad(J.r, w, 3.4), mad(J.r, w, 21), 1.6, .7, K.steel, 18);
    },
    combo: [
      { cancel: .23, trail: [.05, .2], move: [[.04, .17, 20]], hits: [{ t: .1, r: 40, arc: 95, dmg: 16, kb: 70 }],
        keys: [[.06, { ra: -125, rr: 11, rh: -3, wa: -172, wp: 22, ty: -48, hy: -30, y: -2.5, tp: 4 }], [.17, { ra: 52, rr: 11.5, rh: -7, wa: 118, wp: -8, ty: 42, hy: 18, ny: 8, tp: 13, la: 135, lr: 10, y: -3.4, z: 3, lfz: 9, lfx: 5, rfz: -7 }, 'o'], [.27, { ra: 68, wa: 142, ty: 48 }, 'o'], [.46, 0]] },
      { cancel: .23, trail: [.05, .2], move: [[.04, .17, 20]], hits: [{ t: .1, r: 40, arc: 95, dmg: 17, kb: 70 }],
        keys: [[.06, { ra: 74, rr: 9, rh: -4, wa: 165, wp: 16, ty: 50, hy: 26, y: -3, la: 120 }], [.17, { ra: -98, rr: 12, rh: -5, wa: -132, wp: 6, ty: -46, hy: -24, ny: -10, tp: 12, la: 60, lr: 10, y: -3.2, z: 3, lfz: -7, rfz: 9, rfx: -5 }, 'o'], [.27, { ra: -110, wa: -152, ty: -52 }, 'o'], [.46, 0]] },
      { cancel: .36, trail: [.07, .32], move: [[.06, .3, 34]], hits: [{ t: .13, r: 42, arc: 180, dmg: 14, kb: 50 }, { t: .25, r: 42, arc: 180, dmg: 16, kb: 110 }],
        keys: [[.08, { ra: -118, rr: 11, rh: -5, wa: -165, wp: 6, ty: -52, hy: -34, y: -4, tp: 8 }], [.31, { sp: 360, ra: 20, rr: 12, rh: -6, wa: 62, wp: 2, ty: 30, hy: 12, la: 120, lr: 11, y: -3.5, lfz: 6, rfz: -6, up: 0 }, 's'], [.4, { ra: 46, wa: 96, ty: 40 }, 'o'], [.6, 0]] },
      { cancel: .52, trail: [.17, .33], move: [[.04, .27, 44]], hits: [{ t: .27, r: 46, arc: 75, dmg: 44, kb: 210, stop: .11, big: 1 }], fx: [[.27, 'slam']],
        keys: [[.15, { up: 13, y: 0, ra: -14, rr: 6, rh: 9, wa: -8, wp: 138, ty: -10, hy: 0, tp: -12, np: 4, la: 60, lr: 9, lh: 3, lfz: 4, lfy: 4, rfz: -5, rfy: 3 }, 'o'], [.26, { up: 0, y: -5.5, z: 4, ra: -6, rr: 12, rh: -10, wa: 0, wp: -24, tp: 30, np: -22, ty: 10, la: 125, lr: 11, lh: -3, lfz: 11, lfy: 0, lfx: 5, rfz: -8, rfy: 0, rfx: -5 }, 'i'], [.44, { tp: 26, y: -5 }, 'o'], [.68, 0]] },
    ],
    s1: { name: 'Than hồng', cd: 3.5, cancel: .34, fx: [[.18, 'ember']],
      keys: [[.12, { la: 118, lr: 9, lh: -1, ty: 38, hy: 14, ra: -100, wa: -150, wp: -28, y: -2.4 }], [.21, { la: -8, lr: 12, lh: 0, ty: -34, hy: -16, tp: 14, lfz: 8, rfz: -7, z: 2 }, 'o'], [.34, { la: -14 }], [.54, 0]] },
    s2: { name: 'Song Sao chổi', cd: 7, cancel: .66, inv: 1, trail: [.08, .58], move: [[.1, .22, 74], [.36, .48, 74]], turn: .32, ghost: [[.08, .24], [.34, .5]],
      hits: [{ t: .15, r: 44, arc: 180, dmg: 30, kb: 60, stop: .07 }, { t: .41, r: 46, arc: 180, dmg: 46, kb: 170, stop: .11, big: 1 }], fx: [[.1, 'comet'], [.36, 'comet']],
      keys: [[.1, { ra: -120, rr: 11, rh: -5, wa: -170, wp: 6, ty: -50, hy: -30, y: -5, tp: 18, lfz: 7, rfz: -8 }], [.22, { ra: 60, rr: 12, wa: 125, wp: 0, ty: 46, hy: 20, tp: 24, lfz: 10, rfz: -9 }, 'o'], [.35, { ra: 78, wa: 168, ty: 54, y: -5 }], [.48, { ra: -98, rr: 12, wa: -130, wp: 10, ty: -48, hy: -24, lfz: -8, rfz: 10 }, 'o'], [.62, { ra: -108, wa: -150 }, 'o'], [.86, 0]] },
    ult: { name: 'Vòng Lửa', cancel: 1.3, inv: 1, trail: [.12, 1.16], move: [[.15, 1.1, 96]], fx: [[.14, 'firering'], [1.16, 'inferno']],
      hits: [.2, .34, .48, .62, .76, .9, 1.04].map(t => ({ t, r: 58, arc: 180, dmg: 24, kb: -40, stop: .025 })).concat({ t: 1.17, r: 92, arc: 180, dmg: 130, kb: 260, stop: .16, big: 1 }),
      keys: [[.12, { ra: -120, rr: 11, wa: -165, wp: 0, ty: -50, y: -5, tp: 8 }], [1.02, { sp: 1440, ra: -60, rr: 12.4, rh: -5, wa: -52, wp: 4, la: 100, lr: 12, lh: -4, ty: 0, y: -2, up: 5 }, 'l'], [1.1, { sp: 1440, up: 12, ra: -10, rr: 6, rh: 9, wp: 130, wa: 0, tp: -10 }, 'o'], [1.17, { up: 0, y: -6, ra: -4, rr: 12, rh: -11, wp: -28, tp: 32, np: -22, lfz: 11, rfz: -8 }, 'i'], [1.45, {}], [1.7, 0]] },
  },

  jinpei: {
    name: 'Jinpei', el: 'thunder', rare: 6, kin: 'Gấu · hệ Lôi · trượng', hue: '#6f8cff', fx: ramps(['#ffffff', '#c9ecff', '#74b4ff', '#6a63f0', '#37288f']),
    hp: 420, speed: 100, reach: [10, 24], dim: { ...DIM, sw: 8.6, hw: 3.9, arm: 6.8, fore: 6.8, torso: 10, grip: -8, head: 8.6 },
    stance: { ty: -20, hy: -14, tp: 4, ra: -62, rr: 12, rh: -8, la: 64, lr: 11, lh: -10, wa: -20, wp: 76, rfx: -5.4, rfz: -3, lfx: 5.4, lfz: 3 },
    chains: { hoodL: ['N', [3, -2, 4], 2, 2.4, () => [.1, -1, .25], .2], hoodR: ['N', [-3, -2, 4], 2, 2.4, () => [-.1, -1, .25], .2] },
    draw(J, e) {
      const h = at(J);
      body(J, e, {
        bulk: 1.26, pants: K.olive, shin: t => t < .3 ? K.dark : K.olive, boot: K.dark, hand: K.dark, fist: 2.5,
        torso: q => q[2] > .1 && Math.abs(q[0]) < .6 ? (q[1] > .74 ? K.cream : K.shirt) : K.coat,
        up: t => t < .16 ? K.red : K.coat, fore: K.coat,
      });
      R.ell(J.P, J.HM, [7.6, 1.6, 6.3], K.dark, 5);
      skirt(add(J.P, app(J.HM, [0, 4.5, 0])), J.HM, { rx: 9.3, rz: 6.6, len: 13.5, flare: .24, gap: 40, n: 14, id: 10, mat: () => K.coat }, e, [J.rk, J.lk, J.rf, J.lf]);
      R.ell(add(J.N, app(J.TM, [0, 0, -3])), J.TM, [8, 3.6, 4.6], q => q[1] > .35 ? K.lining : K.coat, 11);
      for (const c of ['hoodL', 'hoodR']) R.path(e.ch[c].p, .6, .6, K.lining, 11);
      R.ell(J.H, J.HD, [9.8, 8.7, 8.8], q => q[2] > .2 && q[1] < -.12 && Math.abs(q[0]) < .5 ? K.cream : q[2] > -.2 && q[1] < -.1 ? K.bearD : K.bear, 13);
      R.ell(h(0, -7, 4.2), J.HD, [5.4, 2.8, 4], K.bearD, 13);
      R.ell(h(0, -3.2, 7.6), J.HD, [4, 3, 3], K.cream, 13);
      R.ell(h(0, -1.7, 10.2), J.HD, [1.9, 1.3, 1], K.dark, 14);
      for (const s of sides) {
        R.ell(h(s * 7.4, 7, -.6), J.HD, [2.9, 2.9, 1.8], q => q[2] > .3 && Math.hypot(q[0], q[1]) < .55 ? K.cream : K.bear, 15);
        R.limb(h(s * 7.6, -3.5, 2), h(s * 10.6, -6, 1), 2.6, .5, K.bearD, 13);
      }
      for (const a of [[-2.5, 11, 1], [1, 11.6, .5], [4, 10.4, 1]]) R.limb(h(a[0] * .7, 7, 1), h(...a), 2.2, .5, K.bear, 13);
      eyes(J, e, { x: 4.2, y: .7, z: 8, iris: '#c8323c', light: '#ff8d7a', brow: '#efe6d0' });
      const f = app(J.HD, [0, .4, 1]);
      if (f[1] * S + f[2] * C > .3) R.stamp(h(.6, 5.6, 6.8), [' y', 'yy', 'y '], { y: px('#ffe14d') }, 3);
      const w = J.W;
      R.limb(mad(J.r, w, -13), mad(J.r, w, 18), .95, .95, K.wood, 17);
      R.ball(mad(J.r, w, -13), 1.4, K.gold, 17);
      const g = norm(cross(w, [.01, 1, .3])), top = mad(J.r, w, 21.5);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; R.ball(add(top, add(mul(g, Math.cos(a) * 3.6), mul(w, Math.sin(a) * 3.6))), 1, K.gold, 18); }
      R.ball(top, 2.1, K.gem, 19);
    },
    combo: [
      { cancel: .3, trail: [.08, .26], move: [[.06, .22, 14]], hits: [{ t: .15, r: 46, arc: 95, dmg: 20, kb: 100, stop: .06 }],
        keys: [[.09, { ra: -112, rr: 12, rh: -5, wa: -150, wp: 14, ty: -46, hy: -24, y: -2, two: .4 }], [.23, { ra: 34, rr: 13, rh: -7, wa: 92, wp: -4, ty: 42, hy: 16, tp: 12, y: -3, lfz: 8, rfz: -6 }, 'o'], [.34, { wa: 112 }, 'o'], [.56, 0]] },
      { cancel: .3, trail: [.08, .26], move: [[.06, .22, 14]], hits: [{ t: .15, r: 46, arc: 95, dmg: 21, kb: 100, stop: .06 }], fx: [[.16, 'spark']],
        keys: [[.09, { ra: 52, rr: 11, rh: -5, wa: 140, wp: 10, ty: 48, hy: 20, y: -3 }], [.23, { ra: -88, rr: 13, rh: -6, wa: -104, wp: 4, ty: -42, hy: -18, tp: 12, lfz: -6, rfz: 8 }, 'o'], [.34, { wa: -124 }, 'o'], [.56, 0]] },
      { cancel: .6, trail: [.18, .36], move: [[.06, .3, 26]], hits: [{ t: .31, r: 56, arc: 180, dmg: 52, kb: 210, stop: .12, big: 1 }], fx: [[.31, 'thunderslam']],
        keys: [[.18, { up: 9, y: 0, ra: -20, rr: 7, rh: 10, wa: -4, wp: 134, two: 1, ty: -6, tp: -14, np: 6, lfz: 4, lfy: 3, rfz: -4, rfy: 2 }, 'o'], [.3, { up: 0, y: -5.5, z: 4, ra: -8, rr: 13, rh: -9, wa: 0, wp: -18, tp: 30, np: -22, lfz: 10, lfy: 0, rfz: -7, rfy: 0 }, 'i'], [.52, {}], [.78, 0]] },
    ],
    s1: { name: 'Vòng Tĩnh điện', cd: 4, cancel: .42, fx: [[.24, 'staticring']],
      keys: [[.16, { ra: -100, rr: 11, rh: -2, wa: -130, wp: 40, ty: -36, la: 100, y: -2 }], [.26, { ra: -14, rr: 14, rh: -2, wa: 0, wp: 14, ty: 24, tp: 12, lfz: -4, rfz: 8 }, 'o'], [.42, {}], [.62, 0]] },
    s2: { name: 'Cánh Vàng', cd: 12, cancel: .7, inv: 1, fx: [[.3, 'goldenwing']],
      keys: [[.28, { ra: -40, rr: 10, rh: 6, wa: -10, wp: 88, la: 60, lr: 13, lh: 2, tp: -12, np: 2, ty: 0, hy: 0, up: 3 }, 'o'], [.66, { up: 4 }], [.9, 0]] },
    ult: { name: 'Sét Thiên đình', cancel: 1.5, inv: 1, fx: [[.35, 'heavenbolt']], hits: [],
      keys: [[.3, { ra: -30, rr: 9, rh: 9, wa: 0, wp: 90, la: 70, lr: 12, lh: 0, tp: -14, np: 6, ty: 0, hy: 0, up: 6, y: 0 }, 'o'], [1.3, { up: 9 }], [1.42, { up: 0, y: -5, ra: -20, rr: 12, rh: -9, wp: 86, tp: 20 }, 'i'], [1.6, {}], [1.85, 0]] },
  },

  karma: {
    name: 'Karma', el: 'metal', rare: 4, kin: 'Sói · hệ Kim · găng tay', hue: '#e6ae4a', fx: ramps(['#ffffff', '#fff0b8', '#f6c65b', '#c98436', '#5f4a78']),
    hp: 340, speed: 122, reach: [2, 7], fists: 1, dim: DIM,
    stance: { ty: -34, hy: -28, tp: 9, ny: -4, y: -2.4, ra: -26, rr: 7.5, rh: -4, la: 14, lr: 10.5, lh: -3, wa: 0, wp: 0, rfx: -5, rfz: -5, lfx: 4.5, lfz: 5 },
    chains: { tail: ['P', [0, -1, -4], 5, 3, tailDir(i => i < 2 ? -.5 : .5), .16], scarf: ['N', [3, -1, -4], 5, 3, (i, t) => [Math.sin(t * 5 - i) * .25, -.55, -1], .1], scarf2: ['N', [-2, -1, -4], 4, 3, (i, t) => [Math.cos(t * 5 - i) * .25, -.75, -1], .1] },
    draw(J, e) {
      const h = at(J);
      body(J, e, {
        bulk: 1.06, pants: K.white, boot: K.navy, hand: K.navy, fist: 3.3,
        torso: q => q[2] > .1 && Math.abs(q[0]) < .2 ? (q[1] > .05 ? K.white : K.royal) : q[2] > .1 && Math.abs(q[0]) < .4 && q[1] > .1 ? K.gold : K.royal,
        up: t => t < .25 ? K.gold : t < .6 ? K.royal : K.white, fore: t => t < .2 ? K.gold : t > .86 ? K.gold : K.navy,
      });
      for (const [a, b] of [[J.re, J.r], [J.le, J.l]]) R.ball(add(mix3(a, b, .62), [0, 2, .8]), 1.5, K.gem, 18);
      R.ell(J.P, J.HM, [6.6, 1.5, 5.4], K.navy, 5); R.ball(add(J.P, app(J.HM, [0, .4, 4.8])), 1.5, K.gold, 5);
      skirt(add(J.P, app(J.HM, [0, 2.6, 0])), J.HM, { rx: 6.8, rz: 5.4, len: 11, flare: .4, from: 95, to: 265, n: 10, id: 10, mat: (a, v) => v ? K.wave : K.royal }, e, [J.rk, J.lk]);
      R.path(e.ch.tail.p, 2.4, 1.2, t => t > .7 ? K.tuft : K.wolf, 12);
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; R.ball(add(J.N, app(J.TM, [Math.sin(a) * 5, .3 + Math.sin(i * 3) * .3, Math.cos(a) * 4.6])), 2.3, K.navy, 11); }
      R.path(e.ch.scarf.p, 2, 1.1, K.navy, 11); R.path(e.ch.scarf2.p, 1.9, 1, K.navy, 11);
      R.ell(J.H, J.HD, [9, 8.5, 8.6], q => q[2] > -.1 && q[1] < -.06 ? (q[0] > .55 && q[0] < .72 && q[1] > -.5 ? K.royal : K.white) : q[2] > .2 && q[0] > .56 && q[0] < .68 && q[1] < .2 ? K.royal : K.wolf, 13);
      R.ell(h(0, -3.4, 8), J.HD, [3.1, 2.4, 3.8], K.white, 13);
      R.ball(h(0, -2, 11.4), 1.15, K.dark, 14);
      for (const s of sides) {
        R.limb(h(s * 5.6, 6, -.5), h(s * 7.6, 13.6, -1), 3, .5, t => t > .55 ? K.navy : K.wolf, 15);
        R.limb(h(s * 5.8, 7, 1.4), h(s * 7.2, 11, .8), 1.3, .4, K.cream, 15);
        R.limb(h(s * 7, -3.4, 1), h(s * 10.6, -6.2, -1), 2.4, .4, K.white, 13);
        R.limb(h(s * 7.6, .4, -1), h(s * 10.8, -1.6, -3.6), 2.2, .4, K.wolf, 13);
      }
      for (const [a, b, c] of [[[0, 7, 3], [-3.6, 11, 5.4], K.tuft], [[1, 7.4, 2], [2.8, 12, 3.4], K.tuft], [[0, 6.6, -2], [0, 11.4, -4.6], K.wolf], [[0, 3.4, -6], [0, 5, -12], K.wolf], [[0, -1, -6.4], [0, -2.6, -12.4], K.royal], [[4, 1, -5.4], [6, 0, -10.6], K.wolf], [[-4, 1, -5.4], [-6, 0, -10.6], K.wolf]]) R.limb(h(...a), h(...b), 2.6, .5, c, 16);
      eyes(J, e, { x: 3.8, y: .2, z: 8, iris: '#1f8a94', light: '#7be6de' });
    },
    combo: [
      { cancel: .17, trail: [.03, .13], hand: 'l', move: [[.03, .1, 16]], hits: [{ t: .07, r: 34, arc: 60, dmg: 11, kb: 45, stop: .035 }],
        keys: [[.04, { la: 62, lr: 6, lh: -4, ty: 0 }], [.1, { la: -8, lr: 12.4, lh: -2.4, ty: -46, hy: -34, tp: 14, z: 3, ra: -44, rr: 6, lfz: 8 }, 'o'], [.16, {}], [.36, 0]] },
      { cancel: .17, trail: [.03, .13], hand: 'r', move: [[.03, .1, 16]], hits: [{ t: .07, r: 34, arc: 60, dmg: 12, kb: 45, stop: .035 }],
        keys: [[.04, { ra: -80, rr: 7, rh: -4, ty: -44 }], [.1, { ra: 8, rr: 12.4, rh: -2.4, ty: 44, hy: 20, tp: 14, z: 3, la: 56, lr: 6, rfz: 7, lfz: -4 }, 'o'], [.16, {}], [.36, 0]] },
      { cancel: .24, trail: [.05, .19], hand: 'l', move: [[.04, .15, 16]], hits: [{ t: .11, r: 36, arc: 90, dmg: 16, kb: 80, stop: .05 }],
        keys: [[.07, { la: 118, lr: 10, lh: -2, ty: 52, hy: 26, y: -3.4 }], [.16, { la: -46, lr: 11.4, lh: -1, ty: -52, hy: -30, ny: -14, tp: 10, ra: -80, rr: 8, lfz: 7, rfz: -6 }, 'o'], [.24, { la: -60 }], [.42, 0]] },
      { cancel: .4, trail: [.1, .28], hand: 'r', move: [[.06, .2, 24]], hits: [{ t: .17, r: 38, arc: 80, dmg: 24, kb: 60, launch: 190, stop: .08 }], fx: [[.17, 'uppercut']],
        keys: [[.11, { ra: -56, rr: 9, rh: -15, ty: -44, hy: -26, y: -6, tp: 20, la: 30, lr: 9, lfz: 7, rfz: -5 }], [.22, { ra: 2, rr: 9, rh: 10.5, ty: 40, hy: 20, y: 1, tp: -12, np: 6, up: 10, la: 110, lr: 9, lh: -10, lfz: 3, rfz: 1, rfy: 5 }, 'o'], [.34, { up: 6 }], [.44, { up: 0, y: -3, rfy: 0, rh: 2, rr: 8 }, 'i'], [.62, 0]] },
      { cancel: .54, trail: [.18, .32], hand: 'b', move: [[.14, .24, 36]], hits: [{ t: .23, r: 50, arc: 75, dmg: 46, kb: 290, stop: .13, big: 1 }], fx: [[.23, 'palm']],
        keys: [[.17, { ra: -74, rr: 7, rh: -7, la: 74, lr: 7, lh: -7, ty: 0, hy: 0, tp: -4, y: -4.5, rfz: -5, lfz: 5 }], [.24, { ra: -13, rr: 12.4, rh: -4, la: 13, lr: 12.4, lh: -4, tp: 22, np: -18, z: 5, y: -4.5, lfz: 11, rfz: -9 }, 'o'], [.46, {}], [.7, 0]] },
    ],
    s1: { name: 'Phát bắn Tảng đá', cd: 4, cancel: .46, trail: [.16, .3], hand: 'r', fx: [[.02, 'raiserock'], [.24, 'boulder']],
      keys: [[.18, { ra: -92, rr: 9, rh: -5, ty: -56, hy: -30, y: -4, la: 10, lr: 12, lh: -3 }], [.26, { ra: 4, rr: 12.4, rh: -4, ty: 46, hy: 22, tp: 16, z: 4, la: 90, lr: 8, lfz: 9, rfz: -8 }, 'o'], [.42, {}], [.64, 0]] },
    s2: { name: 'Bẫy Gai', cd: 8, cancel: .5, fx: [[.22, 'spikes']],
      keys: [[.13, { up: 8, y: 0, ra: -30, rr: 7, rh: 10, la: 60, tp: -8, lfy: 4, rfy: 4 }, 'o'], [.22, { up: 0, y: -7.4, z: 3, ra: -4, rr: 9, rh: -15, tp: 38, np: -30, lfy: 0, rfy: 0, lfz: 8, rfz: -7, la: 120, lr: 11 }, 'i'], [.44, {}], [.68, 0]] },
    ult: { name: 'Phá Địa', cancel: 1.6, inv: 1, trail: [.08, 1.34], hand: 'b', move: [[.1, .9, 60]], fx: [[.2, 'rush'], [1.24, 'earthsplit']],
      hits: [.18, .27, .36, .45, .54, .63, .72, .81].map((t, i) => ({ t, r: 48, arc: 85, dmg: 18, kb: 6, stop: .03, i })).concat({ t: 1.25, r: 110, arc: 180, dmg: 150, kb: 300, launch: 220, stop: .18, big: 1 }),
      keys: [[.12, { ra: -70, rr: 6, la: 14, lr: 12.4, ty: -46, tp: 14, z: 3, lfz: 8, rfz: -6 }], ...[...Array(8)].map((_, i) => [.18 + i * .09, i % 2 ? { la: -10, lr: 12.4, lh: rnd(-6, 0), ra: -64, rr: 6, ty: -48 } : { ra: 10, rr: 12.4, rh: rnd(-6, 0), la: 64, lr: 6, ty: 46 }, 'o']),
        [1.08, { up: 26, y: 0, ra: -18, rr: 7, rh: 11, la: 18, lr: 7, lh: 11, ty: 0, hy: 0, tp: -16, np: 8, lfz: 2, lfy: 4, rfz: -3, rfy: 5 }, 'o'], [1.24, { up: 0, y: -7.4, z: 3, ra: -10, rr: 9, rh: -15, la: 10, lr: 9, lh: -15, tp: 38, np: -30, lfz: 7, lfy: 0, rfz: -7, rfy: 0 }, 'i'], [1.62, {}], [1.9, 0]] },
  },

  miella: {
    name: 'Miella', el: 'wind', rare: 4, kin: 'Cáo · hệ Phong · thương', hue: '#4fc08d', fx: ramps(['#ffffff', '#dcffd8', '#86ecae', '#35b08c', '#1c5f73']),
    hp: 300, speed: 116, reach: [12, 27], dim: { ...DIM, sw: 5.6, hw: 2.7, torso: 9, grip: -9 },
    stance: { ty: -36, hy: -26, tp: 5, ny: -4, ra: -58, rr: 8.5, rh: -9, two: 1, wa: 24, wp: 8, rfx: -4, rfz: -4, lfx: 4, lfz: 4 },
    chains: {
      tail: ['P', [0, -1, -4], 7, 3.4, tailDir(i => i < 2 ? -.45 : i < 5 ? .3 : 1, 20), .12],
      h0: ['H', [0, -2, -6.4], 6, 3, (i, t) => [Math.sin(t * 2 - i * .5) * .1, -1, -.32], .1],
      h1: ['H', [4.6, -2, -5], 6, 2.9, (i, t) => [.2 + Math.sin(t * 2 - i * .5) * .1, -1, -.3], .1],
      h2: ['H', [-4.6, -2, -5], 6, 2.9, (i, t) => [-.2 + Math.sin(t * 2 - i * .5) * .1, -1, -.3], .1],
      f1: ['H', [7.2, -3, 4], 4, 2.7, () => [.12, -1, .12], .16], f2: ['H', [-7.2, -3, 4], 4, 2.7, () => [-.12, -1, .12], .16],
    },
    draw(J, e) {
      const h = at(J);
      body(J, e, {
        bulk: .86, pants: K.green, shin: K.leather, boot: K.leather, hand: K.foxD,
        torso: q => q[1] < .1 ? K.corset : q[1] > .72 && q[2] > 0 ? K.fox : K.white,
        up: t => t > .3 && t < .5 ? K.corset : K.white, fore: t => t > .5 ? K.leather : K.white,
      });
      skirt(add(J.P, app(J.HM, [0, 2.6, 0])), J.HM, { rx: 5, rz: 4.3, len: 11.5, flare: 1.05, n: 18, id: 10, mat: (a, v) => a < 34 || a > 326 ? K.cream : K.green }, e, [J.rk, J.lk]);
      R.path(e.ch.tail.p, 2, 3.8, t => t > .74 ? K.white : K.fox, 12);
      R.ball(e.ch.tail.p.at(-1), 2.4, K.white, 12);
      for (const c of ['h0', 'h1', 'h2']) R.path(e.ch[c].p, 3.8, 1.2, K.hair, 16);
      R.ell(J.H, J.HD, [8.8, 8.3, 8.2], q => q[2] > .2 && q[1] < -.2 ? K.white : K.fox, 13);
      R.ell(h(0, -3.3, 7.6), J.HD, [2.6, 2.1, 4], q => q[1] < -.1 ? K.white : K.fox, 13);
      R.ball(h(0, -2.3, 11.2), 1, K.dark, 14);
      R.ell(h(0, 1.6, -1.2), J.HD, [9.7, 8.6, 8.8], q => q[2] > .42 && q[1] < .3 + Math.abs(q[0]) * .2 ? null : K.hair, 16);
      R.limb(h(-1, 8.4, 5), h(-6.6, 3.6, 8), 2.3, 1, K.hair, 16); R.limb(h(1, 8.4, 5), h(6.6, 3.2, 7.4), 2.3, 1, K.hair, 16);
      for (const c of ['f1', 'f2']) { R.path(e.ch[c].p, 2, .9, K.hair, 16); R.ball(e.ch[c].p[2], 1.5, K.corset, 17); }
      for (const s of sides) {
        R.limb(h(s * 5.4, 7, -.5), h(s * 8, 16, -1.6), 3.2, .5, t => t > .6 ? K.foxD : K.fox, 15);
        R.limb(h(s * 5.6, 8, 1.6), h(s * 7.4, 12.8, .6), 1.4, .4, K.cream, 15);
        R.limb(h(s * 1, 4, -10), h(s * 5.4, 5.6, -11), 1, 2, K.bow, 18);
      }
      eyes(J, e, { x: 3.7, y: .1, z: 7.8, iris: '#8a2f3c', light: '#e0787a' });
      const w = J.W;
      R.limb(mad(J.r, w, -14), mad(J.r, w, 19), .95, .95, K.wood, 19);
      for (const t of [-14, 5, 18.4]) R.ball(mad(J.r, w, t), 1.7, K.steel, 19);
      R.limb(mad(J.r, w, 20), mad(J.r, w, 23), 1, 2, K.steel, 19); R.limb(mad(J.r, w, 23), mad(J.r, w, 28.5), 2, .4, K.steel, 19);
    },
    combo: [
      { cancel: .2, trail: [.05, .16], move: [[.04, .13, 22]], hits: [{ t: .09, r: 52, arc: 32, dmg: 15, kb: 80 }],
        keys: [[.06, { ra: -110, rr: 9, rh: -7, wa: 4, wp: 4, ty: -52, hy: -34, y: -3 }], [.13, { ra: -10, rr: 12, rh: -6, wa: 0, wp: 0, ty: 18, hy: 4, tp: 14, z: 4, lfz: 10, rfz: -8 }, 'o'], [.22, {}], [.42, 0]] },
      { cancel: .26, trail: [.06, .22], move: [[.05, .18, 16]], hits: [{ t: .12, r: 50, arc: 100, dmg: 17, kb: 70 }],
        keys: [[.07, { ra: -96, rr: 9, wa: -130, wp: 12, ty: -48, y: -3 }], [.2, { ra: 24, rr: 11.5, rh: -6, wa: 104, wp: -4, ty: 40, hy: 14, tp: 12, lfz: 7, rfz: -6 }, 'o'], [.3, { wa: 122 }, 'o'], [.5, 0]] },
      { cancel: .42, trail: [.06, .38], move: [[.05, .36, 26]], hits: [{ t: .14, r: 52, arc: 180, dmg: 13, kb: 40 }, { t: .28, r: 52, arc: 180, dmg: 15, kb: 110 }],
        keys: [[.06, { ra: 40, rr: 10, wa: 130, wp: 6, ty: 40, y: -2 }], [.36, { sp: -540, up: 6, ra: -70, rr: 11, rh: -4, wa: -78, wp: 6, ty: -20, tp: 6, lfz: 3, rfz: -3, rfy: 4 }, 's'], [.42, { up: 0, rfy: 0, y: -3 }], [.46, { sp: -720, wa: -20, ty: -30 }], [.62, 0]] },
      { cancel: .58, trail: [.2, .36], move: [[.03, .32, 48]], hits: [{ t: .31, r: 56, arc: 50, dmg: 44, kb: 220, stop: .11, big: 1 }], fx: [[.31, 'windburst']],
        keys: [[.17, { up: 22, y: 0, ra: -70, rr: 9, rh: 6, wa: 0, wp: -34, ty: -40, hy: -20, tp: -8, lfz: 5, lfy: 4, rfz: -5, rfy: 1 }, 'o'], [.3, { up: 0, y: -5, z: 5, ra: -14, rr: 12, rh: -8, wa: 0, wp: -20, ty: 14, hy: 0, tp: 28, np: -22, lfz: 11, lfy: 0, rfz: -9, rfy: 0 }, 'i'], [.5, {}], [.74, 0]] },
    ],
    s1: { name: 'Chém Gió', cd: 3.5, cancel: .36, trail: [.08, .26], fx: [[.17, 'gale']],
      keys: [[.1, { ra: 40, rr: 9, wa: 132, wp: 20, ty: 46, hy: 20, y: -3 }], [.22, { ra: -92, rr: 11.5, wa: -112, wp: 4, ty: -44, hy: -22, tp: 12, rfz: 8, lfz: -6 }, 'o'], [.34, { wa: -126 }, 'o'], [.56, 0]] },
    s2: { name: 'Đôi Trăng khuyết', cd: 7, cancel: .7, inv: 1, trail: [.08, .56], move: [[.02, .2, -40], [.34, .46, 60]], ghost: [[.02, .2], [.32, .48]], fx: [[.2, 'crescent'], [.44, 'crescent2']], hits: [{ t: .42, r: 54, arc: 120, dmg: 34, kb: 160, stop: .09, big: 1 }],
      keys: [[.1, { up: 15, ra: -100, rr: 10, wa: -140, wp: 16, ty: -48, tp: -10, lfy: 3, rfy: 4 }, 'o'], [.24, { up: 11, ra: 28, rr: 11.5, wa: 110, wp: -6, ty: 40 }, 'o'], [.34, { up: 0, y: -4, wa: 132, lfy: 0, rfy: 0 }], [.47, { ra: -92, rr: 11.5, wa: -120, wp: 0, ty: -46, tp: 16, rfz: 10, lfz: -8 }, 'o'], [.64, {}], [.86, 0]] },
    ult: { name: 'Lốc xoáy', cancel: 1.2, inv: 1, trail: [.1, 1.02], fx: [[.3, 'cyclone']], hits: [],
      keys: [[.12, { ra: -90, rr: 9, wa: -120, wp: 10, ty: -46, y: -3 }], [.96, { sp: 1440, up: 16, ra: -50, rr: 10, rh: 3, wa: -40, wp: 24, ty: 0, tp: -6, lfy: 2, rfy: 5 }, 's'], [1.12, { up: 0, y: -4, ra: -20, rr: 11, rh: -7, wa: 0, wp: -10, tp: 18, lfz: 8, rfz: -7, lfy: 0, rfy: 0 }, 'i'], [1.3, {}], [1.55, 0]] },
  },
};

// ---------- monsters ----------
const M = { slime: ramp('#3fc7a2'), slime2: ramp('#ef7d6a'), fur: ramp('#6b3548'), petal: ramp('#eaa35e'), belly: ramp('#a8635f'), scale: ramp('#2f8064'), scaleD: ramp('#1c4f4d'), bellyG: ramp('#6fae84'), vein: ramps(['#5fbf3f', '#8fe84f', '#b9ff6a', '#e6ffb0']), horn: ramp('#3a3448'), claw: ramp('#d8d2c0'), rust: ramp('#8f98a8') };
const red = { k: px('#3a0a1c'), r: px('#ff4338'), y: px('#ffd36a') };
const FOES = {
  slime: { name: 'Slime', hp: 80, r: 10, speed: 42, dmg: 14, range: 54, wind: .5, gib: ramps(['#c9ffe6', '#7be8c4', '#3fc7a2', '#1f7c7a']),
    draw(e) {
      const P = e.P ||= { ...M, ...e.pal };
      const q = e.squash, B = rotY(e.yaw), w = 12.5 * (1 + (1 - q) * .5), h = 8.6 * q, m = e.alt ? P.slime2 : P.slime;
      R.ell([0, h * .8, 0], B, [w, h, w], p => p[1] > .45 && p[0] < -.1 && p[0] > -.5 && p[2] > .1 ? ramps(['#ffffff', '#ffffff', '#ffffff', '#ffffff']) : m, 1);
      R.ball(add([0, h * 1.75, 0], app(B, [Math.sin(e.time * 6), 0, -2])), 2.6, m, 1);
      for (const s of [-1, 1]) { const p = add([0, h * .8, 0], app(B, [s * 4.4, 0, w * .9])); if (app(B, [s * .4, 0, 1])[2] > .1) R.stamp(p, e.state === 'wind' ? ['k ', 'kk', 'rk'].map(r => s * B[0][0] < 0 ? r : r[1] + r[0]) : ['wk', 'kk', 'kk'], { ...red, k: ink, w: shine }, 4); }
    } },
  rabbit: { name: 'Thỏ', hp: 120, r: 9, speed: 92, dmg: 18, range: 92, wind: .5, gib: ramps(['#ffe0a8', '#eaa35e', '#a8635f', '#6b3548']),
    draw(e) {
      const P = e.P ||= { ...M, ...e.pal };
      const B = rotY(e.yaw), y = e.hop, st = e.stretch, f = (x, yy, z) => add([0, y, 0], app(B, [x, yy, z * st]));
      const pet = q => q[1] > .1 && Math.sin(q[2] * 9 + Math.abs(q[0]) * 5) > .45 && Math.abs(q[0]) < .7 ? P.petal : P.fur;
      R.ell(f(0, 7, -3), B, [7, 6.8, 8.4 * st], pet, 1);
      for (const s of [-1, 1]) {
        R.ell(f(s * 5, 5.4, -6), B, [3.4, 5, 5], P.fur, 2);
        R.limb(f(s * 5.4, 1.4, -7 - e.kick * 5), f(s * 5.4, 1.4, 0 - e.kick * 7), 1.7, 1.5, P.belly, 3);
        R.limb(f(s * 3, 5, 4), f(s * 3.2, 1.2, 6.5 + e.kick * 5), 2, 1.5, P.fur, 4);
        const back = 5 + e.kick * 5;
        R.path([f(s * 2.8, 15, 5), f(s * 4.4, 20, 4 - back * .4), f(s * 5, 23 - e.kick * 5, 1 - back)], 2, .8, t => t > .6 ? P.petal : P.fur, 5);
      }
      R.ell(f(0, 11.5, 6.5), B, [5.6, 5.2, 6], q => q[1] > .35 && Math.abs(q[0]) < .3 ? P.petal : P.fur, 6);
      R.ell(f(0, 9.8, 10.8), B, [2.9, 2.3, 2.6], P.belly, 6); R.ball(f(0, 11, 13), .9, K.dark, 7);
      R.ball(f(0, 8, -11), 2.7, P.petal, 8);
      for (const s of [-1, 1]) if (app(B, [s * .7, 0, 1])[2] > .15) R.stamp(f(s * 3.7, 12.6, 10.6), e.state === 'wind' ? ['yr', 'rr'] : ['kr', 'rr'], red, 4);
    } },
  alpha: { name: 'Thỏ đầu đàn', hp: 2600, r: 24, speed: 50, dmg: 34, range: 74, wind: .7, boss: 1, k: 1.72, rig: 1,
    gib: ramps(['#e6ffb0', '#8fe84f', '#2f8064', '#1c4f4d']), fx: ramps(['#f6ffd0', '#c2ff6e', '#66d356', '#1f8a62', '#123f48']),
    dim: { hip: 11, torso: 10, sw: 9.4, hw: 5, arm: 8, fore: 8, thigh: 6.8, shin: 6.4, head: 3.4, hz: 7, grip: -8 }, reach: [2, 10], fists: 1,
    stance: { tp: 34, y: -1.4, np: -6, ra: -46, rr: 12, rh: -12, la: 46, lr: 12, lh: -12, rfx: -7, rfz: -3, lfx: 7, lfz: 2 },
    chains: { tail: ['P', [0, -1, -5], 6, 3.4, tailDir(i => i < 3 ? -.4 : .8, 24), .12], e1: ['H', [4, 5, -2], 4, 4, (i, t) => [.5 + Math.sin(t * 3 + i) * .06, .75 - i * .22, -1], .2], e2: ['H', [-4, 5, -2], 4, 4, (i, t) => [-.5 + Math.sin(t * 3 + i + 2) * .06, .75 - i * .22, -1], .2] },
    draw(e, J) {
      const P = e.P ||= { ...M, ...e.pal };
      const h = at(J), sc = q => Math.sin(q[0] * 13) * Math.sin(q[1] * 13 + q[2] * 6) > .4 ? P.scaleD : P.scale;
      for (const [hip, knee, foot, id] of [[J.rp, J.rk, J.rf, 1], [J.lp, J.lk, J.lf, 3]]) {
        R.limb(hip, knee, 5.6, 4.4, P.scale, id); R.limb(knee, foot, 4, 2.8, P.scale, id);
        R.ell(add(foot, mul(J.B[2], 2)), J.B, [3.2, 2, 5], P.scaleD, id);
        for (const s of [-1, 0, 1]) R.limb(add(foot, app(J.B, [s * 2, -.6, 6])), add(foot, app(J.B, [s * 2.6, -1, 8.6])), .9, .3, P.claw, id + 1);
      }
      R.ell(J.P, J.HM, [7.4, 5.4, 6], P.scale, 1);
      R.ell(J.T, J.TM, [10.4, 8.6, 7.8], q => q[2] > .45 && Math.abs(q[0]) < .5 ? P.bellyG : sc(q), 5);
      R.ell(add(J.N, app(J.TM, [0, -1, -2])), J.TM, [8.4, 5, 6.4], sc, 5);
      for (const [x, y, z] of [[3, 1, -7], [-3, -3, -7.6], [0, 4, -6]]) { const a = add(J.T, app(J.TM, [x, y, z])), d = app(J.TM, [x * .08, .5, -1]); R.limb(a, mad(a, d, 6), .8, .8, P.rust, 20); const g = mad(a, d, 6); R.limb(add(g, app(J.TM, [-2, 0, 0])), add(g, app(J.TM, [2, 0, 0])), .8, .8, K.gold, 20); R.limb(g, mad(g, d, 3), .7, .7, K.leather, 20); }
      R.path(e.ch.tail.p, 3.4, 1, P.scaleD, 12);
      for (const [sh, el, ha, id] of [[J.rs, J.re, J.r, 6], [J.ls, J.le, J.l, 8]]) {
        R.ball(sh, 5, P.scale, id); R.limb(sh, el, 4.2, 3.4, P.scale, id); R.limb(el, ha, 3.6, 3, t => t > .6 ? P.scaleD : P.scale, id); R.ball(ha, 3.5, P.scaleD, id);
        const d = norm(sub(ha, el));
        for (const s of [-1, 0, 1]) { const o = app(J.B, [s * 2, 0, 0]); R.limb(add(mad(ha, d, 2.4), o), add(mad(ha, d, 7), mul(o, 1.4)), 1, .3, P.claw, id + 1); }
      }
      R.ell(J.H, J.HD, [6.6, 6, 7], P.scale, 13);
      R.ell(h(0, -1.6, 6), J.HD, [4.6, 3, 4.6], P.scale, 13);
      R.ell(h(0, -4.4, 5), J.HD, [4, 1.6, 4.4], P.vein, 14); R.ell(h(0, -5.8, 4.4), J.HD, [4.2, 1.5, 4.6], P.scaleD, 13);
      for (const s of [-2.6, -.9, .9, 2.6]) R.limb(h(s, -3, 9.4 - Math.abs(s) * .5), h(s, -5, 9.6 - Math.abs(s) * .5), .7, .3, K.white, 15);
      R.path([h(0, 4.6, 4), h(0, 9, 7), h(.6, 13.4, 7.6), h(.4, 16.4, 5.4)], 2.1, .5, t => (t * 12 | 0) % 2 ? K.dark : P.horn, 16);
      for (const c of ['e1', 'e2']) { const p = e.ch[c].p; R.path(p, 2.6, 1, P.scaleD, 17); R.path(p.map(v => add(v, app(J.B, [0, .8, 1.5]))), 1.5, .5, P.vein, 18); }
      for (const s of [-1, 1]) if (app(J.HD, [s * .5, 0, 1])[2] > .1) R.stamp(h(s * 3.4, 1.8, 5.6), e.state === 'wind' ? ['yr', 'ry'] : ['kr', 'rr'], red, 4);
    },
    moves: {
      swipe: { wind: .55, r: 78, arc: 85, dmg: 34, trail: [.52, .74], hits: [.6], move: [[.54, .7, 42]],
        keys: [[.5, { ra: -128, rr: 15, rh: 3, ty: -50, hy: -20, tp: 24, y: -3 }, 'o'], [.68, { ra: 58, rr: 15, rh: -9, ty: 48, hy: 16, tp: 38, y: -4, lfz: 8 }, 'o'], [.95, {}], [1.3, 0]] },
      leap: { wind: .6, r: 84, arc: 180, dmg: 44, hits: [1.12], leap: [.6, 1.12], fx: 'quake',
        keys: [[.55, { y: -6, tp: 46, ra: -100, la: 100, rr: 13, lr: 13, rh: -8, lh: -8 }], [.82, { y: 0, tp: 10, ra: -26, la: 26, rh: 10, lh: 10, rfy: 4, lfy: 4 }, 'o'], [1.12, { y: -5, tp: 48, ra: -30, la: 30, rr: 14, lr: 14, rh: -13, lh: -13, rfy: 0, lfy: 0 }, 'i'], [1.6, {}], [2, 0]] },
      charge: { wind: .8, r: 44, arc: 70, dmg: 40, ghost: [.8, 1.35], move: [[.8, 1.35, 230]], hits: [.86, .95, 1.04, 1.13, 1.22, 1.31], once: 1,
        keys: [[.7, { y: -4, z: -4, tp: 50, np: 14, ra: -120, la: 120, rr: 12, lr: 12 }], [.84, { z: 5, tp: 58, np: 20, y: -4, rfz: -10, lfz: 10 }, 'o'], [1.02, { rfz: 10, lfz: -10 }], [1.2, { rfz: -10, lfz: 10 }], [1.38, { tp: 40 }], [1.9, 0]] },
    } },
};

const RAW = Object.fromEntries(Object.entries(HEROES).map(([id, h]) => [id, { stance: { ...h.stance }, ...structuredClone({ combo: h.combo, s1: h.s1, s2: h.s2, ult: h.ult }) }]));
function finishHero(h) {
  h.stance = { ...REST, ...h.stance };
  for (const c of [...h.combo, h.s1, h.s2, h.ult]) clip(h.stance, c);
  h.dodge = clip(h.stance, { cancel: .24, inv: 1, keys: [[.07, { y: -6, tp: 38, np: -26, lfz: 9, rfz: -10, ra: -140, rr: 11, la: 140, lr: 11, rh: -5, lh: -5, two: 0, wa: -165, wp: 6 }, 'o'], [.24, { y: -5, lfz: 6 }], [.38, 0]] });
  return h;
}
Object.values(HEROES).forEach(finishHero);
FOES.alpha.stance = { ...REST, ...FOES.alpha.stance };
for (const m of Object.values(FOES.alpha.moves)) clip(FOES.alpha.stance, m);
window.CAST = { HEROES, FOES, K, M, RAW, finishHero, eyes, body, at, cross, tailDir, red, ink, shine };
}
