// Progress outside the fight: regions, stages, gold, levels, unlocks and the save. No drawing here.
{
const { HEROES } = CAST, KEY = 'furedia-pixel-save', MAX = 100;
const REGIONS = [
  { id: 'forest', name: 'Rừng cổng vỡ', foes: ['slime', 'slime', 'rabbit'], boss: 'alpha', bossName: 'Thỏ đầu đàn' },
  { id: 'desert', name: 'Sa mạc nứt', foes: ['slime', 'rabbit', 'golem'], boss: 'colossus', bossName: 'Khổng lồ đá' },
  { id: 'ice', name: 'Hang băng xanh', foes: ['slime', 'rabbit', 'wisp'], boss: 'alpha', bossName: 'Thỏ tuyết đầu đàn' },
  { id: 'lava', name: 'Lòng núi lửa', foes: ['rabbit', 'wisp', 'golem', 'slime'], boss: 'colossus', bossName: 'Khổng lồ dung nham' },
  { id: 'void', name: 'Lõi hầm ngục', foes: ['wisp', 'golem', 'rabbit', 'rabbit', 'slime'], boss: 'kuro', bossName: 'Giáo sư Kuro' },
];
const PER = 6, STAGES = REGIONS.length * PER;
const NEW = { slime: 1, rabbit: 2, golem: 7, wisp: 13 }; // first stage in which a monster may appear

// free characters for clearing a stage for the first time, or for reaching a wave in endless mode
const GIFTS = { 2: 'draeven', 4: 'rodrick', 6: 'sakura', 9: 'ryota', 12: 'thorn', 18: 'lycaon', 24: 'orem', 30: 'kuro' }, WAVE_GIFTS = { 15: 'blaidd', 25: 'asgore' };
const PRICE = { 4: 800, 5: 2400, 6: 7000 }, NEEDS = { 4: 0, 5: 6, 6: 18 };
const START = ['kosu', 'jinpei', 'karma', 'miella'];

const powerAt = l => 1 + (l - 1) * .045, healthAt = l => 1 + (l - 1) * .04;
const cost = l => Math.round(20 + 6 * l ** 1.25);              // gold to go from level l to l + 1
const stageLevel = n => Math.round(1 + (n - 1) * 1.45), waveLevel = w => Math.round(1 + (w - 1) * 1.1);
const stageGold = n => 200 + 60 * (n - 1) + (n % PER ? 0 : 200), waveGold = w => 40 + 12 * w + (w % 10 ? 0 : 20 * w);

const blank = () => ({ v: 1, gold: 0, heroes: Object.fromEntries(START.map(id => [id, 1])), team: [...START], stage: 0, best: 0 });
// anything read back is checked, so an old or damaged save can never break the game
function clean(d) {
  const s = blank(); if (!d || typeof d !== 'object') return s;
  const int = (v, a, b) => Math.min(b, Math.max(a, Math.floor(+v) || a));
  s.gold = int(d.gold, 0, 1e9); s.stage = int(d.stage, 0, STAGES); s.best = int(d.best, 0, 1e6);
  for (const id in d.heroes || {}) if (Object.hasOwn(HEROES, id)) s.heroes[id] = int(d.heroes[id], 1, MAX);
  if (Array.isArray(d.team)) { const t = [...new Set(d.team)].filter(id => Object.hasOwn(s.heroes, id)).slice(0, 4); if (t.length) s.team = t; }
  return s;
}
let S_ = blank(), kept = true;
try { S_ = clean(JSON.parse(localStorage.getItem(KEY))); } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S_)); kept = true; } catch { kept = false; } };

