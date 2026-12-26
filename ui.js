// Menus: home, stage map, team select with upgrades, and the result sheet.
{
const { HEROES, ELEMENTS, CLASSES } = CAST, G = window.GAME, $ = s => document.querySelector(s), num = n => n.toLocaleString('vi-VN');
for (const [id, rare] of [['kosu', 5], ['jinpei', 6], ['karma', 4], ['miella', 4]]) HEROES[id].rare = rare;
const IDS = Object.keys(HEROES), STAR = r => `${r} sao`;
const SCREENS = ['#home', '#map', '#team', '#result', '#trials', '#duel', '#recruit'], PAGES = ['#map', '#team', '#trials', '#duel', '#recruit'];
let pending = null, picked = null, show = null, showT = 0, showN = 0, filter = 'all';

function open(id) { for (const s of SCREENS) $(s).hidden = s !== id; document.body.classList.toggle('sheet', PAGES.includes(id)); document.querySelectorAll('.gold').forEach(e => { e.textContent = `${num(META.s.gold)} vàng`; }); if (id === '#home') { const c = canvas(16, 16); icon(c, 'coin'); $('#bar .gold').prepend(c); } }
const next = () => Math.min(META.STAGES, META.s.stage + 1), stageName = n => `${Math.ceil(n / META.PER)}-${(n - 1) % META.PER + 1}`;

// ---------- portraits: drawn once each, a few per frame ----------
const faces = {}, queue = [];
function face(id) { if (!faces[id]) { faces[id] = canvas(44, 44); queue.push(id); } return faces[id]; }
function drawFace(id) { const kit = HEROES[id]; G.bust(G.rigged(kit, kit.k), 1.7, 18); const g = faces[id].getContext('2d'); g.drawImage(R.cv, OX - 22, OY - 66, 44, 44, 0, 0, 44, 44); document.querySelectorAll(`canvas[data-face=${id}]`).forEach(stampFace); }
function stampFace(c) { const g = c.getContext('2d'); g.clearRect(0, 0, 44, 44); g.drawImage(face(c.dataset.face), 0, 0); }
const faceTag = id => `<canvas data-face="${id}" width="44" height="44" style="--c:${HEROES[id].hue}"></canvas>`;
const paintFaces = root => root.querySelectorAll('canvas[data-face]').forEach(stampFace);

// ---------- pixel icons: [colour, x, y, w, h] on a 16 x 16 grid ----------
const w_ = '#fff6e6', g_ = '#ffd24f', c_ = '#ff8a6b', k_ = '#1a1530', speaker = [[w_, 2, 6, 3, 4], [w_, 5, 5, 1, 6], [w_, 6, 4, 1, 8], [w_, 7, 3, 1, 10]], diag = (c, n, x, y, d, s = 2) => Array.from({ length: n }, (_, i) => [c, x + i * d, y + i, s, s]);
const ICONS = {
  map: [[w_, 1, 3, 5, 11], ['#e0c89a', 6, 2, 4, 11], [w_, 10, 3, 5, 11], ['#4f9a5a', 2, 5, 3, 3], [c_, 3, 11, 2, 1], [c_, 6, 10, 1, 1], [c_, 8, 9, 1, 1], [c_, 10, 8, 1, 1], [c_, 11, 4, 1, 1], [c_, 13, 4, 1, 1], [c_, 12, 5, 1, 1], [c_, 11, 6, 1, 1], [c_, 13, 6, 1, 1]],
  endless: [[g_, 2, 4, 4, 2], [g_, 1, 5, 2, 6], [g_, 2, 10, 4, 2], [g_, 10, 4, 4, 2], [g_, 13, 5, 2, 6], [g_, 10, 10, 4, 2], ...diag(c_, 5, 5, 5, 1), ...diag(g_, 5, 9, 5, -1)],
  boss: [[g_, 1, 1, 2, 4], [g_, 2, 4, 3, 2], [g_, 13, 1, 2, 4], [g_, 11, 4, 3, 2], [w_, 4, 4, 8, 7], [w_, 3, 5, 10, 5], [w_, 5, 11, 6, 3], [k_, 4, 7, 3, 2], [k_, 9, 7, 3, 2], [c_, 5, 7, 1, 1], [c_, 10, 7, 1, 1], [k_, 7, 10, 2, 1], [k_, 6, 12, 1, 2], [k_, 9, 12, 1, 2]],
  duel: [...diag(w_, 9, 2, 1, 1), ...diag('#bfe0e0', 9, 12, 1, -1), ...diag(c_, 4, 10, 10, 1), ...diag(c_, 4, 4, 10, -1), ...diag(g_, 5, 12, 7, -1), ...diag(g_, 5, 2, 7, 1)],
  star: [[g_, 7, 1, 2, 3], [g_, 6, 4, 4, 2], [g_, 1, 6, 14, 2], [g_, 3, 8, 10, 2], [g_, 4, 10, 8, 2], [g_, 3, 12, 4, 2], [g_, 9, 12, 4, 2], [w_, 7, 3, 1, 4], [w_, 5, 7, 2, 1]],
  coin: [[g_, 4, 2, 8, 12], [g_, 2, 4, 12, 8], [w_, 5, 3, 3, 1], [w_, 3, 5, 1, 3], ['#a8662a', 7, 5, 2, 6]],
  sound: [...speaker, [g_, 10, 6, 1, 4], [g_, 12, 4, 1, 8]], quiet: [...speaker, ...diag(c_, 5, 9, 5, 1), ...diag(c_, 5, 13, 5, -1)],
  install: [[w_, 7, 1, 2, 7], [w_, 3, 6, 10, 2], [w_, 4, 8, 8, 1], [w_, 5, 9, 6, 1], [w_, 7, 10, 2, 1], [g_, 2, 13, 12, 2]],
};
function icon(c, name) { c.width = c.height = 16; c.setAttribute('aria-hidden', 'true'); const g = c.getContext('2d'); for (const [f, ...r] of ICONS[name]) { g.fillStyle = f; g.fillRect(...r); } }
document.querySelectorAll('canvas[data-icon]').forEach(c => icon(c, c.dataset.icon));

// ---------- home ----------
const fresh = () => !META.s.stage && !META.s.best;
function home() {
  const n = next(), done = META.s.stage >= META.STAGES, r = META.REGIONS[Math.ceil(n / META.PER) - 1], bosses = Math.floor(META.s.stage / META.PER), rolls = Math.floor(META.s.gold / META.RECRUIT.price); pending = null; closeHelp(); open('#home');
  $('#play').innerHTML = fresh() ? `Bắt đầu chơi<span>${r.name}</span>` : `${done ? 'Đánh lại' : META.s.stage ? 'Tiếp tục' : 'Vào'} màn ${stageName(n)}<span>${r.name} · Cấp nên có: ${META.stageLevel(n)}</span>`;
  $('#own').innerHTML = [0, 1, 2, 3].map(i => { const id = META.s.team[i]; return id ? `<span>${faceTag(id)}Cấp ${META.level(id)}</span>` : '<span class="none">+</span>'; }).join(''); paintFaces($('#own'));
  $('#own').setAttribute('aria-label', `Đội hình, có ${Object.keys(META.s.heroes).length} trên ${IDS.length} nhân vật`);
  $('#call i').hidden = !rolls; $('#call').setAttribute('aria-label', rolls ? 'Chiêu mộ, đã đủ vàng' : 'Chiêu mộ');
  const state = (id, t, shut) => { $(id + ' small').textContent = t; $(id).classList.toggle('shut', !!shut); };
  state('#maps', `${META.s.stage}/${META.STAGES} màn`); state('#endless', META.s.best ? `Kỷ lục đợt ${META.s.best}` : 'Chưa có kỷ lục');
  state('#trial', bosses ? `Đã mở ${bosses}/${META.REGIONS.length} trùm` : `Mở sau màn 1-${META.PER}`, !bosses); state('#versus', `Thắng ${META.s.duel}/${META.LADDER.length} đội`);
  $('#kept').hidden = META.kept; sound();
}
function sound() { const off = $('#mute').getAttribute('aria-pressed') === 'true'; $('#sound').setAttribute('aria-pressed', !off); $('#sound').title = off ? 'Bật tiếng' : 'Tắt tiếng'; icon($('#sound canvas'), off ? 'quiet' : 'sound'); }
$('#sound').onclick = () => { $('#mute').click(); sound(); };
$('#play').onclick = () => fresh() ? enterFight({ mode: 'stage', n: 1 }, $('#play')) : pick({ mode: 'stage', n: next() });

// ---------- how to play: opened by hand, and once by itself before a new player's first fight ----------
const SEEN = 'furedia-pixel-help'; let seen = false, after = null, back = null;
try { seen = !!localStorage.getItem(SEEN); } catch { }
function openHelp(go) {
  after = go || null; back = document.activeElement; seen = true; try { localStorage.setItem(SEEN, '1'); } catch { }
  $('#helpGo').textContent = go ? 'Vào trận' : 'Đã hiểu'; for (const s of SCREENS) $(s).inert = true; $('#help').hidden = false; $('#help').scrollTop = 0; $('#helpGo').focus({ preventScroll: true });
}
function closeHelp() { if ($('#help').hidden) return; $('#help').hidden = true; after = null; for (const s of SCREENS) $(s).inert = false; back?.focus?.(); }
$('#helpGo').onclick = () => { const go = after; closeHelp(); go?.(); }; $('#how').onclick = () => openHelp();
$('#help').onclick = e => { if (e.target === $('#help')) closeHelp(); };
function enterFight(p, b) { const go = () => { b.textContent = 'Đang mở cổng…'; setTimeout(() => G.begin(runOf(p)), 30); }; if (fresh() && !seen) openHelp(go); else go(); }

// ---------- installing: only where the browser offers it ----------
let offer = null; const installs = off => document.querySelectorAll('.install').forEach(b => { b.hidden = off; });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; installs(false); });
addEventListener('appinstalled', () => { offer = null; installs(true); });
document.querySelectorAll('.install').forEach(b => { b.onclick = async () => { const o = offer; offer = null; installs(true); if (!$('#help').hidden) $('#helpGo').focus(); try { await o?.prompt(); } catch { } }; });
$('#maps').onclick = () => map(); $('#own').onclick = () => { pending = null; team(); };
$('#endless').onclick = () => pick({ mode: 'endless', from: META.checkpoint });
document.querySelectorAll('.back').forEach(b => { b.onclick = () => home(); });

