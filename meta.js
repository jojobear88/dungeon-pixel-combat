// Progress outside the fight: regions, stages, gold, levels, unlocks and the save. No drawing here.
{
const { HEROES } = CAST, KEY = 'furedia-pixel-save', MAX = 100;
const REGIONS = [
  { id: 'forest', name: 'Rừng cổng vỡ', foes: ['slime', 'slime', 'rabbit', 'boar', 'mother', 'turtle'], boss: 'alpha', bossName: 'Thỏ đầu đàn' },
  { id: 'desert', name: 'Sa mạc nứt', foes: ['slime', 'rabbit', 'golem', 'mole', 'boar', 'shroom'], boss: 'colossus', bossName: 'Khổng lồ đá' },
  { id: 'ice', name: 'Hang băng xanh', foes: ['slime', 'rabbit', 'wisp', 'beetle', 'turtle', 'shroom'], boss: 'alpha', bossName: 'Thỏ tuyết đầu đàn' },
  { id: 'lava', name: 'Lòng núi lửa', foes: ['rabbit', 'wisp', 'golem', 'beetle', 'mole', 'boar'], boss: 'colossus', bossName: 'Khổng lồ dung nham' },
  { id: 'void', name: 'Lõi hầm ngục', foes: ['wisp', 'golem', 'rabbit', 'mother', 'turtle', 'shroom', 'beetle'], boss: 'kuro', bossName: 'Giáo sư Kuro' },
  { id: 'swamp', name: 'Đầm nấm mù', foes: ['slime', 'mole', 'shroom', 'mother', 'turtle', 'beetle', 'rabbit'], boss: 'toad', bossName: 'Cóc chúa đầm lầy' },
  { id: 'sky', name: 'Thành mây vàng', foes: ['wisp', 'boar', 'beetle', 'golem', 'shroom', 'turtle', 'rabbit'], boss: 'eye', bossName: 'Mắt bão' },
];
const PER = 6, STAGES = REGIONS.length * PER;
const NEW = { slime: 1, rabbit: 2, golem: 7, wisp: 13, boar: 3, mother: 4, turtle: 5, mole: 8, shroom: 10, beetle: 14 }; // first stage in which a monster may appear

// free characters for clearing a stage for the first time, or for reaching a wave in endless mode
const GIFTS = { 2: 'draeven', 4: 'rodrick', 6: 'sakura', 9: 'ryota', 12: 'thorn', 18: 'lycaon', 24: 'orem', 30: 'kuro' }, WAVE_GIFTS = { 15: 'blaidd', 25: 'asgore' };
// Recruiting is paid with gold earned in play, never with money. Odds are in percent.
const RECRUIT = { price: 900, odds: { 4: 75, 5: 21, 6: 4 }, sure: 60, refund: { 4: 60, 5: 120, 6: 300 } };
const START = ['kosu', 'jinpei', 'karma', 'miella'];

const powerAt = l => 1 + (l - 1) * .045, healthAt = l => 1 + (l - 1) * .04;
const cost = l => Math.round(20 + 6 * l ** 1.25);              // gold to go from level l to l + 1
const stageLevel = n => Math.round(1 + (n - 1) * 1.45), waveLevel = w => Math.round(1 + (w - 1) * 1.1);
const stageGold = n => 200 + 60 * (n - 1) + (n % PER ? 0 : 200), waveGold = w => 40 + 12 * w + (w % 10 ? 0 : 20 * w);

// Gold for watching an ad on the recruit screen. The day only ever moves forward, so setting the clock back brings nothing.
const FREE = { gold: 300, times: 3 }, today = () => { const d = new Date; return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
let extra = 0; // what the last stage paid, until it has been doubled once
const blank = () => ({ v: 1, gold: 0, heroes: Object.fromEntries(START.map(id => [id, 1])), team: [...START], stage: 0, best: 0, trials: {}, duel: 0, pity: 0, ads: { day: 0, n: 0 } });
// anything read back is checked, so an old or damaged save can never break the game
function clean(d) {
  const s = blank(); if (!d || typeof d !== 'object') return s;
  const int = (v, a, b) => Math.min(b, Math.max(a, Math.floor(+v) || a));
  s.gold = int(d.gold, 0, 1e9); s.stage = int(d.stage, 0, STAGES); s.best = int(d.best, 0, 1e6);
  if (d.ads && typeof d.ads === 'object') s.ads = { day: int(d.ads.day, 0, today() + 7), n: int(d.ads.n, 0, FREE.times) };
  s.pity = int(d.pity, 0, RECRUIT.sure - 1); s.duel = int(d.duel, 0, LADDER.length); for (const { id } of REGIONS) { const t = d.trials && Object.hasOwn(d.trials, id) && d.trials[id]; if (Array.isArray(t)) s.trials[id] = TIERS.map((_, i) => Math.min(35999, Math.max(0, Math.round(+t[i]) || 0))); }
  for (const id in d.heroes || {}) if (Object.hasOwn(HEROES, id)) s.heroes[id] = int(d.heroes[id], 1, MAX);
  if (Array.isArray(d.team)) { const t = [...new Set(d.team)].filter(id => Object.hasOwn(s.heroes, id)).slice(0, 4); if (t.length) s.team = t; }
  return s;
}
let S_ = blank(), kept = true; // the save itself is read further down, once every table clean() checks against exists
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S_)); kept = true; } catch { kept = false; } };

