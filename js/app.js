'use strict';
/* Oberfläche */

const KEY = 'ehm_save_v1';
let S = null;
const ui = { screen: 'home', sel: null, match: null, timer: null, speed: 3, paused: false, pauseMsg: null, statsTab: 'sk', newTeam: null, cycles: 4, tickerN: 0, coachKey: '', matchOver: false };

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const DATE = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const me = () => S.teams[S.userTeam];
const pname = p => p.first + ' ' + p.last;
const seasonLabel = () => `${S.season}/${String((S.season + 1) % 100).padStart(2, '0')}`;
const pmap = t => new Map(t.players.map(p => [p.id, p]));

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Speichern fehlgeschlagen'); } }
function load() { try { const t = localStorage.getItem(KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }

let toastT;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2200);
}

function logo(t, size = 40) {
  const [c1, c2] = t.colors;
  return `<svg class="logo" width="${size}" height="${Math.round(size * 1.1)}" viewBox="0 0 40 44" aria-hidden="true"><path d="M20 2 L37 8 V22 C37 32 29 39 20 42 C11 39 3 32 3 22 V8 Z" fill="${c1}" stroke="${c2}" stroke-width="2.5"/><path d="M8 12 H32" stroke="${c2}" stroke-width="1.5" opacity=".55"/><text x="20" y="28" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-weight="800" font-size="11.5" fill="${c2}">${t.short}</text></svg>`;
}

function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }
function teamColor(t) { const [a, b] = t.colors; const la = lum(a); return la < 0.12 || la > 0.8 ? b : a; }
function ovrClass(v) { return v >= 78 ? 'o-elite' : v >= 70 ? 'o-good' : v >= 62 ? 'o-mid' : 'o-low'; }
function ovrPill(v) { return `<span class="ovr ${ovrClass(v)}">${v}</span>`; }
function stars(r) {
  const n = U.clamp(Math.round((r - 63) / 2.2), 1, 5);
  return '<span class="stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i></span>';
}

/* ---------- Tabelle ---------- */
function computeTable() {
  const rows = S.teams.map(t => ({ t, gp: 0, w: 0, otw: 0, otl: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }));
  S.schedule.forEach(day => day.forEach(g => {
    if (!g.r) return;
    const h = rows[g.h], a = rows[g.a], r = g.r;
    h.gp++; a.gp++; h.gf += r.hg; h.ga += r.ag; a.gf += r.ag; a.ga += r.hg;
    const W = r.hg > r.ag ? h : a, L = r.hg > r.ag ? a : h;
    if (r.ot) { W.otw++; W.pts += 2; L.otl++; L.pts += 1; W.form.push('W'); L.form.push('O'); }
    else { W.w++; W.pts += 3; L.l++; W.form.push('W'); L.form.push('L'); }
  }));
  rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.t.name.localeCompare(y.t.name));
  rows.forEach((r, i) => r.pos = i + 1);
  return rows;
}
function formHTML(f) {
  return '<span class="form">' + f.slice(-5).map(x => `<i class="f-${x}">${x === 'W' ? 'S' : x === 'O' ? 'V' : 'N'}</i>`).join('') + '</span>';
}

const isPO = () => !!(S.po && !S.po.champ);
function currentGames() {
  if (S.po) return S.po.champ ? null : S.po.day;
  return S.schedule[S.day] || null;
}
function userGame() {
  const d = currentGames();
  return d && d.find(g => g.h === S.userTeam || g.a === S.userTeam);
}

/* ---------- Playoffs ---------- */
// Format wie DEL: Platz 7-10 Pre-Playoffs (Best of 3), danach Viertel-, Halbfinale und Finale (Best of 7).
// Nach jeder Runde wird neu gesetzt: der Bestplatzierte spielt gegen den Schlechtesten.
const seedOf = id => S.po.seeds.indexOf(id);
function poCreate() {
  const seeds = computeTable().map(r => r.t.id);
  S.po = { seeds, round: 0, rounds: [], day: null, n: 0, champ: null };
  poAddRound('Pre-Playoffs', 2, [[6, 9], [7, 8]].map(([x, y]) => ({ a: seeds[x], b: seeds[y] })));
  poNextDay();
}
function poAddRound(name, need, pairs) {
  S.po.rounds.push({ name, need, series: pairs.map(p => ({ a: p.a, b: p.b, wa: 0, wb: 0, games: [] })) });
  S.po.round = S.po.rounds.length - 1;
}
const seriesDone = (R, x) => x.wa >= R.need || x.wb >= R.need;
const seriesWinner = (R, x) => x.wa >= R.need ? x.a : x.wb >= R.need ? x.b : null;
function poNextDay() {
  const R = S.po.rounds[S.po.round];
  S.po.day = [];
  R.series.forEach((x, i) => {
    if (seriesDone(R, x)) return;
    const n = x.wa + x.wb + 1, top = n % 2 === 1; // Spiele 1, 3, 5, 7 beim Besserplatzierten
    S.po.day.push({ h: top ? x.a : x.b, a: top ? x.b : x.a, r: null, si: i, n });
  });
}
function poAfterDay() {
  const R = S.po.rounds[S.po.round];
  S.po.day.forEach(g => {
    const x = R.series[g.si], w = g.r.hg > g.r.ag ? g.h : g.a;
    if (w === x.a) x.wa++; else x.wb++;
    x.games.push({ h: g.h, a: g.a, r: g.r });
  });
  S.po.n++;
  if (R.series.every(x => seriesDone(R, x))) {
    const winners = R.series.map(x => seriesWinner(R, x));
    if (R.name === 'Finale') { S.po.champ = winners[0]; S.po.day = null; return; }
    const teams = (S.po.round === 0 ? [...S.po.seeds.slice(0, 6), ...winners] : winners).sort((x, y) => seedOf(x) - seedOf(y));
    const pairs = [];
    for (let i = 0; i < teams.length / 2; i++) pairs.push({ a: teams[i], b: teams[teams.length - 1 - i] });
    poAddRound(teams.length === 8 ? 'Viertelfinale' : teams.length === 4 ? 'Halbfinale' : 'Finale', 4, pairs);
  }
  poNextDay();
}
function userStatus() {
  if (!S.po) return '';
  const id = S.userTeam;
  if (seedOf(id) >= 10) return `${me().nick} hat die Playoffs verpasst (Platz ${seedOf(id) + 1}).`;
  for (const R of S.po.rounds) for (const x of R.series) {
    if (x.a !== id && x.b !== id) continue;
    const w = seriesWinner(R, x);
    if (w != null && w !== id) return `${me().nick} ist ${R.name === 'Pre-Playoffs' ? 'in den Pre-Playoffs' : 'im ' + R.name} ausgeschieden.`;
  }
  if (S.po.champ === id) return `${me().nick} ist Meister!`;
  return `${me().nick} ist noch im Rennen.`;
}
function seriesOf(id) {
  if (!S.po) return null;
  const R = S.po.rounds[S.po.round];
  const x = R.series.find(x => x.a === id || x.b === id);
  return x ? { R, x } : null;
}
function seriesText(R, x) {
  const A = S.teams[x.a], B = S.teams[x.b];
  return `${A.short} ${x.wa}:${x.wb} ${B.short}`;
}
function bracketHTML() {
  return S.po.rounds.map(R => `<div class="po-round"><h3>${R.name} <span class="muted small">· Best of ${R.need * 2 - 1}</span></h3>
    ${R.series.map(x => {
      const w = seriesWinner(R, x);
      const row = (id, wins) => `<div class="po-t ${w === id ? 'win' : w != null ? 'out' : ''} ${id === S.userTeam ? 'me' : ''}"><span class="seed">${seedOf(id) + 1}</span>${logo(S.teams[id], 22)}<span class="tn">${esc(S.teams[id].name)}</span><b>${wins}</b></div>`;
      const games = x.games.map(g => { const ga = g.h === x.a ? g.r.hg : g.r.ag, gb = g.h === x.a ? g.r.ag : g.r.hg; return `<span class="po-g ${ga > gb ? 'wa' : 'wb'}">${ga}:${gb}${g.r.ot ? '<small>n.V.</small>' : ''}</span>`; }).join('');
      return `<div class="po-series">${row(x.a, x.wa)}${row(x.b, x.wb)}${games ? `<div class="po-games">${games}</div>` : ''}</div>`;
    }).join('')}</div>`).join('');
}

