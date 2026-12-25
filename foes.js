// More monsters, the bosses' move sets, and each region's colours.
{
const { FOES, HEROES, K, M, red, ink, shine, at, cross } = CAST;
const P_ = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'vein' || k === 'fx' ? ramps(v) : k === 'fire' ? v.map(ramp) : ramp(v)]));
CAST.PALS = {
  forest: P_({ stone: '#8e8aa0', moss: '#4c9468', core: '#8fe84f', fire: ['#ffffff', '#c9ffe6', '#7be8c4', '#3fc7a2', '#1f7c7a'], fx: ['#ffffff', '#c9ffe6', '#7be8c4', '#3fc7a2', '#1f7c7a'] }),
  desert: P_({ slime: '#e8b04a', slime2: '#d9703f', fur: '#a86a3c', petal: '#f4d79a', belly: '#dcb08a', stone: '#c08a58', moss: '#8a5a40', core: '#ffd24f', scale: '#b8763f', scaleD: '#7c4a38', bellyG: '#e8c48a', vein: ['#c9702a', '#f0a23c', '#ffd24f', '#fff2c0'], fire: ['#ffffff', '#fff0b8', '#f6c65b', '#c98436', '#6a4438'], fx: ['#ffffff', '#fff0b8', '#f6c65b', '#c98436', '#6a4438'] }),
  ice: P_({ slime: '#7fd0f0', slime2: '#a99cf0', fur: '#dfeaf6', petal: '#8fc4ee', belly: '#b8a8c8', stone: '#7f9cc4', moss: '#cfeefa', core: '#9fe6fa', scale: '#6f9fd8', scaleD: '#3f5f9c', bellyG: '#d8ecfa', vein: ['#4f8fe0', '#7fd0f8', '#c4f0ff', '#ffffff'], fire: ['#ffffff', '#e2fbff', '#9fe6fa', '#56aee0', '#3a5aa8'], fx: ['#ffffff', '#e2fbff', '#9fe6fa', '#56aee0', '#3a5aa8'] }),
  lava: P_({ slime: '#f0702f', slime2: '#c2384a', fur: '#4a2c38', petal: '#ff8a2b', belly: '#7a4048', stone: '#5a4450', moss: '#3a2c38', core: '#ff8a2b', scale: '#a83a34', scaleD: '#5a2430', bellyG: '#e8864a', vein: ['#e0432a', '#ff8a2b', '#ffd24f', '#fff6c9'], fire: ['#fff6c9', '#ffd24f', '#ff8a2b', '#e0432a', '#8a1f3a'], fx: ['#fff6c9', '#ffd24f', '#ff8a2b', '#e0432a', '#8a1f3a'] }),
  void: P_({ slime: '#9a5fd6', slime2: '#d0467c', fur: '#3c2f5c', petal: '#c98cff', belly: '#6a4a80', stone: '#544878', moss: '#8a55d0', core: '#e08cff', scale: '#5a3f8c', scaleD: '#33244f', bellyG: '#a07ac8', vein: ['#7a35d0', '#b05cff', '#e0a0ff', '#ffffff'], fire: ['#ffffff', '#f0c4ff', '#c97aff', '#7a3fc4', '#36195e'], fx: ['#ffffff', '#f0c4ff', '#c97aff', '#7a3fc4', '#36195e'] }),
};
const pal = e => e.P ||= { ...M, ...CAST.PALS.forest, ...e.pal };