// ---------- stage map ----------
function map() {
  open('#map'); const at = next();
  $('#regions').innerHTML = META.REGIONS.map((r, i) => { const T = THEMES[r.id], open_ = META.s.stage >= i * META.PER; return `<section style="background:${T.grass[i === 2 ? 0 : 1]};--tile:${T.tiles[3]};--joint:${T.joint}"><div class="info"><h2>${r.name}</h2><p>${open_ ? `Trùm: ${r.bossName}` : `Vượt màn ${i}-${META.PER} để mở`}</p></div><ol>${Array.from({ length: META.PER }, (_, k) => { const n = i * META.PER + k + 1, won = n <= META.s.stage, can = n <= META.s.stage + 1, gift = !won && META.GIFTS[n]; return `<li><button type="button" data-n="${n}" ${can ? '' : 'disabled'} class="${won ? 'won' : n === at ? 'now' : ''}"><b>${i + 1}-${k + 1}</b><span>${won ? 'Đã qua' : k === META.PER - 1 ? 'Trùm' : `Cấp ${META.stageLevel(n)}`}</span><em>${num(META.stageGold(n) * (won ? 1 : 2))} vàng</em>${gift ? `<i>${HEROES[gift].name}</i>` : ''}</button></li>`; }).join('')}</ol></section>`; }).join('');
  $('#regions').querySelectorAll('button').forEach(b => { b.onclick = () => pick({ mode: 'stage', n: +b.dataset.n }); });
  $('#regions .now')?.scrollIntoView({ block: 'center' });
}