const spread = (n, i, r0 = 120) => { const a = (i / n) * 6.283 + .4 + n, r = r0 + (i % 3) * 22; return [Math.cos(a) * r, Math.sin(a) * r]; };
function pack_(kinds, n, salt) { return Array.from({ length: n }, (_, i) => [kinds[(i * 7 + salt * 3 + (i >> 1)) % kinds.length], ...spread(n, i), (i + salt) % 4 === 0]); }
// golems are slow and heavy: at most two at once
const thin = list => { let g = 0; return list.map(f => f[0] === 'golem' && ++g > 2 ? ['slime', ...f.slice(1)] : f); };
function stage(n) {
  const r = Math.floor((n - 1) / PER), i = (n - 1) % PER, R_ = REGIONS[r], foes = R_.foes.filter(f => NEW[f] <= n), waves = [];
  for (let w = 0; w < (i === PER - 1 ? 2 : 3); w++) waves.push(thin(pack_(foes, Math.min(10, 4 + w + (n > 1) + (n > 4) + Math.floor(n / 9)), n + w)));
  if (i === PER - 1) waves.push([[R_.boss, 0, -130], ...pack_(foes.slice(0, 2), 2 + (r > 2), n)]);
  return { mode: 'stage', n, region: r, theme: R_.id, waves, level: stageLevel(n), gold: stageGold(n), boss: i === PER - 1, bossName: R_.bossName, name: `Màn ${r + 1}-${i + 1}` };
}
function endlessWave(w) {
  const r = Math.floor((w - 1) / 10) % REGIONS.length, R_ = REGIONS[r], boss = w % 10 === 0, foes = R_.foes.filter(f => NEW[f] <= w + 6);
  const list = thin(pack_(foes, Math.min(10, 5 + Math.floor((w % 10) / 2) + Math.floor(w / 15)), w));
  return { theme: R_.id, region: r, level: waveLevel(w), bossName: R_.bossName, boss, list: boss ? [[R_.boss, 0, -130], ...list.slice(0, 3)] : list };
}
const give = id => { if (S_.heroes[id]) return null; S_.heroes[id] = 1; if (S_.team.length < 4) S_.team.push(id); return id; };

Object.entries({ kosu: 1.08, jinpei: 1.18, karma: 1.02, miella: 1 }).forEach(([id, p]) => { HEROES[id].pow = p; });
window.META = {
  REGIONS, PER, STAGES, MAX, GIFTS, WAVE_GIFTS, stage, endlessWave, powerAt, healthAt, cost, stageLevel, stageGold, waveGold,
  get s() { return S_; }, get kept() { return kept; }, save, has: id => Object.hasOwn(S_.heroes, id), level: id => S_.heroes[id] || 1,
  // the checkpoint endless mode may start from
  get checkpoint() { return Math.floor(S_.best / 10) * 10 + 1; },
  unlock(id) { // how this character joins: { kind, text, price, ok }
    for (const n in GIFTS) if (GIFTS[n] === id) return { kind: 'stage', text: `Vượt màn ${Math.ceil(n / PER)}-${(n - 1) % PER + 1} để mở khoá` };
    for (const w in WAVE_GIFTS) if (WAVE_GIFTS[w] === id) return { kind: 'wave', text: `Vượt đợt ${w} ở chế độ Vô tận để mở khoá` };
    const h = HEROES[id], need = NEEDS[h.rare], price = PRICE[h.rare]; if (S_.stage < need) return { kind: 'locked', price, text: `Mời được sau khi vượt màn ${need / PER}-${PER}, giá ${price} vàng` };
    return { kind: 'buy', price, ok: S_.gold >= price, text: S_.gold >= price ? '' : `Còn thiếu ${price - S_.gold} vàng` };
  },
  buy(id) { const u = this.unlock(id); if (this.has(id) || u.kind !== 'buy' || !u.ok) return false; S_.gold -= u.price; give(id); save(); return true; },
  // the most levels, up to n, that the purse allows
  quote(id, n) { let l = this.level(id), g = 0, k = 0; while (k < n && l < MAX && g + cost(l) <= S_.gold) { g += cost(l); l++; k++; } return { levels: k, gold: g }; },
  upgrade(id, n) { const q = this.quote(id, n); if (!this.has(id) || !q.levels) return 0; S_.gold -= q.gold; S_.heroes[id] += q.levels; save(); return q.levels; },
  toggle(id) { const t = S_.team, i = t.indexOf(id); if (i >= 0) { if (t.length < 2) return 'Đội cần ít nhất một người'; t.splice(i, 1); } else { if (!this.has(id)) return ''; if (t.length >= 4) return 'Đội đã đủ 4 người, hãy bỏ bớt một người'; t.push(id); } save(); return ''; },
  winStage(n) { const first = n > S_.stage, gold = stageGold(n) * (first ? 2 : 1), joined = []; S_.gold += gold; if (first) { S_.stage = n; if (GIFTS[n] && give(GIFTS[n])) joined.push(GIFTS[n]); } save(); return { first, gold, joined }; },
  winWave(w) { const gold = waveGold(w), joined = []; S_.gold += gold; S_.best = Math.max(S_.best, w); if (WAVE_GIFTS[w] && give(WAVE_GIFTS[w])) joined.push(WAVE_GIFTS[w]); save(); return { gold, joined }; },
  code: () => btoa(JSON.stringify(S_)), load(c) { try { const d = JSON.parse(atob(c.trim())); if (d.v !== 1 || !d.heroes) return false; S_ = clean(d); save(); return true; } catch { return false; } },
  wipe() { S_ = blank(); save(); },
};
}