// a will-o'-the-wisp with a mask: keeps away and throws slow orbs
FOES.wisp = { name: 'Ma trơi', hp: 85, r: 9, speed: 58, dmg: 16, range: 165, wind: .62, shoots: 1, gib: ramps(['#ffffff', '#c9ffe6', '#7be8c4', '#1f7c7a']),
  draw(e) {
    const P = pal(e), B = rotY(e.yaw), y = 16 + Math.sin(e.time * 3) * 2.5 + (e.hop || 0), w = e.state === 'wind' ? 1.18 : 1, F = P.fire, f = (a, b, c) => add([0, y, 0], app(B, [a, b, c]));
    for (let i = 0; i < 6; i++) { const t = i / 6, s = Math.sin(e.time * 7 - i * .9) * 3 * t; R.ball(f(s, 5 + i * 2.6, -3 - i * 1.7), (6.4 - i) * w, F[Math.min(4, 1 + (i >> 1))], 1); }
    R.ell(f(0, 0, 0), B, [8 * w, 8 * w, 7.4 * w], q => q[1] > .5 ? F[1] : F[2], 1);
    R.ell(f(0, -.4, 4.6), B, [6, 6.6, 4.4], ramp('#f3ead8'), 2);
    for (const s of [-1, 1]) { R.limb(f(s * 4, 5, 4), f(s * 6.4, 9.6, 3), 1.6, .4, ramp('#d8c8ae'), 3); if (app(B, [s * .5, 0, 1])[2] > .1) R.stamp(f(s * 2.8, .4, 8.4), e.state === 'wind' ? ['rr', 'yr'] : ['kk', 'kk'], red, 4); }
    for (const s of [-1, 1]) R.ball(f(s * 11, -3 + Math.sin(e.time * 4 + s) * 1.6, e.state === 'wind' ? 7 : 1), 2.6, F[1], 5);
  } };

// a walking heap of rock: slow, raises both arms, then slams
const golem = { name: 'Golem', hp: 260, r: 14, speed: 30, dmg: 30, range: 52, wind: .85, slam: 46, heavy: .35, gib: ramps(['#e8dfce', '#b8a89c', '#8e8aa0', '#4a4258']),
  draw(e) {
    const P = pal(e), B = rotY(e.yaw), up = e.arm || 0, w = Math.sin(e.time * 5) * (e.state === 'chase' ? 1 : 0), y = Math.abs(w) * 1.2 - (up < 0 ? 3 : 0), f = (a, b, c) => add([0, y, 0], app(B, [a, b, c]));
    const st = q => Math.sin(q[0] * 6 + q[1] * 4) * Math.sin(q[2] * 5 - q[1] * 7) > .5 ? P.moss : P.stone, glow = e.state === 'wind' ? P.fire[0] : P.core;
    for (const s of [-1, 1]) { R.limb(f(s * 5, 8, 0), f(s * 5.4, 2.6, s * w * 4), 4, 4.4, P.stone, 1); R.ell(f(s * 5.4, 2.2, 1.4 + s * w * 4), B, [4.4, 2.4, 5], P.moss, 1); }
    R.ell(f(0, 16, 0), B, [11.6, 9.4, 8.6], st, 2); R.ell(f(0, 21, -2), B, [10, 6, 8], P.moss, 3); R.ell(f(0, 15.6, 7.4), B, [3, 3, 2], glow, 4);
    R.ell(f(0, 25.4, 4), B, [5.4, 4.8, 5.4], st, 5);
    for (const s of [-1, 1]) if (app(B, [s * .5, 0, 1])[2] > .1) R.stamp(f(s * 2.4, 25.6, 9), e.state === 'wind' ? ['yr', 'ry'] : ['yy', 'yy'], red, 4);
    const lift = Math.max(0, up), lo = Math.max(0, -up);
    for (const s of [-1, 1]) { const sh = f(s * 11.6, 20, 0), el = f(s * (15 - lift * 4), 14 + lift * 16 - lo * 2, 3 + lo * 6), ha = f(s * (14 - lift * 8 - lo * 5), 6.4 + lift * 34 - lo * 3, 5 + lo * 8 - lift * 2); R.ball(sh, 5, st, 6); R.limb(sh, el, 3.8, 3.8, P.stone, 6); R.ell(el, B, [4.4, 4.4, 4.4], P.moss, 7); R.limb(el, ha, 4, 4.8, P.stone, 8); R.ball(ha, 5.6, st, 8); }
  } };
FOES.golem = golem;
// the region boss: twice the size, and it also throws rocks and stamps out shock waves
FOES.colossus = { ...golem, name: 'Khổng lồ đá', hp: 2800, r: 26, speed: 34, dmg: 40, range: 92, wind: .8, slam: 78, boss: 1, k: 1.95, heavy: 0, tall: 58 };