const spread = (n, i, r0 = 120) => { const a = (i / n) * 6.283 + .4 + n, r = r0 + (i % 3) * 22; return [Math.cos(a) * r, Math.sin(a) * r]; };
function pack_(kinds, n, salt) { return Array.from({ length: n }, (_, i) => [kinds[(i * 7 + salt * 3 + (i >> 1)) % kinds.length], ...spread(n, i), (i + salt) % 4 === 0]); }
// how many of the demanding monsters may come at once; the rest of the pack is made of simple ones
const MOST = { golem: 2, turtle: 2, mole: 2, boar: 2, mother: 1, shroom: 1, beetle: 3 };
const thin = list => { const c = {}; return list.map(f => (c[f[0]] = (c[f[0]] || 0) + 1) > (MOST[f[0]] || 99) ? [c[f[0]] % 2 ? 'rabbit' : 'slime', ...f.slice(1)] : f); };
const HOLD = 45, ELITE = 3; // every region's stage 5 is held against the clock, and its stage 3 ends with an elite monster
function stage(n) {
  const r = Math.floor((n - 1) / PER), i = (n - 1) % PER, R_ = REGIONS[r], foes = R_.foes.filter(f => NEW[f] <= n), waves = [];
  for (let w = 0; w < (i === PER - 1 ? 2 : 3); w++) waves.push(thin(pack_(foes, Math.min(10, 4 + w + (n > 1) + (n > 4) + Math.floor(n / 9)), n + w)));
  const run = { mode: 'stage', n, region: r, theme: R_.id, level: stageLevel(n), gold: stageGold(n), boss: i === PER - 1, bossName: R_.bossName, name: `Màn ${r + 1}-${i + 1}` };
  if (i === ELITE - 1) { const e = foes.at(-1); waves[2] = [[e === 'beetle' || e === 'shroom' ? 'boar' : e, 0, -130, false, true], ...waves[2].slice(0, 2 + (r > 1))]; }
  if (i === 4) return { ...run, hold: HOLD, cap: Math.min(8, 4 + Math.floor(n / 8)), waves: [waves[1]] };
  if (i === PER - 1) waves.push([[R_.boss, 0, -130], ...pack_(foes.slice(0, 2), 2 + (r > 2), n)]);
  return { ...run, waves };
}
function endlessWave(w) {
  const r = Math.floor((w - 1) / 10) % REGIONS.length, R_ = REGIONS[r], boss = w % 10 === 0, foes = R_.foes.filter(f => NEW[f] <= w + 6);
  const list = thin(pack_(foes, Math.min(10, 5 + Math.floor((w % 10) / 2) + Math.floor(w / 15)), w));
  return { theme: R_.id, region: r, level: waveLevel(w), bossName: R_.bossName, boss, list: boss ? [[R_.boss, 0, -130], ...list.slice(0, 3)] : list };
}
// ---------- boss trials: any boss already beaten, three times harder each step ----------
const TIERS = [
  { name: 'Thường', add: 0, tough: 1.1, first: 1.5, again: .15, twist: 'Trùm mạnh hơn một chút' },
  { name: 'Khó', add: 10, tough: 1.25, first: 2.5, again: .2, twist: 'Trùm gọi thêm quái' },
  { name: 'Ác mộng', add: 22, tough: 1.4, first: 4, again: .25, twist: 'Trùm luôn nổi giận, mưa đạn rơi liên tục' },
];
const trialLevel = (r, t) => stageLevel((r + 1) * PER) + TIERS[t].add, trialGold = (r, t, again) => Math.round(stageGold((r + 1) * PER) * TIERS[t][again ? 'again' : 'first'] / 10) * 10;
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const trial = (r, t) => { const R_ = REGIONS[r]; return { mode: 'trial', region: r, tier: t, theme: R_.id, level: trialLevel(r, t), tough: TIERS[t].tough, boss: true, bossName: R_.bossName, waves: [[[R_.boss, 0, -130]]], adds: ['slime', R_.foes.find(f => f === 'beetle' || f === 'boar')], name: `${R_.bossName} · ${TIERS[t].name}` }; };