// ---------- boss trials ----------
function trials() {
  open('#trials');
  $('#bosses').innerHTML = META.REGIONS.map((r, i) => { const T = THEMES[r.id], can = META.s.stage >= (i + 1) * META.PER; return `<section style="background:${T.grass[i === 2 ? 0 : 1]};--tile:${T.tiles[3]};--joint:${T.joint}"><div class="info"><h2>${r.bossName}</h2><p>${can ? r.name : `Vượt màn ${i + 1}-${META.PER} để mở`}</p></div><ol>${META.TIERS.map((t, k) => { const best = META.best(i, k), open_ = can && (!k || META.best(i, k - 1) > 0); return `<li><button type="button" data-r="${i}" data-t="${k}" ${open_ ? '' : 'disabled'} class="${best ? 'won' : ''}"><b>${t.name}</b><span>Cấp ${META.trialLevel(i, k)}${best ? ` · ${META.clock(best)}` : ''}</span><em>${num(META.trialGold(i, k, best > 0))} vàng</em></button></li>`; }).join('')}</ol></section>`; }).join('');
  $('#bosses').querySelectorAll('button').forEach(b => { b.onclick = () => pick({ mode: 'trial', r: +b.dataset.r, t: +b.dataset.t }); });
}
$('#trial').onclick = () => trials();