// Alpha's horn quake takes its colours from the palette
FOES.alpha.tall = 40;

// Professor Kuro fights on the heroes' own rig
const kuro = HEROES.kuro;
FOES.kuro = { ...kuro, name: 'Giáo sư Kuro', hp: 3000, r: 15, speed: 74, dmg: 38, range: 90, wind: .5, boss: 1, k: 1.42, rig: 1, tall: 40, gib: ramps(['#f6e3ff', '#d39bff', '#5b2c9c', '#26144d']), draw: (e, J) => kuro.draw(J, e), stance: { ...kuro.stance },
  pick: (d, rage) => { const r = Math.random(); return d < 70 ? r < .55 ? 'claw' : r < .8 ? 'burst' : 'blink' : r < .4 ? 'volley' : r < .7 ? 'blink' : rage ? 'rain' : 'burst'; },
  moves: {
    claw: { wind: .42, r: 58, arc: 95, dmg: 30, trail: [.4, .86], hand: 'b', hits: [.5, .78], move: [[.42, .54, 34], [.7, .8, 34]], keys: [[.38, { ra: -130, rr: 13, rh: 0, ty: -50, hy: -20, tp: 14, y: -3 }, 'o'], [.54, { ra: 40, rr: 13, rh: -7, ty: 44, hy: 16, tp: 22, la: 120, lfz: 8 }, 'o'], [.68, { la: 130 }], [.82, { la: -40, lr: 13, lh: -7, ty: -44, hy: -16, ra: -110, rfz: 8, lfz: -6 }, 'o'], [1.05, {}], [1.35, 0]] },
    volley: { wind: .6, r: 0, arc: 0, dmg: 20, hits: [], shoot: [[.62, 5, 15], [.92, 4, 15], [1.2, 5, 15]], keys: [[.5, { ra: -100, rr: 9, rh: 2, ty: -40, y: -2 }, 'o'], [.64, { ra: -4, rr: 14, rh: 0, ty: 34, tp: 12 }, 'o'], [.8, { la: 100 }], [.94, { la: 0, lr: 14, lh: 0, ty: -34 }, 'o'], [1.1, { ra: -60, la: 60, ty: 0 }], [1.22, { ra: -10, la: 10, rr: 14, lr: 14, rh: 2, lh: 2, tp: 16 }, 'o'], [1.5, {}], [1.8, 0]] },
    blink: { wind: .45, r: 52, arc: 80, dmg: 36, trail: [.45, .72], hand: 'b', ghost: [[.44, .7]], move: [[.45, .68, 190]], hits: [.5, .56, .62, .68], once: 1, keys: [[.4, { y: -5, tp: 34, ra: -140, la: 140, rr: 12, lr: 12, z: -3 }], [.52, { z: 4, tp: 40, np: -20, lfz: 10, rfz: -10 }, 'o'], [.7, { ra: 10, la: -10, rr: 14, lr: 14 }, 'o'], [.95, {}], [1.3, 0]] },
    burst: { wind: .75, r: 74, arc: 180, dmg: 40, hits: [.8], warn: 1, fx: 'quake', shoot: [[.82, 10, 36]], keys: [[.6, { up: 9, y: 0, ra: -50, la: 50, rh: 10, lh: 10, tp: -10, np: 6, lfy: 3, rfy: 4 }, 'o'], [.8, { up: 0, y: -6, ra: -40, la: 40, rr: 14, lr: 14, rh: -12, lh: -12, tp: 26, np: -20, lfy: 0, rfy: 0 }, 'i'], [1.2, {}], [1.6, 0]] },
    rain: { wind: .7, r: 0, arc: 0, dmg: 34, hits: [], rain: [.7, 9], keys: [[.6, { ra: -40, la: 40, rh: 14, lh: 14, tp: -14, np: 10, up: 7 }, 'o'], [1.6, {}], [2, { up: 0, ra: -52, la: 48, rh: -8, lh: -7 }], [2.2, 0]] },
  } };
for (const m of Object.values(FOES.kuro.moves)) clip(FOES.kuro.stance, m);
}