// ---------- team duels: a ladder of set teams, and a friend's team from a code ----------
const LADDER = [
  ['Đội Tập sự', 3, 'batler alain breiner tobi'], ['Đội Tuần rừng', 9, 'thorn wolfram eleonora corca'], ['Hội Song kiếm', 15, 'suzume zhabael sakura tennesis'],
  ['Thiện xạ sa mạc', 22, 'brad dalton randy tahran'], ['Hội Pháp sư', 29, 'shiori rhyth vesper ashley'], ['Quyền sư núi tuyết', 36, 'yohack kamui mountain takumi'],
  ['Cấm vệ khiên vàng', 44, 'billford thrain draeven asgore'], ['Vua hầm ngục', 53, 'kuro wundo stavish teriq'], ['Huyền thoại Furedia', 63, 'sakagami elios craig qingwei'],
].map(([name, level, ids], i) => ({ name, level, team: ids.split(' ').map(id => [id, level]), gold: 400 + 350 * i, skill: .15 + i * .06, edge: [.74, .76, .78, .8, .8, .82, .7, .7, .9][i] })); // edge: the share of a hero's full strength the early teams fight with
const EVEN = 30, duelRun = (name, team, skill, rung = -1, level = 0, edge = 1) => ({ mode: 'duel', theme: REGIONS[rung < 0 ? 6 : Math.min(rung, 6)].id, name, rung, duel: { team, skill, level, edge } });
const TAG = 'FD1:';
// A team code is plain text such as FD1:kosu.32-jinpei.1. Anything that is not exactly that is refused.
function readTeam(code) {
  const c = String(code).trim(); if (c.length > 160 || !c.startsWith(TAG)) return null; const seen = new Set, team = [];
  for (const p of c.slice(TAG.length).split('-')) { const m = /^([a-z]{1,20})\.(\d{1,3})$/.exec(p); if (!m || !Object.hasOwn(HEROES, m[1]) || seen.has(m[1])) return null; seen.add(m[1]); team.push([m[1], Math.min(MAX, Math.max(1, +m[2]))]); }
  return team.length && team.length <= 4 ? team : null;
}
// everyone who is not a stage or wave reward can be drawn, the starting four included (they only gain levels)
const POOL = { 4: [], 5: [], 6: [] }, REWARDS = new Set([...Object.values(GIFTS), ...Object.values(WAVE_GIFTS)]); for (const id in HEROES) if (!REWARDS.has(id)) POOL[HEROES[id].rare].push(id);
try { S_ = clean(JSON.parse(localStorage.getItem(KEY))); } catch { }
const give = id => { if (S_.heroes[id]) return null; S_.heroes[id] = 1; if (S_.team.length < 4) S_.team.push(id); return id; };