// ---------- team duels ----------
function duel() {
  open('#duel'); $('#mine').value = META.teamCode(); $('#duelNote').textContent = '';
  $('#ladder').innerHTML = META.LADDER.map((d, i) => { const won = i < META.s.duel, can = i <= META.s.duel; return `<li><button type="button" data-i="${i}" ${can ? '' : 'disabled'} class="${won ? 'won' : i === META.s.duel ? 'now' : ''}"><span class="mug">${d.team.map(([id]) => faceTag(id)).join('')}</span><b>${i + 1}. ${d.name}</b><span>Cấp ${d.level} · ${won ? 'Đã thắng' : can ? `${num(d.gold)} vàng` : 'Thắng đội trước để mở'}</span></button></li>`; }).join('');
  $('#ladder').querySelectorAll('button').forEach(b => { b.onclick = () => pick({ mode: 'duel', i: +b.dataset.i }); }); paintFaces($('#ladder'));
}
$('#versus').onclick = () => duel();
$('#copyTeam').onclick = async () => { const c = $('#mine'); c.select(); try { await navigator.clipboard.writeText(c.value); $('#duelNote').textContent = 'Đã chép mã đội. Gửi cho bạn bè để họ đấu với đội của bạn.'; } catch { $('#duelNote').textContent = 'Hãy chép mã đang được chọn.'; } };
$('#fight').onclick = () => { const team_ = META.readTeam($('#theirs').value); if (!team_) { $('#duelNote').textContent = 'Mã đội không đúng. Hãy chép lại toàn bộ mã.'; return; } pick({ mode: 'duel', i: -1, team: team_, even: $('#even').checked }); };

// ---------- recruiting ----------
let from = 'home', reveal = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function recruit(f) {
  from = f; open('#recruit'); $('#drawn').innerHTML = ''; $('#drawn').className = ''; const { odds, refund, price } = META.RECRUIT;
  $('#odds').innerHTML = [6, 5, 4].map(r => `<li class="r${r}"><b>${STAR(r)}</b> ${odds[r]}%</li>`).join('');
  $('#rules').textContent = `Mỗi nhân vật cùng số sao có tỉ lệ như nhau. Lượt 10 chắc chắn có ít nhất một nhân vật 5 sao trở lên. Trùng nhân vật thì nhân vật đó lên 1 cấp, nếu đã cấp ${META.MAX} thì hoàn ${refund[4]}, ${refund[5]} hoặc ${refund[6]} vàng theo số sao.`;
  $('#draw1').innerHTML = `Chiêu mộ 1<span>${num(price)} vàng</span>`; $('#draw10').innerHTML = `Chiêu mộ 10<span>${num(price * 10)} vàng</span>`; purse(); offerOn('free_gold');
}
function purse() {
  const { price, sure } = META.RECRUIT, g = META.s.gold; document.querySelectorAll('.gold').forEach(e => { e.textContent = `${num(g)} vàng`; });
  $('#sure').textContent = META.sureIn === 1 ? 'Lượt tới chắc chắn có nhân vật 6 sao' : `Chắc chắn có 6 sao trong ${META.sureIn} lượt tới (tối đa ${sure} lượt)`;
  $('#draw1').disabled = g < price; $('#draw10').disabled = g < price * 10; $('#short').textContent = g < price ? `Còn thiếu ${num(price - g)} vàng cho 1 lượt` : '';
}
function draw(n) {
  const l = META.recruit(n); if (!l) return purse(); const box = $('#drawn'); clearTimeout(reveal); purse();
  box.innerHTML = l.map((o, i) => `<li class="r${o.rare}" style="--i:${i}">${faceTag(o.id)}<b>${HEROES[o.id].name}</b><span>${STAR(o.rare)}</span><em>${o.fresh ? 'Mới gia nhập' : o.level ? `Trùng, lên cấp ${o.level}` : `Trùng, hoàn ${o.refund} vàng`}</em></li>`).join(''); paintFaces(box);
  box.className = calm.matches ? 'done' : 'play'; if (!calm.matches) reveal = setTimeout(skip, 900 + n * 150); $('#skip').hidden = calm.matches; box.scrollIntoView({ block: 'nearest' });
}
function skip() { clearTimeout(reveal); $('#drawn').className = 'done'; $('#skip').hidden = true; }
$('#draw1').onclick = () => draw(1); $('#draw10').onclick = () => draw(10); $('#skip').onclick = $('#drawn').onclick = skip;
$('#call').onclick = () => recruit('home'); $('#call2').onclick = () => recruit('team'); $('#recruit .back').onclick = () => from === 'team' ? team() : home();