/* ---------- Render ---------- */
const NAV = [
  ['home', 'Übersicht', '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ['squad', 'Kader', '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c3 .2 5.5 2.6 5.5 5.8"/>'],
  ['lineup', 'Aufstellung', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h18M12 4v16"/><circle cx="12" cy="12" r="2.5"/>'],
  ['table', 'Tabelle', '<path d="M4 6h16M4 12h16M4 18h16"/><path d="M8 4v16"/>'],
  ['schedule', 'Spielplan', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ['stats', 'Statistik', '<path d="M5 20V10M12 20V4M19 20v-7"/>'],
];
const icon = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

function render() {
  const app = $('#app');
  if (!S && ui.screen !== 'new') ui.screen = 'start';
  if (ui.screen === 'start') { app.innerHTML = startScreen(); return; }
  if (ui.screen === 'new') { app.innerHTML = newScreen(); return; }
  if (ui.screen === 'match') { app.innerHTML = matchScreen(); updateMatch(true); return; }
  if (ui.screen === 'result') { app.innerHTML = resultScreen(); return; }
  const t = me();
  const body = { home: homeScreen, squad: squadScreen, lineup: lineupScreen, table: tableScreen, schedule: scheduleScreen, stats: statsScreen }[ui.screen]();
  app.innerHTML = `
  <div class="shell">
    <aside class="side">
      <div class="brand">${logo(t, 36)}<div><b>${esc(t.name)}</b><small>Saison ${seasonLabel()}</small></div></div>
      <nav>${NAV.map(([k, l, d]) => `<button class="nav ${ui.screen === k ? 'on' : ''}" data-act="nav" data-k="${k}">${icon(d)}<span>${l}</span></button>`).join('')}</nav>
      <button class="nav menu" data-act="menu">${icon('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>')}<span>Menü</span></button>
    </aside>
    <main class="main">
      <header class="top">${logo(t, 30)}<div><b>${esc(t.name)}</b><small>Saison ${seasonLabel()} · Manager ${esc(S.manager)}</small></div><button class="icon-btn" data-act="menu" aria-label="Menü">⋯</button></header>
      <div class="content">${body}</div>
    </main>
  </div>`;
  if (ui.screen === 'schedule') { const el = document.querySelector('.md.cur'); if (el) el.scrollIntoView({ block: 'center' }); }
}

/* ---------- Start & neues Spiel ---------- */
function startScreen() {
  const saved = load();
  return `<div class="splash">
    <div class="splash-in">
      <img src="icons/icon-192.png" alt="" class="splash-logo">
      <h1>Eishockey Manager</h1>
      <p class="muted">Stelle dein Team auf, coache live von der Bank und führe deinen Verein an die Tabellenspitze.</p>
      ${saved ? `<button class="btn primary big" data-act="continue">Weiterspielen<small>${esc(saved.teams[saved.userTeam].name)} · Spieltag ${saved.day + 1}</small></button>` : ''}
      <button class="btn ${saved ? '' : 'primary'} big" data-act="newgame">Neue Karriere</button>
    </div></div>`;
}

let draftLeague = null;
function newScreen() {
  if (!draftLeague) draftLeague = genLeague();
  const teams = draftLeague.map(t => ({ t, r: teamRating(t) })).sort((a, b) => b.r - a.r);
  return `<div class="page narrow">
    <h1>Neue Karriere</h1>
    <label class="field"><span>Dein Name als Manager</span><input id="mgr" maxlength="30" placeholder="z. B. Alex Berger" value="${esc(ui.mgr || '')}"></label>
    <div class="field"><span>Saisonlänge (Hauptrunde)</span>
      <div class="seg">
        <button class="${ui.cycles === 2 ? 'on' : ''}" data-act="cycles" data-v="2">Kurz · 26 Spiele</button>
        <button class="${ui.cycles === 4 ? 'on' : ''}" data-act="cycles" data-v="4">Normal · 52 Spiele</button>
      </div></div>
    <div class="field"><span>Wähle deinen Verein</span></div>
    <div class="team-grid">
      ${teams.map(({ t, r }) => `<button class="team-card ${ui.newTeam === t.id ? 'on' : ''}" data-act="pickteam" data-id="${t.id}">
        ${logo(t, 44)}<div><b>${esc(t.name)}</b><small>${esc(t.arena)}</small><div>${stars(r)} <span class="muted small">Etat ${EUR.format(t.budget)}</span></div></div></button>`).join('')}
    </div>
    <div class="sticky-actions"><button class="btn" data-act="toStart">Zurück</button><button class="btn" data-act="reroll">Neue Liga würfeln</button><button class="btn primary" data-act="startgame" ${ui.newTeam == null ? 'disabled' : ''}>Saison starten</button></div>
  </div>`;
}

/* ---------- Übersicht ---------- */
function homeScreen() {
  const t = me(), tab = computeTable();
  const myRow = tab.find(r => r.t.id === t.id);
  const g = userGame();
  let next;
  if (S.po && S.po.champ != null) {
    const c = S.teams[S.po.champ], mine = S.po.champ === S.userTeam;
    next = `<div class="card hero champ ${mine ? 'mine' : ''}"><div class="trophy">🏆</div>
      <h2>${esc(c.name)} ${mine ? 'ist Meister – dein Team!' : 'ist Meister'} ${seasonLabel()}</h2>
      <p>${esc(userStatus())} In der Hauptrunde: Platz ${myRow.pos} mit ${myRow.pts} Punkten.</p>
      <p class="muted small">Transfers und Vertragsgespräche kommen in einer der nächsten Versionen.</p>
      <button class="btn primary big" data-act="newseason">Nächste Saison starten</button></div>`;
  } else if (!g) {
    const R = S.po.rounds[S.po.round];
    next = `<div class="card hero"><div class="hero-top"><span class="chip">Playoffs · ${R.name}</span></div>
      <h2>${esc(userStatus())}</h2>
      <p class="muted">${R.series.map(x => seriesText(R, x)).join(' · ')}</p>
      <div class="hero-actions">
        <button class="btn primary big" data-act="poday">Nächsten Playoff-Spieltag simulieren</button>
        <button class="btn big" data-act="poall">Playoffs bis zum Ende simulieren</button>
      </div></div>`;
  } else if (isPO()) {
    const h = S.teams[g.h], a = S.teams[g.a];
    const { R, x } = seriesOf(S.userTeam);
    next = `<div class="card hero po">
      <div class="hero-top"><span class="chip">Playoffs · ${R.name} · Spiel ${g.n}</span><span class="muted">${DATE.format(matchDate(S.season, S.schedule.length + 1 + S.po.n))} · ${esc(h.arena)}</span></div>
      <div class="vs">
        <div class="vs-team">${logo(h, 64)}<b>${esc(h.name)}</b><small>Platz ${seedOf(h.id) + 1} der Hauptrunde</small></div>
        <div class="vs-mid">VS<small>Serie ${seriesText(R, x)}</small></div>
        <div class="vs-team">${logo(a, 64)}<b>${esc(a.name)}</b><small>Platz ${seedOf(a.id) + 1} der Hauptrunde</small></div>
      </div>
      <p class="muted small center">Best of ${R.need * 2 - 1} – wer zuerst ${R.need} Siege hat, ist weiter. Verlängerung bis zum ersten Tor.</p>
      <div class="hero-actions">
        <button class="btn primary big" data-act="live">▶ Live coachen</button>
        <button class="btn big" data-act="quick">Schnell simulieren</button>
      </div></div>`;
  } else {
    const h = S.teams[g.h], a = S.teams[g.a];
    const rh = tab.find(r => r.t.id === h.id), ra = tab.find(r => r.t.id === a.id);
    next = `<div class="card hero">
      <div class="hero-top"><span class="chip">Spieltag ${S.day + 1} / ${S.schedule.length}</span><span class="muted">${DATE.format(matchDate(S.season, S.day))} · ${esc(h.arena)}</span></div>
      <div class="vs">
        <div class="vs-team">${logo(h, 64)}<b>${esc(h.name)}</b><small>Platz ${rh.pos} · ${rh.pts} Pkt.</small>${formHTML(rh.form)}</div>
        <div class="vs-mid">VS</div>
        <div class="vs-team">${logo(a, 64)}<b>${esc(a.name)}</b><small>Platz ${ra.pos} · ${ra.pts} Pkt.</small>${formHTML(ra.form)}</div>
      </div>
      <div class="hero-actions">
        <button class="btn primary big" data-act="live">▶ Live coachen</button>
        <button class="btn big" data-act="quick">Schnell simulieren</button>
      </div></div>`;
  }
  let last = '';
  if (S.last) {
    const L = S.last;
    last = `<div class="card"><h3>Letztes Spiel</h3>
      <button class="last-res" data-act="showlast"><span>${logo(S.teams[L.h], 26)} ${esc(S.teams[L.h].short)}</span><b>${L.hg}:${L.ag}${L.ot ? ' <small>' + (L.ot === 'OT' ? 'n.V.' : 'n.P.') + '</small>' : ''}</b><span>${esc(S.teams[L.a].short)} ${logo(S.teams[L.a], 26)}</span></button>
      <p class="muted small center">Tippen für den Spielbericht</p></div>`;
  }
  const scorers = t.players.filter(p => p.pos !== 'G').sort((a, b) => (b.st.g + b.st.a) - (a.st.g + a.st.a) || b.st.g - a.st.g).slice(0, 5);
  return `<div class="grid2">
    <div>${next}${last}
      <div class="card"><h3>Topscorer im Team</h3>
        <table class="tbl"><thead><tr><th class="l">Spieler</th><th>Sp</th><th>T</th><th>V</th><th>Pkt</th></tr></thead><tbody>
        ${scorers.map(p => `<tr data-act="player" data-id="${p.id}"><td class="l"><b>${esc(pname(p))}</b> <span class="muted small">${p.pos}</span></td><td>${p.st.gp}</td><td>${p.st.g}</td><td>${p.st.a}</td><td><b>${p.st.g + p.st.a}</b></td></tr>`).join('')}
        </tbody></table></div>
    </div>
    <div class="card">${S.po ? `<h3>Playoffs</h3>${bracketHTML()}<h3>Hauptrunde</h3>` : '<h3>Tabelle</h3>'}${tableHTML(tab, true)}</div>
  </div>`;
}

function tableHTML(tab, compact) {
  return `<table class="tbl table ${compact ? 'compact' : ''}"><thead><tr><th>#</th><th class="l">Team</th><th>Sp</th>${compact ? '' : '<th class="hm">S</th><th class="hm">SnV</th><th class="hm">NnV</th><th class="hm">N</th><th class="hm">Tore</th>'}<th>Diff</th><th>Pkt</th>${compact ? '' : '<th class="hm">Form</th>'}</tr></thead><tbody>
  ${tab.map(r => `<tr class="${r.t.id === S.userTeam ? 'me' : ''} ${r.pos === 10 ? 'cut' : ''} ${r.pos === 6 ? 'cut6' : ''}"><td>${r.pos}</td><td class="l"><span class="tteam">${logo(r.t, 22)}<span class="tn">${esc(compact ? r.t.nick : r.t.name)}</span></span></td><td>${r.gp}</td>${compact ? '' : `<td class="hm">${r.w}</td><td class="hm">${r.otw}</td><td class="hm">${r.otl}</td><td class="hm">${r.l}</td><td class="hm">${r.gf}:${r.ga}</td>`}<td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${r.pts}</b></td>${compact ? '' : `<td class="hm">${formHTML(r.form)}</td>`}</tr>`).join('')}
  </tbody></table>`;
}

function tableScreen() {
  return `${S.po ? `<div class="card"><h2>Playoffs ${seasonLabel()}</h2><div class="po-grid">${bracketHTML()}</div></div>` : ''}<div class="card"><h2>Tabelle · Hauptrunde ${seasonLabel()}</h2>${tableHTML(computeTable(), false)}
  <p class="muted small">Platz 1–6: direkt Playoffs · Platz 7–10: Pre-Playoffs · Sieg 3 Punkte, Sieg n.V./n.P. 2 Punkte, Niederlage n.V./n.P. 1 Punkt.</p></div>`;
}

/* ---------- Kader ---------- */
function squadScreen() {
  const t = me();
  const inLine = new Set(lineupIds(t));
  const groups = [['Sturm', ['C', 'LW', 'RW']], ['Verteidigung', ['D']], ['Tor', ['G']]];
  const payroll = t.players.reduce((s, p) => s + p.salary, 0);
  return `<div class="card"><div class="row-between"><h2>Kader</h2><div class="muted small">${t.players.length} Spieler · Gehälter ${EUR.format(payroll)} / Etat ${EUR.format(t.budget)}</div></div>
  ${groups.map(([title, pos]) => {
    const list = t.players.filter(p => pos.includes(p.pos)).sort((a, b) => b.ovr - a.ovr);
    return `<h3>${title}</h3><div class="plist">${list.map(p => playerRow(p, inLine.has(p.id))).join('')}</div>`;
  }).join('')}</div>`;
}
function playerRow(p, inLine) {
  const keys = p.pos === 'G' ? ['ref', 'stg'] : ['sch', 'pas', 'sko', 'def', 'phy'];
  const st = p.pos === 'G' ? (p.gst.sa ? ((p.gst.sa - p.gst.ga) / p.gst.sa * 100).toFixed(1) + ' %' : '–') : `${p.st.g}+${p.st.a}`;
  return `<button class="prow" data-act="player" data-id="${p.id}">
    <span class="num">${p.num}</span>
    <span class="pn"><b>${esc(pname(p))}</b><small>${p.pos} · ${p.age} J. · <span class="nat">${p.nat}</span> · ${esc(p.role)}${inLine ? '' : ' · <em>nicht aufgestellt</em>'}</small></span>
    <span class="attrs">${keys.map(k => `<span><small>${ATTR_LABEL[k].slice(0, 3)}</small>${p.a[k]}</span>`).join('')}</span>
    <span class="pst"><small>${p.pos === 'G' ? 'Fangq.' : 'T+V'}</small>${st}</span>
    <span class="sal"><small>${p.contract} J.</small>${EUR.format(p.salary)}</span>
    ${ovrPill(p.ovr)}
  </button>`;
}

function playerModal(id) {
  let p, team;
  for (const t of S.teams) { const x = t.players.find(q => q.id === id); if (x) { p = x; team = t; break; } }
  if (!p) return;
  const keys = p.pos === 'G' ? ['ref', 'stg'] : ['sch', 'pas', 'sko', 'def', 'phy'];
  const potTxt = p.pot - p.ovr >= 10 ? 'sehr hoch' : p.pot - p.ovr >= 5 ? 'hoch' : p.pot - p.ovr >= 2 ? 'etwas' : 'ausgeschöpft';
  const stats = p.pos === 'G'
    ? `<div class="kv"><span>Spiele</span><b>${p.gst.gp}</b></div><div class="kv"><span>Siege</span><b>${p.gst.w}</b></div><div class="kv"><span>Fangquote</span><b>${p.gst.sa ? ((p.gst.sa - p.gst.ga) / p.gst.sa * 100).toFixed(1) + ' %' : '–'}</b></div><div class="kv"><span>Gegentore/Spiel</span><b>${p.gst.gp ? (p.gst.ga / p.gst.gp).toFixed(2) : '–'}</b></div><div class="kv"><span>Shutouts</span><b>${p.gst.so}</b></div>`
    : `<div class="kv"><span>Spiele</span><b>${p.st.gp}</b></div><div class="kv"><span>Tore</span><b>${p.st.g}</b></div><div class="kv"><span>Vorlagen</span><b>${p.st.a}</b></div><div class="kv"><span>Punkte</span><b>${p.st.g + p.st.a}</b></div><div class="kv"><span>+/-</span><b>${p.st.pm > 0 ? '+' : ''}${p.st.pm}</b></div><div class="kv"><span>Schüsse</span><b>${p.st.sog}</b></div><div class="kv"><span>Strafminuten</span><b>${p.st.pim}</b></div>`;
  $('#modal').innerHTML = `<div class="overlay" data-act="closemodal"><div class="sheet" data-stop>
    <div class="sheet-head">${logo(team, 40)}<div><h2>#${p.num} ${esc(pname(p))}</h2><div class="muted">${POS_LABEL[p.pos]} · ${p.age} Jahre · ${p.nat} · schießt ${p.shoots === 'L' ? 'links' : 'rechts'}</div></div>${ovrPill(p.ovr)}</div>
    <div class="muted small">${esc(team.name)} · Spielertyp: ${esc(p.role)} · Potenzial: ${potTxt}</div>
    <h3>Fähigkeiten</h3>
    ${keys.map(k => `<div class="bar"><span>${ATTR_LABEL[k]}</span><div><i class="${ovrClass(p.a[k])}" style="width:${p.a[k]}%"></i></div><b>${p.a[k]}</b></div>`).join('')}
    <h3>Saison ${seasonLabel()}</h3><div class="kvs">${stats}</div>
    <h3>Vertrag</h3><div class="kvs"><div class="kv"><span>Gehalt / Saison</span><b>${EUR.format(p.salary)}</b></div><div class="kv"><span>Läuft bis</span><b>${S.season + p.contract}</b></div></div>
    <button class="btn big" data-act="closemodal">Schließen</button>
  </div></div>`;
}

/* ---------- Aufstellung ---------- */
function slotAt(t, path) {
  const [k, i, j] = path.split('-');
  return k === 'G' ? t.lineup.G[+i] : t.lineup[k][+i][+j];
}
function setSlot(t, path, id) {
  const [k, i, j] = path.split('-');
  if (k === 'G') t.lineup.G[+i] = id; else t.lineup[k][+i][+j] = id;
}
function slotKind(path) { const [k, , j] = path.split('-'); return k === 'G' ? 'G' : k === 'D' ? 'D' : F_SLOTS[+j]; }

function slotHTML(t, map, path) {
  const p = map.get(slotAt(t, path));
  const kind = slotKind(path);
  const f = slotFactor(p, kind);
  const sel = ui.sel && ui.sel.path === path;
  return `<button class="slot ${sel ? 'sel' : ''} ${f < 1 ? 'warn' : ''}" data-act="slot" data-path="${path}">
    <small>${kind}</small><b>${esc(p.first[0] + '. ' + p.last)}</b>
    <span class="slot-meta">${p.pos}${f < 1 ? ' ⚠' : ''} ${ovrPill(p.ovr)}</span></button>`;
}

function lineStrength(t, map, ids, kinds) {
  return Math.round(ids.reduce((s, id, j) => { const p = map.get(id); return s + p.ovr * slotFactor(p, kinds[j]); }, 0) / ids.length);
}

function lineupScreen() {
  const t = me(), map = pmap(t), L = t.lineup;
  const inLine = new Set(lineupIds(t));
  const bench = t.players.filter(p => !inLine.has(p.id)).sort((a, b) => (a.pos === 'G') - (b.pos === 'G') || b.ovr - a.ovr);
  return `<div class="card">
    <div class="row-between"><h2>Aufstellung</h2><button class="btn" data-act="autolineup">Automatisch aufstellen</button></div>
    <p class="muted small">Tippe einen Spieler an und dann einen zweiten, um beide zu tauschen. ⚠ = Spieler auf ungewohnter Position (schwächer).</p>
    <div class="two-sel">
      <div class="field"><span>Grundtaktik</span><div class="seg">${[['def', 'Defensiv'], ['bal', 'Ausgewogen'], ['off', 'Offensiv']].map(([v, l]) => `<button class="${t.tactic === v ? 'on' : ''}" data-act="tactic" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field"><span>Eiszeit-Verteilung</span><div class="seg">${[['top', 'Top-Reihen'], ['normal', 'Normal'], ['roll', 'Rollieren']].map(([v, l]) => `<button class="${t.usage === v ? 'on' : ''}" data-act="usage" data-v="${v}">${l}</button>`).join('')}</div></div>
    </div>
    <div class="team-rating">Teamstärke ${ovrPill(teamRating(t))}</div>
    <h3>Sturmreihen</h3>
    <div class="lines">${L.F.map((l, i) => `<div class="line"><div class="line-h">${i + 1}. Reihe <span>${lineStrength(t, map, l, F_SLOTS)}</span></div><div class="slots">${l.map((_, j) => slotHTML(t, map, `F-${i}-${j}`)).join('')}</div></div>`).join('')}</div>
    <h3>Verteidigerpaare</h3>
    <div class="lines">${L.D.map((l, i) => `<div class="line"><div class="line-h">${i + 1}. Paar <span>${lineStrength(t, map, l, ['D', 'D'])}</span></div><div class="slots s2">${l.map((_, j) => slotHTML(t, map, `D-${i}-${j}`)).join('')}</div></div>`).join('')}</div>
    <h3>Torhüter</h3>
    <div class="lines"><div class="line"><div class="line-h">Starter &amp; Backup</div><div class="slots s2">${slotHTML(t, map, 'G-0')}${slotHTML(t, map, 'G-1')}</div></div></div>
    <h3>Überzählig / Tribüne</h3>
    <div class="bench">${bench.map(p => `<button class="chip-p ${ui.sel && ui.sel.pid === p.id ? 'sel' : ''}" data-act="benchp" data-id="${p.id}"><b>${esc(p.first[0] + '. ' + p.last)}</b> <small>${p.pos}</small> ${ovrPill(p.ovr)}</button>`).join('') || '<span class="muted">–</span>'}</div>
  </div>`;
}

function lineupTap(path, pid) {
  const t = me(), map = pmap(t);
  if (!ui.sel) { ui.sel = path ? { path } : { pid }; render(); return; }
  const a = ui.sel; ui.sel = null;
  if (a.pid && pid) { ui.sel = { pid }; render(); return; }
  if (a.path && path && a.path === path) { render(); return; }
  const idA = a.path ? slotAt(t, a.path) : a.pid;
  const idB = path ? slotAt(t, path) : pid;
  const pA = map.get(idA), pB = map.get(idB);
  const okFor = (p, slotPath) => { const k = slotKind(slotPath); return (k === 'G') === (p.pos === 'G'); };
  if ((path && !okFor(pA, path)) || (a.path && !okFor(pB, a.path))) { toast('Torhüter nur auf Torhüter-Positionen'); render(); return; }
  if (a.path) setSlot(t, a.path, idB);
  if (path) setSlot(t, path, idA);
  save(); render();
}

/* ---------- Spielplan ---------- */
function scheduleScreen() {
  return `<div class="card"><h2>Spielplan ${seasonLabel()}</h2><div class="sched">
  ${S.schedule.map((day, i) => `<div class="md ${i === S.day ? 'cur' : ''}"><div class="md-h">Spieltag ${i + 1} <span class="muted">${DATE.format(matchDate(S.season, i))}</span></div>
    ${day.map(g => {
      const mine = g.h === S.userTeam || g.a === S.userTeam;
      const h = S.teams[g.h], a = S.teams[g.a];
      return `<div class="gm ${mine ? 'mine' : ''}"><span class="gh">${esc(h.nick)} ${logo(h, 18)}</span><b>${g.r ? `${g.r.hg}:${g.r.ag}${g.r.ot ? '<small> ' + (g.r.ot === 'OT' ? 'n.V.' : 'n.P.') + '</small>' : ''}` : '–:–'}</b><span class="ga">${logo(a, 18)} ${esc(a.nick)}</span></div>`;
    }).join('')}</div>`).join('')}
  </div></div>`;
}

/* ---------- Statistik ---------- */
function statsScreen() {
  const all = [];
  S.teams.forEach(t => t.players.forEach(p => all.push({ p, t })));
  let body;
  const SK = ui.statsPO && S.po ? 'pst' : 'st', GK = ui.statsPO && S.po ? 'pgst' : 'gst';
  const E = { gp: 0, g: 0, a: 0, pim: 0, pm: 0, sog: 0, sa: 0, ga: 0, w: 0, so: 0 };
  all.forEach(x => { x.st = x.p[SK] || E; x.gs = x.p[GK] || E; });
  if (ui.statsTab === 'sk') {
    const list = all.filter(x => x.p.pos !== 'G' && x.st.gp > 0).sort((a, b) => (b.p.st.g + b.p.st.a) - (a.p.st.g + a.p.st.a) || b.p.st.g - a.p.st.g).slice(0, 30);
    body = `<table class="tbl"><thead><tr><th>#</th><th class="l">Spieler</th><th class="hm">Team</th><th>Sp</th><th>T</th><th>V</th><th>Pkt</th><th class="hm">+/-</th><th class="hm">SM</th></tr></thead><tbody>
    ${list.map((x, i) => `<tr class="${x.t.id === S.userTeam ? 'me' : ''}" data-act="player" data-id="${x.p.id}"><td>${i + 1}</td><td class="l"><b>${esc(pname(x.p))}</b> <span class="muted small">${x.p.pos}</span></td><td class="hm">${x.t.short}</td><td>${x.st.gp}</td><td>${x.st.g}</td><td>${x.st.a}</td><td><b>${x.st.g + x.st.a}</b></td><td class="hm">${x.st.pm > 0 ? '+' : ''}${x.st.pm}</td><td class="hm">${x.st.pim}</td></tr>`).join('')}</tbody></table>`;
  } else {
    const list = all.filter(x => x.p.pos === 'G' && x.gs.gp > 0).sort((a, b) => {
      const sv = g => g.sa ? (g.sa - g.ga) / g.sa : 0;
      return (b.gs.gp >= 3) - (a.gs.gp >= 3) || sv(b.gs) - sv(a.gs);
    }).slice(0, 20);
    body = `<table class="tbl"><thead><tr><th>#</th><th class="l">Torhüter</th><th class="hm">Team</th><th>Sp</th><th>S</th><th>Fangq.</th><th>GAA</th><th class="hm">SO</th></tr></thead><tbody>
    ${list.map((x, i) => { const g = x.gs; return `<tr class="${x.t.id === S.userTeam ? 'me' : ''}" data-act="player" data-id="${x.p.id}"><td>${i + 1}</td><td class="l"><b>${esc(pname(x.p))}</b></td><td class="hm">${x.t.short}</td><td>${g.gp}</td><td>${g.w}</td><td>${g.sa ? ((g.sa - g.ga) / g.sa * 100).toFixed(1) : '–'}</td><td>${(g.ga / g.gp).toFixed(2)}</td><td class="hm">${g.so}</td></tr>`; }).join('')}</tbody></table>`;
  }
  return `<div class="card"><h2>Statistik</h2>
    ${S.po ? `<div class="seg tabs"><button class="${!ui.statsPO ? 'on' : ''}" data-act="sphase" data-v="0">Hauptrunde</button><button class="${ui.statsPO ? 'on' : ''}" data-act="sphase" data-v="1">Playoffs</button></div>` : ''}
    <div class="seg tabs"><button class="${ui.statsTab === 'sk' ? 'on' : ''}" data-act="stab" data-v="sk">Scorer</button><button class="${ui.statsTab === 'g' ? 'on' : ''}" data-act="stab" data-v="g">Torhüter</button></div>
    ${body || ''}${S.day === 0 ? '<p class="muted">Noch keine Spiele gespielt.</p>' : ''}</div>`;
}

/* ---------- Spieltag ---------- */
function prepareTeams() { S.teams.forEach(t => { if (!validLineup(t)) autoLineup(t); }); }

function finishMatchday(m) {
  const day = currentGames(), po = isPO(), g = m ? userGame() : null;
  if (g) { g.r = matchResult(m); applyMatchStats(m, po); }
  day.forEach(x => {
    if (x.r) return;
    const mm = new Match(S.teams[x.h], S.teams[x.a], { playoff: po });
    mm.runToEnd();
    x.r = matchResult(mm); applyMatchStats(mm, po);
  });
  const ser = po && g ? seriesOf(S.userTeam) : null;
  if (po) poAfterDay(); else { S.day++; if (S.day >= S.schedule.length) poCreate(); }
  if (!g) { save(); return; }
  const label = ser ? `${ser.R.name} · Spiel ${g.n} · Serie ${seriesText(ser.R, ser.x)}` : `Spieltag ${S.day}`;
  S.last = {
    label, h: g.h, a: g.a, hg: m.s[0].goals, ag: m.s[1].goals, ot: m.ot, so: m.so || null, day: S.day - 1,
    shotsP: m.s.map(s => s.shotsP), shots: m.s.map(s => s.shots), pp: m.s.map(s => `${s.ppG}/${s.ppO}`), pim: m.s.map(s => s.pim),
    events: m.events.filter(e => ['goal', 'pen', 'info', 'so'].includes(e.type)).map(e => ({ type: e.type, side: e.side, text: e.text, t: e.t, tag: e.tag })),
    stars: threeStars(m),
  };
  save();
}

function newMatch() {
  prepareTeams();
  const g = userGame();
  const m = new Match(S.teams[g.h], S.teams[g.a], { playoff: isPO() });
  m.user = g.h === S.userTeam ? 0 : 1;
  return m;
}

function quickSim() {
  const m = newMatch();
  m.runToEnd();
  finishMatchday(m);
  ui.screen = 'result'; render(); window.scrollTo(0, 0);
}

function startLive() {
  const m = newMatch();
  m.s[m.user].ai = false;
  ui.match = m; ui.paused = false; ui.pauseMsg = null; ui.tickerN = 0; ui.coachKey = ''; ui.matchOver = false;
  ui.screen = 'match'; render(); window.scrollTo(0, 0);
  runTimer();
}

function runTimer() {
  clearInterval(ui.timer);
  const m = ui.match;
  if (!m || ui.paused || m.done) return;
  ui.timer = setInterval(liveTick, { 1: 500, 3: 160, 10: 45 }[ui.speed]);
}
function liveTick() {
  const m = ui.match;
  if (!m) return clearInterval(ui.timer);
  m.step();
  afterStep();
}
function afterStep() {
  const m = ui.match;
  if (m.breakFlag) { ui.paused = true; ui.pauseMsg = m.breakFlag; m.breakFlag = null; clearInterval(ui.timer); }
  if (m.done && !ui.matchOver) { ui.matchOver = true; clearInterval(ui.timer); finishMatchday(m); }
  updateMatch();
}

/* ---------- Live-Spiel ---------- */
function matchScreen() {
  return `<div class="match">
    <div class="sb" id="sb"></div>
    <div class="mstats" id="mstats"></div>
    <div class="controls" id="controls"></div>
    <div id="pausebar"></div>
    <div class="mgrid">
      <div class="card coach"><div id="coach"></div><div id="energy"></div></div>
      <div class="card ticker-card"><h3>Live-Ticker</h3><div class="ticker" id="ticker"></div></div>
    </div></div>`;
}

function situation(m) {
  if (m.done || m.phase === 'so') return '';
  const [u0, u1] = m.cur;
  const sk0 = u0.all.length, sk1 = u1.all.length;
  let txt = `${sk0} gegen ${sk1}`, cls = '';
  const p0 = m.s[0].pens.length, p1 = m.s[1].pens.length;
  if (p0 !== p1) {
    const pp = p1 > p0 ? 0 : 1;
    const left = Math.max(...m.s[1 - pp].pens.map(p => p.left)) * TICK;
    txt += ` · Überzahl ${m.s[pp].team.short} ${fmtT(left)}`; cls = 'pp';
  }
  if (m.s[0].pulled || m.s[1].pulled) { txt += ' · leeres Tor'; cls = 'en'; }
  return `<span class="sit ${cls}">${txt}</span>`;
}

function updateMatch(full) {
  const m = ui.match;
  if (!m || ui.screen !== 'match') return;
  const [A, B] = m.s;
  $('#sb').innerHTML = `
    <div class="sb-team">${logo(A.team, 52)}<div class="sb-name"><small>${esc(A.team.city)}</small><b>${esc(A.team.nick)}</b></div></div>
    <div class="sb-mid"><div class="sb-score"><span>${A.goals}</span><i>:</i><span>${B.goals}</span></div><div class="sb-clock">${m.clockText()}</div>${situation(m)}</div>
    <div class="sb-team r"><div class="sb-name"><small>${esc(B.team.city)}</small><b>${esc(B.team.nick)}</b></div>${logo(B.team, 52)}</div>`;
  $('#mstats').innerHTML = [['Schüsse', A.shots, B.shots], ['Überzahl', `${A.ppG}/${A.ppO}`, `${B.ppG}/${B.ppO}`], ['Strafmin.', A.pim, B.pim]]
    .map(([l, a, b]) => `<div><b>${a}</b><span>${l}</span><b>${b}</b></div>`).join('');
  const ctrlKey = `${ui.paused}|${ui.speed}|${m.done}|${ui.matchOver}`;
  if (full || $('#controls').dataset.k !== ctrlKey) {
    $('#controls').dataset.k = ctrlKey;
    $('#controls').innerHTML = m.done
      ? `<button class="btn primary big" data-act="toresult">Zum Spielbericht</button>`
      : `<button class="btn ctl" data-act="pause">${ui.paused ? '▶ Weiter' : '⏸ Pause'}</button>
         <div class="seg speed">${[1, 3, 10].map(v => `<button class="${ui.speed === v ? 'on' : ''}" data-act="speed" data-v="${v}">${v}×</button>`).join('')}</div>
         <button class="btn ctl" data-act="skipper">⏭ Drittel</button>
         <button class="btn ctl" data-act="skipend">⏭⏭ Ergebnis</button>`;
  }
  $('#pausebar').innerHTML = ui.paused && ui.pauseMsg && !m.done ? `<div class="pausebar"><span>${esc(ui.pauseMsg)} – jetzt ist Zeit zum Coachen.</span><button class="btn primary" data-act="pause">Weiter</button></div>` : '';
  const s = m.s[m.user];
  const ck = `${s.tactic}|${s.usage}|${s.pulled}|${s.toUsed}|${s.gi}|${s.ai}|${m.phase}|${m.done}`;
  if (full || ck !== ui.coachKey) { ui.coachKey = ck; $('#coach').innerHTML = coachHTML(m); }
  $('#energy').innerHTML = energyHTML(m);
  const tk = $('#ticker');
  if (full) { tk.innerHTML = ''; ui.tickerN = 0; }
  if (m.events.length > ui.tickerN) {
    const html = m.events.slice(ui.tickerN).map(e => tickerItem(e, m)).reverse().join('');
    tk.insertAdjacentHTML('afterbegin', html);
    ui.tickerN = m.events.length;
  }
}

function tickerItem(e, m) {
  const team = e.side != null ? m.s[e.side].team : null;
  const col = team ? teamColor(team) : 'transparent';
  const time = e.t == null ? 'SO' : fmtT(e.t);
  const ic = { goal: '🚨', pen: '⛔', save: '🧤', shot: '🏒', info: '📋', period: '⏱', minor: '✔', so: '🎯' }[e.type] || '•';
  return `<div class="tk tk-${e.type}" style="--tc:${col}"><span class="tk-t">${time}</span><span class="tk-i">${ic}</span><span class="tk-x">${esc(e.text)}${e.tag && e.tag !== 'SO' ? ` <em class="tag">${e.tag}</em>` : ''}</span></div>`;
}

function coachHTML(m) {
  const s = m.s[m.user];
  const dis = m.done ? 'disabled' : '';
  const reg = m.phase === 'reg';
  return `<h3>Coaching · ${esc(s.team.nick)}</h3>
    <div class="field"><span>Taktik</span><div class="seg">${[['def', 'Defensiv'], ['bal', 'Ausgewogen'], ['off', 'Offensiv']].map(([v, l]) => `<button class="${s.tactic === v ? 'on' : ''}" data-act="mtactic" data-v="${v}" ${dis}>${l}</button>`).join('')}</div></div>
    <div class="field"><span>Eiszeit</span><div class="seg">${[['top', 'Top-Reihen'], ['normal', 'Normal'], ['roll', 'Rollieren']].map(([v, l]) => `<button class="${s.usage === v ? 'on' : ''}" data-act="musage" data-v="${v}" ${dis}>${l}</button>`).join('')}</div></div>
    <div class="coach-btns">
      <button class="btn" data-act="mtimeout" ${s.toUsed || m.done ? 'disabled' : ''}>⏱ Auszeit${s.toUsed ? ' (genommen)' : ''}</button>
      <button class="btn ${s.pulled ? 'danger' : ''}" data-act="mpull" ${!reg || m.done ? 'disabled' : ''}>${s.pulled ? '🥅 Torhüter zurück' : '🥅 Torhüter raus'}</button>
      <button class="btn" data-act="mgoalie" ${m.done ? 'disabled' : ''}>🔄 Torhüterwechsel</button>
      <label class="toggle"><input type="checkbox" data-act="mai" ${s.ai ? 'checked' : ''} ${dis}><span>Auto-Coach (Assistent entscheidet)</span></label>
    </div>
    <p class="muted small">Im Tor: ${esc(pname(s.goalies[s.gi]))}</p>`;
}

function energyHTML(m) {
  const s = m.s[m.user], u = m.cur[m.user];
  const on = new Set(u.all.map(p => p.id));
  const bar = (label, players, active) => {
    const e = Math.round(avg(players.map(p => s.energy[p.id])));
    const c = e > 75 ? 'e-hi' : e > 55 ? 'e-mid' : 'e-lo';
    return `<div class="en ${active ? 'on' : ''}"><span>${label}</span><div><i class="${c}" style="width:${e}%"></i></div><b>${e}</b></div>`;
  };
  return `<h3>Kraft der Reihen</h3>
    ${s.F.map((l, i) => bar(`Sturm ${i + 1}`, l, l.some(p => on.has(p.id)))).join('')}
    ${s.D.map((l, i) => bar(`Vert. ${i + 1}`, l, l.some(p => on.has(p.id)))).join('')}
    <p class="muted small">Auf dem Eis: ${u.all.map(p => esc(p.last)).join(', ')}</p>`;
}

/* ---------- Spielbericht ---------- */
function resultScreen() {
  const L = S.last;
  const h = S.teams[L.h], a = S.teams[L.a];
  const mine = L.h === S.userTeam ? 0 : 1;
  const won = (mine === 0 ? L.hg > L.ag : L.ag > L.hg);
  const per = L.shotsP.map(x => x.slice(0, L.ot ? 4 : 3).join(' / '));
  return `<div class="page narrow">
    <div class="card hero result ${won ? 'win' : 'loss'}">
      <div class="hero-top"><span class="chip">${won ? 'Sieg' : 'Niederlage'}</span><span class="muted">${esc(L.label || 'Spieltag ' + (L.day + 1))}</span></div>
      <div class="vs">
        <div class="vs-team">${logo(h, 64)}<b>${esc(h.name)}</b></div>
        <div class="vs-mid big">${L.hg}:${L.ag}${L.ot ? `<small>${L.ot === 'OT' ? 'n.V.' : 'n.P.'}</small>` : ''}</div>
        <div class="vs-team">${logo(a, 64)}<b>${esc(a.name)}</b></div>
      </div>
      <div class="mstats static">
        <div><b>${L.shots[0]}</b><span>Schüsse</span><b>${L.shots[1]}</b></div>
        <div><b>${per[0]}</b><span>pro Drittel</span><b>${per[1]}</b></div>
        <div><b>${L.pp[0]}</b><span>Überzahl</span><b>${L.pp[1]}</b></div>
        <div><b>${L.pim[0]}</b><span>Strafmin.</span><b>${L.pim[1]}</b></div>
      </div>
    </div>
    <div class="card"><h3>Die drei Stars</h3><div class="stars3">${L.stars.map((s, i) => `<div><span class="st-n">${'★'.repeat(3 - i)}</span><b>${esc(s.name)}</b><small>${s.team} · ${esc(s.line)}</small></div>`).join('')}</div></div>
    <div class="card"><h3>Spielverlauf</h3><div class="ticker static">${L.events.map(e => tickerItem(e, { s: [{ team: h }, { team: a }] })).join('')}</div></div>
    <div class="sticky-actions"><button class="btn primary big" data-act="tohome">Weiter</button></div>
  </div>`;
}

/* ---------- Menü ---------- */
function menuModal() {
  $('#modal').innerHTML = `<div class="overlay" data-act="closemodal"><div class="sheet" data-stop>
    <h2>Menü</h2>
    <p class="muted small">Dein Spielstand wird nach jedem Spieltag automatisch auf diesem Gerät gespeichert.</p>
    <button class="btn big" data-act="export">Spielstand als Datei sichern</button>
    <label class="btn big file">Spielstand aus Datei laden<input type="file" accept=".json,application/json" data-act="import" hidden></label>
    <button class="btn big danger" data-act="reset">Neue Karriere beginnen</button>
    <button class="btn big" data-act="closemodal">Schließen</button>
  </div></div>`;
}

/* ---------- Ereignisse ---------- */
document.addEventListener('click', e => {
  const stop = e.target.closest('[data-stop]');
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (stop && el.classList.contains('overlay')) return;
  const act = el.dataset.act, m = ui.match;
  switch (act) {
    case 'nav': ui.screen = el.dataset.k; ui.sel = null; render(); window.scrollTo(0, 0); break;
    case 'continue': S = load(); ui.screen = 'home'; render(); break;
    case 'newgame': ui.screen = 'new'; ui.newTeam = null; draftLeague = null; render(); break;
    case 'toStart': ui.screen = S ? 'home' : 'start'; render(); break;
    case 'cycles': ui.mgr = $('#mgr').value; ui.cycles = +el.dataset.v; render(); break;
    case 'pickteam': ui.mgr = $('#mgr').value; ui.newTeam = +el.dataset.id; render(); break;
    case 'reroll': ui.mgr = $('#mgr').value; draftLeague = null; ui.newTeam = null; render(); break;
    case 'startgame': {
      const name = ($('#mgr').value || '').trim() || 'Trainer';
      S = newGameState(name, ui.newTeam, ui.cycles, draftLeague);
      draftLeague = null; save(); ui.screen = 'home'; render();
      toast(`Willkommen bei den ${S.teams[S.userTeam].nick}!`);
      break;
    }
    case 'live': startLive(); break;
    case 'quick': quickSim(); break;
    case 'showlast': ui.screen = 'result'; render(); break;
    case 'tohome': ui.screen = 'home'; ui.match = null; render(); window.scrollTo(0, 0); break;
    case 'poday': finishMatchday(null); render(); break;
    case 'poall': { let n = 0; while (S.po && S.po.champ == null && n++ < 200) finishMatchday(null); render(); window.scrollTo(0, 0); break; }
    case 'sphase': ui.statsPO = el.dataset.v === '1'; render(); break;
    case 'newseason': startNewSeason(S); save(); render(); toast(`Saison ${seasonLabel()} beginnt!`); break;
    case 'player': playerModal(el.dataset.id); break;
    case 'closemodal': $('#modal').innerHTML = ''; break;
    case 'menu': menuModal(); break;
    case 'reset':
      if (confirm('Wirklich eine neue Karriere beginnen? Der aktuelle Spielstand wird gelöscht.')) {
        localStorage.removeItem(KEY); S = null; $('#modal').innerHTML = ''; ui.screen = 'new'; ui.newTeam = null; draftLeague = null; render();
      }
      break;
    case 'export': {
      const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `eishockey-manager-${S.season}-spieltag${S.day}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      break;
    }
    case 'autolineup': autoLineup(me()); ui.sel = null; save(); render(); toast('Aufstellung nach Stärke sortiert'); break;
    case 'tactic': me().tactic = el.dataset.v; save(); render(); break;
    case 'usage': me().usage = el.dataset.v; save(); render(); break;
    case 'slot': lineupTap(el.dataset.path, null); break;
    case 'benchp': lineupTap(null, el.dataset.id); break;
    case 'stab': ui.statsTab = el.dataset.v; render(); break;
    // Live-Spiel
    case 'pause': ui.paused = !ui.paused; ui.pauseMsg = null; runTimer(); updateMatch(); break;
    case 'speed': ui.speed = +el.dataset.v; runTimer(); updateMatch(); break;
    case 'skipper':
      if (m.period() >= 3) m.s[m.user].ai = true;
      ui.pauseMsg = null; m.runToBreak(); afterStep();
      break;
    case 'skipend': m.s[m.user].ai = true; m.runToEnd(); ui.paused = true; afterStep(); break;
    case 'toresult': ui.screen = 'result'; render(); window.scrollTo(0, 0); break;
    case 'mtactic': m.setTactic(m.user, el.dataset.v); updateMatch(); break;
    case 'musage': m.setUsage(m.user, el.dataset.v); updateMatch(); break;
    case 'mtimeout': if (m.timeout(m.user)) toast('Auszeit! Die Spieler erholen sich.'); updateMatch(); break;
    case 'mpull': m.pullGoalie(m.user, !m.s[m.user].pulled); updateMatch(); break;
    case 'mgoalie': m.switchGoalie(m.user); updateMatch(); break;
  }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.act === 'mai' && ui.match) { ui.match.s[ui.match.user].ai = el.checked; updateMatch(); }
  if (el.dataset.act === 'import' && el.files[0]) {
    el.files[0].text().then(txt => {
      try {
        const d = JSON.parse(txt);
        if (!d.teams || !d.schedule) throw new Error();
        S = d; save(); $('#modal').innerHTML = ''; ui.screen = 'home'; render(); toast('Spielstand geladen');
      } catch (err) { toast('Datei ist kein gültiger Spielstand'); }
    });
  }
});

document.addEventListener('keydown', e => {
  if (ui.screen === 'match' && e.code === 'Space' && ui.match && !ui.match.done) {
    e.preventDefault(); ui.paused = !ui.paused; ui.pauseMsg = null; runTimer(); updateMatch();
  }
});

/* ---------- Start ---------- */
S = load();
ui.screen = 'start';
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