Object.entries({ kosu: 1.08, jinpei: 1.18, karma: 1.02, miella: 1 }).forEach(([id, p]) => { HEROES[id].pow = p; });
window.META = {
  REGIONS, PER, STAGES, MAX, GIFTS, WAVE_GIFTS, stage, endlessWave, powerAt, healthAt, cost, stageLevel, stageGold, waveGold,
  TIERS, LADDER, EVEN, trial, trialLevel, trialGold, clock, readTeam,
  best: (r, t) => (S_.trials[REGIONS[r].id]?.[t] || 0) / 10, // seconds, or 0 when not beaten yet
  duel: i => duelRun(LADDER[i].name, LADDER[i].team, LADDER[i].skill, i, 0, LADDER[i].edge), friend: (team, even) => duelRun('Đội bạn', team, .5, -1, even ? EVEN : 0),
  teamCode: () => TAG + S_.team.map(id => `${id}.${S_.heroes[id]}`).join('-'),
  winTrial({ region: r, tier: t }, secs) { const l = S_.trials[REGIONS[r].id] ||= TIERS.map(() => 0), was = l[t], now = Math.max(1, Math.round(secs * 10)), gold = trialGold(r, t, was > 0); S_.gold += gold; if (!was || now < was) l[t] = now; save(); return { first: !was, record: was > 0 && now < was, time: now / 10, gold, joined: [] }; },
  winDuel({ rung }) { const first = rung >= 0 && rung === S_.duel, gold = first ? LADDER[rung].gold : 0; if (first) { S_.gold += gold; S_.duel++; save(); } return { first, gold, joined: [] }; },
  get s() { return S_; }, get kept() { return kept; }, save, has: id => Object.hasOwn(S_.heroes, id), level: id => S_.heroes[id] || 1,
  // the checkpoint endless mode may start from
  get checkpoint() { return Math.floor(S_.best / 10) * 10 + 1; },
  unlock(id) { // how this character joins: { kind, text, price, ok }
    for (const n in GIFTS) if (GIFTS[n] === id) return { kind: 'stage', text: `Vượt màn ${Math.ceil(n / PER)}-${(n - 1) % PER + 1} để mở khoá` };
    for (const w in WAVE_GIFTS) if (WAVE_GIFTS[w] === id) return { kind: 'wave', text: `Vượt đợt ${w} ở chế độ Vô tận để mở khoá` };
    return { kind: 'recruit', text: 'Nhận được khi Chiêu mộ' };
  },
  RECRUIT,
  get pool() { return POOL; }, get sureIn() { return RECRUIT.sure - S_.pity; },
  // Pays, draws and saves in one go, before anything is shown, so a reload cannot take a draw back. Null when gold is short.
  recruit(n) {
    const pay = RECRUIT.price * n; if (n !== 1 && n !== 10 || S_.gold < pay) return null; S_.gold -= pay; const out = [], { odds, sure, refund } = RECRUIT;
    for (let i = 0; i < n; i++) {
      const five = n === 10 && i === 9 && !out.some(o => o.rare > 4), x = Math.random() * (five ? odds[5] + odds[6] : 100), rare = S_.pity >= sure - 1 || x < odds[6] ? 6 : five || x < odds[6] + odds[5] ? 5 : 4, l = POOL[rare], id = l[Math.random() * l.length | 0];
      S_.pity = rare === 6 ? 0 : S_.pity + 1;
      if (give(id)) out.push({ id, rare, fresh: true }); else if (S_.heroes[id] < MAX) out.push({ id, rare, level: ++S_.heroes[id] }); else { S_.gold += refund[rare]; out.push({ id, rare, refund: refund[rare] }); }
    }
    save(); return out;
  },
  // the most levels, up to n, that the purse allows
  quote(id, n) { let l = this.level(id), g = 0, k = 0; while (k < n && l < MAX && g + cost(l) <= S_.gold) { g += cost(l); l++; k++; } return { levels: k, gold: g }; },
  upgrade(id, n) { const q = this.quote(id, n); if (!this.has(id) || !q.levels) return 0; S_.gold -= q.gold; S_.heroes[id] += q.levels; save(); return q.levels; },
  toggle(id) { const t = S_.team, i = t.indexOf(id); if (i >= 0) { if (t.length < 2) return 'Đội cần ít nhất một người'; t.splice(i, 1); } else { if (!this.has(id)) return ''; if (t.length >= 4) return 'Đội đã đủ 4 người, hãy bỏ bớt một người'; t.push(id); } save(); return ''; },
  FREE, get freeLeft() { return today() > S_.ads.day ? FREE.times : FREE.times - S_.ads.n; },
  freeGold() { if (this.freeLeft < 1) return 0; if (today() > S_.ads.day) S_.ads = { day: today(), n: 0 }; S_.ads.n++; S_.gold += FREE.gold; save(); return FREE.gold; },
  get extra() { return extra; }, doubleGold() { const g = extra; extra = 0; if (g) { S_.gold += g; save(); } return g; },
  winStage(n) { const first = n > S_.stage, gold = stageGold(n) * (first ? 2 : 1), joined = []; S_.gold += gold; extra = gold; if (first) { S_.stage = n; if (GIFTS[n] && give(GIFTS[n])) joined.push(GIFTS[n]); } save(); return { first, gold, joined }; },
  winWave(w) { const gold = waveGold(w), joined = []; S_.gold += gold; S_.best = Math.max(S_.best, w); if (WAVE_GIFTS[w] && give(WAVE_GIFTS[w])) joined.push(WAVE_GIFTS[w]); save(); return { gold, joined }; },
  code: () => btoa(JSON.stringify(S_)), load(c) { try { const d = JSON.parse(atob(c.trim())); if (d.v !== 1 || !d.heroes) return false; S_ = clean(d); save(); return true; } catch { return false; } },
  wipe() { S_ = blank(); save(); },
};
}