// ---------- rewards for watching an ad: always the player's choice, and only when an ad is there ----------
const OFFERS = { double_gold: ['#double', '#doubleNote', '#result', () => META.extra, () => META.doubleGold()], free_gold: ['#free', '#freeNote', '#recruit', () => META.freeLeft > 0 && META.FREE.gold, () => META.freeGold()] };
function offers() {
  for (const p in OFFERS) { const [b, , , worth] = OFFERS[p], g = worth(); $(b).hidden = !(g && ADS.ready(p)); if (g) $(b).innerHTML = `Nhận ${p === 'double_gold' ? 'thêm ' : ''}${num(g)} vàng<span>Xem một quảng cáo${p === 'free_gold' ? ` · còn ${META.freeLeft} lần hôm nay` : ''}</span>`; }
}
function offerOn(p) { $(OFFERS[p][1]).textContent = ''; if (OFFERS[p][3]()) ADS.prepare(p); else offers(); }
ADS.onchange = offers;
for (const p in OFFERS) { const [b, note_, screen, worth, pay] = OFFERS[p];
  $(b).onclick = async () => {
    const r = await ADS.show(p), g = r === 'viewed' ? pay() : 0; if (g) { G.cheer(); purse(); if (p === 'double_gold') $('#resGold').textContent = `+${num(g * 2)} vàng`; }
    $(note_).textContent = g ? `Đã nhận ${num(g)} vàng` : r === 'dismissed' ? 'Chưa xem hết quảng cáo nên chưa nhận vàng' : 'Lúc này chưa có quảng cáo';
    if (!$(screen).hidden) { if (worth() && r !== 'none') ADS.prepare(p); else offers(); $(p === 'free_gold' ? '#draw1' : '#again').focus({ preventScroll: true }); }
  };
}

// ---------- team select ----------
function pick(p) { pending = p; team(); }
const runOf = p => Object.assign(p.mode === 'stage' ? META.stage(p.n) : p.mode === 'trial' ? META.trial(p.r, p.t) : p.mode === 'duel' ? (p.i < 0 ? META.friend(p.team, p.even) : META.duel(p.i)) : { mode: 'endless', from: p.from }, { pend: p });
function goText() { if (!pending) return 'Chọn màn'; return pending.mode === 'stage' ? `Vào màn ${stageName(pending.n)}` : pending.mode === 'endless' ? `Vào từ đợt ${pending.from}` : pending.mode === 'trial' ? 'Đấu trùm' : 'Vào đấu'; }
const levelOf = p => p.mode === 'stage' ? META.stageLevel(p.n) : p.mode === 'trial' ? META.trialLevel(p.r, p.t) : p.mode === 'duel' ? (p.i < 0 ? (p.even ? 0 : Math.max(...p.team.map(t => t[1]))) : META.LADDER[p.i].level) : META.endlessWave(p.from).level;
const titleOf = p => p.mode === 'stage' ? `Chọn đội cho màn ${stageName(p.n)}` : p.mode === 'endless' ? 'Chọn đội cho Vô tận' : `Chọn đội: ${runOf(p).name}`;
const adviceOf = p => { const l = levelOf(p), tip = p.mode === 'trial' ? META.TIERS[p.t].twist : p.mode === 'duel' && p.even ? `Cả hai đội đều cấp ${META.EVEN}` : p.mode === 'stage' && META.stage(p.n).hold ? `Trụ vững ${META.stage(p.n).hold} giây` : ''; return [l && `Cấp nên có: ${l}`, tip].filter(Boolean).join(' · '); };
function team() {
  open('#team'); picked = picked && HEROES[picked] ? picked : META.s.team[0];
  $('#teamTitle').textContent = pending ? titleOf(pending) : 'Đội hình'; $('#advice').textContent = pending ? adviceOf(pending) : '';
  $('#start').textContent = goText(); $('#from').hidden = pending?.mode !== 'endless' || META.checkpoint < 2; if (pending?.mode === 'endless') $('#from').textContent = pending.from > 1 ? 'Đổi sang đợt 1' : `Đổi sang đợt ${META.checkpoint}`;
  slots(); grid(); detail();
}
$('#from').onclick = () => { pending.from = pending.from > 1 ? 1 : META.checkpoint; team(); };
$('#start').onclick = () => { if (!pending) return map(); enterFight(pending, $('#start')); };
function slots() {
  $('#slots').innerHTML = [0, 1, 2, 3].map(i => { const id = META.s.team[i]; return id ? `<button type="button" data-id="${id}" aria-label="${HEROES[id].name}, cấp ${META.level(id)}">${faceTag(id)}<span><b>${HEROES[id].name}</b>Cấp ${META.level(id)}</span></button>` : '<div>Còn trống</div>'; }).join('');
  $('#slots').querySelectorAll('button').forEach(b => { b.onclick = () => choose(b.dataset.id); }); paintFaces($('#slots'));
}
function grid() {
  const list = IDS.filter(id => filter === 'all' || (filter === 'own' ? META.has(id) : filter === 'new' ? !META.has(id) : HEROES[id].el === filter)).map((id, i) => [id, i]).sort((a, b) => META.has(b[0]) - META.has(a[0]) || a[1] - b[1]);
  $('#grid').innerHTML = list.map(([id]) => { const h = HEROES[id], own = META.has(id), u = own ? null : META.unlock(id), t = META.s.team.indexOf(id); return `<button type="button" data-id="${id}" class="${own ? '' : 'off'}${t >= 0 ? ' in' : ''}" aria-pressed="${id === picked}">${faceTag(id)}<b>${h.name}</b><span>${own ? `Cấp ${META.level(id)}` : u.kind === 'recruit' ? 'Chiêu mộ' : 'Phần thưởng'}</span></button>`; }).join('');
  $('#grid').querySelectorAll('button').forEach(b => { b.onclick = () => choose(b.dataset.id); }); paintFaces($('#grid'));
}
function choose(id) { picked = id; $('#grid').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); detail(); if (innerWidth < 800) $('#team').scrollTo({ top: 0 }); }
function note(t) { $('#hint').textContent = t || ''; }
function refresh(t) { document.querySelectorAll('.gold').forEach(e => { e.textContent = `${num(META.s.gold)} vàng`; }); const y = $('#grid').scrollTop; slots(); grid(); $('#grid').scrollTop = y; detail(); note(t); }
function detail() {
  const id = picked, h = HEROES[id], own = META.has(id), l = META.level(id), inTeam = META.s.team.includes(id), pow = (h.pow || 1) * META.powerAt(l);
  show = Object.assign(G.rigged(h, h.k), { show: 1, id, hero: 1, yaw: 24 }); showT = 0; showN = 0; $('#card').style.setProperty('--c', h.hue);
  $('#who').textContent = h.name; $('#kin').textContent = h.kin.includes('sao') ? h.kin : `${STAR(h.rare)} · ${h.kin}`;
  $('#stats').innerHTML = [['Máu', Math.round(h.hp * META.healthAt(l)), h.hp / 480], ['Sức đánh', Math.round(pow * 100), (h.pow || 1) / 1.4], ['Tốc độ', h.speed, h.speed / 150]].map(([a, v, q]) => `<div><dt>${a}</dt><dd>${num(v)}</dd><i style="width:${Math.min(100, q * 100)}%"></i></div>`).join('');
  $('#arts').innerHTML = [['Q', h.s1], ['E', h.s2], ['R', h.ult]].map(([k, a]) => `<li><kbd>${k}</kbd>${a.name}</li>`).join('');
  const box = $('#acts'); note('');
  if (!own) { const u = META.unlock(id); box.innerHTML = u.kind === 'recruit' ? '<button type="button" class="big" id="toRecruit">Đến Chiêu mộ</button>' : ''; note(u.text); if ($('#toRecruit')) $('#toRecruit').onclick = () => recruit('team'); $('#lv').textContent = 'Chưa mở khoá'; return; }
  $('#lv').textContent = `Cấp ${l}/${META.MAX}`;
  const one = META.cost(l), ups = [['+1 cấp', 1], ['+10 cấp', 10], ['Nâng tối đa', 100]].map(([t, n]) => { const q = META.quote(id, n), ok = q.levels > 0; return `<button type="button" data-up="${n}" ${ok ? '' : 'disabled'}>${n > 1 && ok ? `+${q.levels} cấp` : t}<span>${num(ok ? q.gold : one)} vàng</span></button>`; });
  box.innerHTML = (l < META.MAX ? `<div class="ups">${ups.join('')}</div>` : '') + `<button type="button" class="${inTeam ? 'alt' : 'big'}" id="join">${inTeam ? 'Rời đội' : 'Vào đội'}</button>`;
  box.querySelectorAll('[data-up]').forEach(b => { b.onclick = () => { const n = META.upgrade(id, +b.dataset.up); if (n) refresh(`${h.name} lên cấp ${META.level(id)}`); }; });
  $('#join').onclick = () => refresh(META.toggle(id));
}
$('#filter').innerHTML = [['all', 'Tất cả'], ['own', 'Đang có'], ['new', 'Chưa có'], ...Object.entries(ELEMENTS).map(([k, v]) => [k, `Hệ ${v[0]}`])].map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
$('#filter').onchange = e => { filter = e.target.value; grid(); };

// ---------- save code ----------
$('#copy').onclick = async () => { const c = $('#code'); c.value = META.code(); c.select(); try { await navigator.clipboard.writeText(c.value); $('#codeNote').textContent = 'Đã chép mã. Dán vào máy khác rồi bấm Nạp mã.'; } catch { $('#codeNote').textContent = 'Hãy bấm Ctrl+C để chép mã đang được chọn.'; } };
$('#load').onclick = () => { if (META.load($('#code').value)) { picked = null; team(); $('#codeNote').textContent = 'Đã nạp tiến trình.'; } else $('#codeNote').textContent = 'Mã không đúng. Hãy chép lại toàn bộ mã.'; };

// ---------- result ----------
function versusResult(r) { // trials and duels
  $('#double').hidden = true; $('#doubleNote').textContent = '';
  open('#result'); const { run, win } = r, boss = run.mode === 'trial', next_ = win && (boss ? run.tier < 2 && { ...run.pend, t: run.tier + 1 } : run.rung >= 0 && run.rung + 1 < META.LADDER.length && { ...run.pend, i: run.rung + 1 });
  $('#resTitle').textContent = win ? (boss ? `Hạ ${run.name}` : `Thắng ${run.name}`) : 'Cả đội gục ngã'; $('#resGold').textContent = r.gold ? `+${num(r.gold)} vàng` : '';
  $('#resNote').textContent = win ? (boss ? `Thời gian ${META.clock(r.time)}${r.record ? ', kỷ lục mới' : ''}. ${r.first ? 'Thưởng hạ lần đầu.' : `Tốt nhất ${META.clock(META.best(run.region, run.tier))}.`}` : r.first ? 'Thưởng thắng lần đầu.' : 'Trận này không có vàng.') : 'Nâng cấp nhân vật hoặc đổi đội rồi thử lại.';
  $('#resNew').innerHTML = ''; $('#again').textContent = next_ ? (boss ? `Thử mức ${META.TIERS[next_.t].name}` : 'Đấu đội tiếp theo') : win ? (boss ? 'Danh sách trùm' : 'Danh sách đội') : 'Đánh lại';
  $('#again').onclick = () => next_ ? pick(next_) : win ? (boss ? trials() : duel()) : G.begin(runOf(run.pend)); $('#toTeam').onclick = () => pick(run.pend); $('#again').focus();
}
function result(r) {
  if (r.run.mode === 'trial' || r.run.mode === 'duel') return versusResult(r);
  open('#result'); const { run, win } = r, st = run.mode === 'stage', done = (run.wave || run.from) - (run.mode === 'endless' ? 1 : 0);
  $('#resTitle').textContent = win ? `Đã qua ${run.name.toLowerCase()}` : st ? 'Cả đội gục ngã' : `Dừng ở đợt ${run.wave || run.from}`;
  $('#resGold').textContent = r.gold ? `+${num(r.gold)} vàng` : 'Chưa có vàng';
  $('#resNote').textContent = win ? (r.first ? 'Vượt lần đầu được thưởng gấp đôi.' : 'Mỗi lần đánh lại vẫn nhận đủ vàng của màn.') : st ? 'Nâng cấp nhân vật hoặc đổi đội rồi thử lại.' : `Kỷ lục: đợt ${META.s.best}. Vàng đã vào kho sau mỗi đợt.`;
  $('#resNew').innerHTML = r.joined.map(id => `<div>${faceTag(id)}<span><b>${HEROES[id].name}</b>vừa gia nhập</span></div>`).join(''); paintFaces($('#resNew'));
  const more = win && run.n < META.STAGES; $('#again').textContent = more ? `Sang màn ${stageName(run.n + 1)}` : win ? 'Xem bản đồ' : 'Đánh lại';
  $('#again').onclick = () => { if (win && !more) return map(); G.begin(st ? META.stage(win ? run.n + 1 : run.n) : { mode: 'endless', from: run.from }); };
  $('#toTeam').onclick = () => pick(st ? { mode: 'stage', n: more ? run.n + 1 : run.n } : { mode: 'endless', from: run.from }); $('#again').focus();
  $('#double').hidden = true; $('#doubleNote').textContent = ''; if (win && st) offerOn('double_gold');
}
$('#toHome').onclick = () => home();

// ---------- per frame while no fight is on ----------
const stageCv = $('#show'), sg = stageCv.getContext('2d');
function frame() {
  for (let i = 0; i < 4 && queue.length; i++) drawFace(queue.shift());
  if ($('#team').hidden || !show) return;
  if (!show.anim && ++showT > 70) { showT = 0; const k = show.kit, l = [...k.combo, k.s1, k.s2]; G.play(show, l[showN++ % l.length], 'atk'); }
  G.tickRig(show); G.paint(show); sg.clearRect(0, 0, 120, 104); sg.fillStyle = '#1a153055'; for (let j = -5; j <= 5; j++) { const w = Math.round(13 * Math.sqrt(1 - (j / 5.5) ** 2)); sg.fillRect(60 - w, 86 + j, w * 2, 1); } sg.drawImage(R.end(), 60 - OX, 86 - OY);
}
window.UI = { home, map, trials, duel, team, result, frame, hide() { for (const s of SCREENS) $(s).hidden = true; document.body.classList.remove('sheet'); },
  key(e) { if (!$('#help').hidden) { if (e.code === 'Escape') closeHelp(); return; } if (e.code === 'Escape' && $('#home').hidden) return home(); if (e.code !== 'Enter' || e.repeat || /BUTTON|SELECT|TEXTAREA|SUMMARY/.test(document.activeElement?.tagName)) return; const s = SCREENS.find(q => !$(q).hidden); e.preventDefault(); $({ '#home': '#play', '#team': '#start', '#result': '#again' }[s] || '#none')?.click(); } };
home(); G.launch();
}
