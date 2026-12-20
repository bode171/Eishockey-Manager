'use strict';
/* Oberfläche */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.app = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

const KEY = 'ehm_save_v1';
const APP_BUILD = 10;
const APP_FILES = ['data', 'sim', 'finance', 'transfer', 'training', 'club', 'app'];

/* ---------- Fehler sichtbar machen statt still zu scheitern ---------- */
async function clearCachesAndReload() {
  try {
    if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
  } catch (e) { /* egal, trotzdem neu laden */ }
  location.replace(location.pathname + '?r=' + Date.now());
}
function showError(title, err) {
  const msg = err ? String(err && err.message || err) : '';
  const box = document.getElementById('modal') || document.body;
  box.innerHTML = `<div class="overlay"><div class="sheet errbox"><h2>⚠ ${title}</h2>
    <p>Keine Sorge, dein Spielstand ist noch gespeichert. Tippe auf <b>Neu laden</b> – das lädt die neueste Version des Spiels.</p>
    ${msg ? `<pre class="errmsg">${String(msg).replace(/[<>&]/g, '')}</pre>` : ''}
    <p class="muted small">Version ${APP_BUILD}. Falls es wieder passiert, schick diesen Text an Claude.</p>
    <button class="btn primary big" onclick="clearCachesAndReload()">Neu laden</button>
    <button class="btn big" onclick="exportSave()">Spielstand als Datei sichern</button>
    <button class="btn big" onclick="document.getElementById('modal').innerHTML=''">Schließen</button></div></div>`;
}
function exportSave() {
  const data = S ? JSON.stringify(S) : localStorage.getItem(KEY);
  if (!data) return toast('Kein Spielstand vorhanden');
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `eishockey-manager-${S ? S.season + '-spieltag' + S.day : 'sicherung'}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
window.addEventListener('error', e => showError('Da ist etwas schiefgelaufen', e.error || e.message));
window.addEventListener('unhandledrejection', e => showError('Da ist etwas schiefgelaufen', e.reason));
/* Passen alle Programmdateien zusammen? Sonst hat der Browser alte Dateien zwischengespeichert. */
function filesMismatch() { return APP_FILES.filter(f => (window.EHM_V || {})[f] !== APP_BUILD); }
let S = null;
const ui = { screen: 'home', sel: null, match: null, timer: null, speed: 3, paused: false, pauseMsg: null, statsTab: 'sk', squadTab: 'kader', faFilter: 'all', mkTab: 'fa', neg: null, newTeam: null, cycles: 4, tickerN: 0, coachKey: '', matchOver: false };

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

/* Vereinslogo: Form + Symbol + zwei Farben */
const LOGO_SHAPES = {
  shield: { label: 'Schild', d: 'M20 2 L37 8 V22 C37 32 29 39 20 42 C11 39 3 32 3 22 V8 Z', bar: true },
  round: { label: 'Kreis', d: 'M20 3 A19 19 0 1 1 19.99 3 Z' },
  hex: { label: 'Sechseck', d: 'M20 2 L37 12 V32 L20 42 L3 32 V12 Z' },
  crest: { label: 'Wappen', d: 'M4 4 H36 V26 C36 34 28 40 20 42 C12 40 4 34 4 26 Z', bar: true },
  diamond: { label: 'Raute', d: 'M20 1 L39 22 L20 43 L1 22 Z' },
  square: { label: 'Kachel', d: 'M8 3 H32 A5 5 0 0 1 37 8 V36 A5 5 0 0 1 32 41 H8 A5 5 0 0 1 3 36 V8 A5 5 0 0 1 8 3 Z' },
};
const LOGO_SYMS = {
  text: { label: 'Kürzel' },
  star: { label: 'Stern', svg: c => `<path d="M20 11 L23.2 19.2 L32 19.6 L25.1 25 L27.5 33.6 L20 28.7 L12.5 33.6 L14.9 25 L8 19.6 L16.8 19.2 Z" fill="${c}"/>` },
  crown: { label: 'Krone', svg: c => `<path d="M10 31 V17 L15 22 L20 13 L25 22 L30 17 V31 Z" fill="${c}"/><rect x="10" y="32.5" width="20" height="2.5" fill="${c}"/>` },
  bolt: { label: 'Blitz', svg: c => `<path d="M23 9 L12 25 H19 L16.5 36 L28 19 H21 Z" fill="${c}"/>` },
  sticks: { label: 'Schläger', svg: c => `<g stroke="${c}" stroke-width="3" stroke-linecap="round" fill="none"><path d="M12 11 L25 30 H30"/><path d="M28 11 L15 30 H10"/></g><ellipse cx="20" cy="35" rx="4.5" ry="1.8" fill="${c}"/>` },
  mountain: { label: 'Berg', svg: c => `<path d="M7 32 L15.5 18 L20 25 L25.5 15 L33 32 Z" fill="${c}"/><path d="M23.2 19.2 L25.5 15 L27.8 19.2 L25.5 18 Z" fill="#fff" opacity=".7"/>` },
  flame: { label: 'Flamme', svg: c => `<path d="M20 9 C26 16 29 21 28 27 C27 32 24 35 20 35 C15.5 35 12 32 12 27 C12 23 15 20 16.5 16 C17.5 20 19.5 21.5 21 20.5 C22.5 17.5 21.5 13 20 9 Z" fill="${c}"/>` },
  puck: { label: 'Puck', svg: c => `<ellipse cx="20" cy="26" rx="10" ry="4.5" fill="${c}"/><path d="M10 22 V26 A10 4.5 0 0 0 30 26 V22" fill="${c}" opacity=".75"/><ellipse cx="20" cy="22" rx="10" ry="4.5" fill="${c}"/>` },
  anchor: { label: 'Anker', svg: c => `<g stroke="${c}" stroke-width="2.8" stroke-linecap="round" fill="none"><circle cx="20" cy="13" r="2.8"/><path d="M20 16 V34 M14 20 H26 M10 27 C11 32 15 34 20 34 C25 34 29 32 30 27"/></g>` },
};
const LOGO_COLORS = ['#12305c', '#0b5394', '#4cc9f0', '#1b8a5a', '#84cc16', '#b91c1c', '#7a1f2b', '#ea580c', '#f2b632', '#5b2a86', '#111827', '#3a3f47', '#d9dde3', '#ffffff'];

function logo(t, size = 40) {
  const [c1, c2] = t.colors;
  const L = t.logo || {}, sh = LOGO_SHAPES[L.shape] || LOGO_SHAPES.shield, sym = LOGO_SYMS[L.sym];
  const fs = t.short.length >= 4 ? 9.5 : t.short.length <= 2 ? 13 : 11.5;
  const inner = sym && sym.svg ? sym.svg(c2) : `<text x="20" y="${L.shape === 'diamond' || L.shape === 'round' || L.shape === 'hex' ? 26 : 28}" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-weight="800" font-size="${fs}" fill="${c2}">${esc(t.short)}</text>`;
  return `<svg class="logo" width="${size}" height="${Math.round(size * 1.1)}" viewBox="0 0 40 44" aria-hidden="true"><path d="${sh.d}" fill="${c1}" stroke="${c2}" stroke-width="2.5" stroke-linejoin="round"/>${sh.bar && !(sym && sym.svg) ? `<path d="M8 12 H32" stroke="${c2}" stroke-width="1.5" opacity=".55"/>` : ''}${inner}</svg>`;
}

function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }
function teamColor(t) { const [a, b] = t.colors; const la = lum(a); return la < 0.12 || la > 0.8 ? b : a; }
function ovrClass(v) { return v >= 78 ? 'o-elite' : v >= 70 ? 'o-good' : v >= 62 ? 'o-mid' : 'o-low'; }
function ovrPill(v) { return `<span class="ovr ${ovrClass(v)}">${v}</span>`; }
function estPill(p) {
  const e = estimate(S, p);
  return e.exact ? ovrPill(p.ovr) : `<span class="ovr est ${ovrClass(e.mid)}" title="Schätzung, Scouting-Wissen ${e.k} %">${e.lo}–${e.hi}</span>`;
}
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
  ['training', 'Training', '<path d="M3 12h2M19 12h2M7 8v8M17 8v8M5 10v4M19 10v4M7 12h10"/>'],
  ['table', 'Tabelle', '<path d="M4 6h16M4 12h16M4 18h16"/><path d="M8 4v16"/>'],
  ['stats', 'Statistik', '<path d="M5 20V10M12 20V4M19 20v-7"/>'],
  ['finance', 'Finanzen', '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5a4.5 4.5 0 1 0 0 7M7 10.5h6M7 13.5h6"/>'],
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
  const body = { home: homeScreen, finance: financeScreen, squad: squadScreen, lineup: lineupScreen, table: tableScreen, schedule: scheduleScreen, training: trainingScreen, stats: statsScreen }[ui.screen]();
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
  if (ui.screen === 'schedule' || (ui.screen === 'table' && ui.tblTab === 'sched')) { const el = document.querySelector('.md.cur'); if (el) el.scrollIntoView({ block: 'center' }); }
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
      <p class="muted small ver">Version ${APP_BUILD}</p>
    </div></div>`;
}

let draftLeague = null;

/* ---------- Eigener Verein: Name, Kürzel, Farben, Logo ---------- */
function shortFrom(name) {
  const w = name.replace(/[^A-Za-zÄÖÜäöüß0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const s = w.length >= 3 ? w.slice(0, 3).map(x => x[0]).join('') : w.length === 2 ? w[0][0] + w[1].slice(0, 2) : (w[0] || 'EHC').slice(0, 3);
  return s.toUpperCase().replace('ß', 'SS').slice(0, 4);
}
function nickFrom(name) { const w = name.trim().split(/\s+/); return w.length > 1 ? w[w.length - 1] : name.trim(); }
function customFromTeam(t) {
  return { name: t.name, nick: t.nick, short: t.short, colors: [...t.colors], shape: 'shield', sym: 'text', autoNick: true, autoShort: true };
}
function clubEditor() {
  const c = ui.custom, prev = { short: c.short || 'EHC', colors: c.colors, logo: { shape: c.shape, sym: c.sym } };
  const mini = (shape, sym) => logo({ short: prev.short, colors: c.colors, logo: { shape, sym } }, 34);
  const sw = (i) => LOGO_COLORS.map(col => `<button class="swatch ${c.colors[i] === col ? 'on' : ''}" style="--c:${col}" data-act="clubcol" data-i="${i}" data-v="${col}" aria-label="Farbe ${col}"></button>`).join('');
  return `<div class="card club-ed">
    <div class="club-head"><span id="clubPrev">${logo(prev, 72)}</span><div><h2>Dein Verein</h2><p class="muted small">Gib deinem Verein einen eigenen Namen und ein Logo. Stärke und Etat bleiben die des gewählten Vereins.</p></div></div>
    <label class="field"><span>Name der Organisation</span><input id="clubName" data-in="name" maxlength="40" placeholder="z. B. EHC Musterstadt Eagles" value="${esc(c.name)}"></label>
    <div class="two-sel">
      <label class="field"><span>Kurzname (im Live-Ticker)</span><input id="clubNick" data-in="nick" maxlength="20" value="${esc(c.nick)}"></label>
      <label class="field"><span>Kürzel (2–4 Zeichen)</span><input id="clubShort" data-in="short" maxlength="4" value="${esc(c.short)}"></label>
    </div>
    <div class="field"><span>Hauptfarbe</span><div class="swatches">${sw(0)}</div></div>
    <div class="field"><span>Zweitfarbe</span><div class="swatches">${sw(1)}</div></div>
    <div class="field"><span>Logo-Form</span><div class="logo-opts">${Object.entries(LOGO_SHAPES).map(([k, v]) => `<button class="logo-opt ${c.shape === k ? 'on' : ''}" data-act="clubshape" data-v="${k}">${mini(k, c.sym)}<small>${v.label}</small></button>`).join('')}</div></div>
    <div class="field"><span>Symbol</span><div class="logo-opts">${Object.entries(LOGO_SYMS).map(([k, v]) => `<button class="logo-opt ${c.sym === k ? 'on' : ''}" data-act="clubsym" data-v="${k}">${mini(c.shape, k)}<small>${v.label}</small></button>`).join('')}</div></div>
  </div>`;
}
function clubInput(el) {
  const c = ui.custom, k = el.dataset.in, v = el.value;
  if (k === 'name') {
    c.name = v;
    if (c.autoNick) { c.nick = nickFrom(v); const n = $('#clubNick'); if (n) n.value = c.nick; }
    if (c.autoShort) { c.short = shortFrom(v); const n = $('#clubShort'); if (n) n.value = c.short; }
  } else if (k === 'nick') { c.nick = v; c.autoNick = false; }
  else if (k === 'short') { c.short = v.toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, ''); c.autoShort = false; }
  const p = $('#clubPrev'); if (p) p.innerHTML = logo({ short: c.short || 'EHC', colors: c.colors, logo: { shape: c.shape, sym: c.sym } }, 72);
}
function applyCustom(t, others) {
  const c = ui.custom;
  const name = c.name.trim(), nick = (c.nick || '').trim() || nickFrom(name), short = (c.short || '').trim() || shortFrom(name);
  if (name.length < 3) return 'Bitte gib einen Vereinsnamen ein (mindestens 3 Zeichen).';
  if (short.length < 2) return 'Das Kürzel braucht mindestens 2 Zeichen.';
  const o = others.filter(x => x !== t);
  if (o.some(x => x.short === short)) return `Das Kürzel ${short} hat schon ein anderer Verein.`;
  if (o.some(x => x.name.toLowerCase() === name.toLowerCase())) return 'Diesen Namen hat schon ein anderer Verein.';
  t.name = name; t.nick = nick; t.short = short;
  t.city = name.endsWith(nick) && name.length > nick.length ? name.slice(0, -nick.length).trim() : '';
  t.colors = [...c.colors]; t.logo = { shape: c.shape, sym: c.sym };
  return null;
}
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
    <div class="field"><span>Wähle deinen Verein <small class="muted">– tippe einen an, danach kannst du Name und Logo ändern</small></span></div>
    <div class="team-grid">
      ${teams.map(({ t, r }) => `<button class="team-card ${ui.newTeam === t.id ? 'on' : ''}" data-act="pickteam" data-id="${t.id}">
        ${logo(t, 44)}<div><b>${esc(t.name)}</b><small>${esc(t.arena)}</small><div>${stars(r)} <span class="muted small">Etat ${EUR.format(t.budget)}</span></div></div></button>`).join('')}
    </div>
    ${ui.newTeam != null ? clubEditor() : ''}
    <div class="sticky-actions"><button class="btn" data-act="toStart">Zurück</button><button class="btn" data-act="reroll">Neue Liga würfeln</button><button class="btn primary" data-act="startgame">Saison starten</button></div>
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
    <div>${next}${newsCard()}${last}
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
  const seg = `<div class="seg tabs wide">${[['tab', 'Tabelle'], ['sched', 'Spielplan']].map(([k, l]) => `<button class="${(ui.tblTab || 'tab') === k ? 'on' : ''}" data-act="tbltab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (ui.tblTab === 'sched') return seg + scheduleScreen();
  return `${seg}${S.po ? `<div class="card"><h2>Playoffs ${seasonLabel()}</h2><div class="po-grid">${bracketHTML()}</div></div>` : ''}<div class="card"><h2>Tabelle · Hauptrunde ${seasonLabel()}</h2>${tableHTML(computeTable(), false)}
  <p class="muted small">Platz 1–6: direkt Playoffs · Platz 7–10: Pre-Playoffs · Sieg 3 Punkte, Sieg n.V./n.P. 2 Punkte, Niederlage n.V./n.P. 1 Punkt.</p></div>`;
}

/* ---------- Kader ---------- */
function squadScreen() {
  const t = me();
  const tabs = `<div class="seg tabs wide">${[['kader', 'Kader'], ['vertraege', 'Verträge'], ['markt', 'Markt'], ['scout', 'Scouting']].map(([k, l]) => `<button class="${ui.squadTab === k ? 'on' : ''}" data-act="sqtab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (ui.squadTab === 'vertraege') return contractsScreen(tabs);
  if (ui.squadTab === 'markt') return marketScreen(tabs);
  if (ui.squadTab === 'scout') return scoutScreen(tabs);
  const inLine = new Set(lineupIds(t));
  const groups = [['Sturm', ['C', 'LW', 'RW']], ['Verteidigung', ['D']], ['Tor', ['G']]];
  return `<div class="card"><div class="row-between"><h2>Kader</h2><div class="muted small">${t.players.length} Spieler · ${t.players.filter(isImport).length} Importspieler · Gehälter ${EUR.format(payroll(t))} / Budget ${EUR.format(t.budget)}</div></div>${tabs}
  ${groups.map(([title, pos]) => {
    const list = t.players.filter(p => pos.includes(p.pos)).sort((a, b) => b.ovr - a.ovr);
    return `<h3>${title}</h3><div class="plist">${list.map(p => playerRow(p, inLine.has(p.id))).join('')}</div>`;
  }).join('')}</div>`;
}
function contractBadge(p) {
  if (p.ext) return `<span class="badge ok">verlängert bis ${S.season + 1 + p.ext.years}</span>`;
  if (p.neg && p.neg.s === S.season && p.neg.blocked) return '<span class="badge bad">Gespräche abgebrochen</span>';
  if (p.contract <= 1) return '<span class="badge warn">läuft aus</span>';
  return `<span class="badge">bis ${S.season + p.contract}</span>`;
}
function playerRow(p, inLine) {
  const keys = p.pos === 'G' ? ['ref', 'stg'] : ['sch', 'pas', 'sko', 'def', 'phy'];
  const st = p.pos === 'G' ? (p.gst.sa ? ((p.gst.sa - p.gst.ga) / p.gst.sa * 100).toFixed(1) + ' %' : '–') : `${p.st.g}+${p.st.a}`;
  return `<button class="prow" data-act="player" data-id="${p.id}">
    <span class="num">${p.num}</span>
    <span class="pn"><b>${esc(pname(p))} ${injTag(p)}</b><small>${p.pos} · ${p.age} J. · ${natTag(p)} · ${esc(p.role)}${inLine ? '' : ' · <em>nicht aufgestellt</em>'}</small></span>
    <span class="attrs">${keys.map(k => `<span><small>${ATTR_LABEL[k].slice(0, 3)}</small>${p.a[k]}</span>`).join('')}</span>
    <span class="pst"><small>${p.pos === 'G' ? 'Fangq.' : 'T+V'}</small>${st}</span>
    <span class="sal"><small>${p.contract <= 1 && !p.ext ? '<em>läuft aus</em>' : p.contract + ' J.'}</small>${EUR.format(p.salary)}</span>
    ${ovrPill(p.ovr)}
  </button>`;
}
function budgetBar(used, budget, label) {
  const pct = Math.min(100, used / budget * 100);
  return `<div class="bbar"><div class="row-between"><span>${label}</span><b>${EUR.format(used)} <span class="muted">/ ${EUR.format(budget)}</span></b></div><div class="bbar-t"><i class="${used > budget ? 'over' : pct > 92 ? 'near' : ''}" style="width:${pct}%"></i></div></div>`;
}
function contractsScreen(tabs) {
  const t = me();
  const list = [...t.players].sort((a, b) => (a.ext ? 9 : a.contract) - (b.ext ? 9 : b.contract) || b.salary - a.salary);
  const open = t.players.filter(p => p.contract <= 1 && !p.ext).length;
  return `<div class="card"><h2>Verträge</h2>${tabs}
    ${budgetBar(payroll(t), t.budget, `Gehälter Saison ${seasonLabel()}`)}
    ${budgetBar(payrollNext(t), t.budget, 'Schon vergeben für nächste Saison')}
    <p class="muted small">${open ? `${open} Verträge laufen am Saisonende aus. Wer nicht verlängert, verlässt den Verein.` : 'Alle wichtigen Verträge sind geregelt.'} Verhandeln kannst du mit Spielern im letzten Vertragsjahr. Das Budget für die nächste Saison legt der Vorstand am Saisonende neu fest.</p>
    <div class="plist">${list.map(p => `<button class="prow crow" data-act="player" data-id="${p.id}">
      <span class="pn"><b>${esc(pname(p))}</b><small>${p.pos} · ${p.age} J. · ${p.nat}</small></span>
      ${contractBadge(p)}
      <span class="sal"><small>Gehalt</small>${EUR.format(p.ext ? p.ext.salary : p.salary)}</span>
      ${ovrPill(p.ovr)}</button>`).join('')}</div></div>`;
}
const groupFilter = () => ({ all: () => true, F: p => !['D', 'G'].includes(p.pos), D: p => p.pos === 'D', G: p => p.pos === 'G' }[ui.faFilter]);
const filterSeg = () => `<div class="seg tabs">${[['all', 'Alle'], ['F', 'Sturm'], ['D', 'Vert.'], ['G', 'Tor']].map(([k, l]) => `<button class="${ui.faFilter === k ? 'on' : ''}" data-act="faflt" data-v="${k}">${l}</button>`).join('')}</div>`;
function deadlineNote() {
  return transferOpen(S)
    ? `Transferfrist: bis vor Spieltag ${transferDeadline(S) + 1}.`
    : '<b class="neg">Die Transferfrist ist abgelaufen.</b> Verpflichtungen sind erst wieder vor der nächsten Saison möglich.';
}
const natTag = p => `<span class="nat ${isImport(p) ? 'imp' : ''}" title="${isImport(p) ? 'Importspieler' : 'Deutscher Spieler'}">${p.nat}</span>`;
const injTag = p => p.inj ? `<span class="inj" title="${esc(p.inj.type)}">🩹 ${p.inj.days} Sp.</span>` : '';
function marketRow(p, right, sub) {
  return `<button class="prow crow" data-act="player" data-id="${p.id}">
    <span class="pn"><b>${esc(pname(p))}</b><small>${sub}</small></span>${right}${estPill(p)}</button>`;
}
function marketScreen(tabs) {
  const t = me();
  const nOff = S.offers.length;
  const seg = `<div class="seg tabs wide">${[['fa', 'Vereinslos'], ['clubs', 'Andere Clubs'], ['offers', `Angebote${nOff ? ' (' + nOff + ')' : ''}`]].map(([k, l]) => `<button class="${ui.mkTab === k ? 'on' : ''}" data-act="mktab" data-v="${k}">${l}</button>`).join('')}</div>`;
  let body;
  if (ui.mkTab === 'offers') {
    const listed = t.players.filter(p => p.listed);
    body = `<p class="muted small">Andere Clubs bieten für deine Spieler. Ein Angebot gilt 3 Spieltage. Spieler auf der Transferliste (im Spielerprofil) bekommen häufiger Angebote.</p>
      ${offersHTML()}
      <h3>Deine Transferliste</h3>${listed.length ? `<div class="plist">${listed.map(p => marketRow(p, `<span class="sal"><small>Marktwert</small>ca. ${EUR.format(marketValue(p))}</span>`, `${p.pos} · ${p.age} J.`)).join('')}</div>` : '<p class="muted">Kein Spieler auf der Transferliste.</p>'}`;
  } else if (ui.mkTab === 'clubs') {
    const all = [];
    S.teams.forEach(x => { if (x.id !== t.id) x.players.forEach(p => all.push({ p, x })); });
    const list = all.filter(o => groupFilter()(o.p)).sort((a, b) => estimate(S, b.p).mid - estimate(S, a.p).mid).slice(0, 60);
    body = `<p class="muted small">Spieler mit Vertrag kosten Ablöse. Die Stärke ist eine Schätzung: Je besser du einen Spieler kennst (Scouting, Spiele gegen ihn), desto genauer. Leistungsträger geben Clubs nur ungern ab.</p>${filterSeg()}
      <div class="plist">${list.map(({ p, x }) => marketRow(p, `<span class="sal"><small>Marktwert</small>ca. ${EUR.format(marketValue(p))}</span>`, `<b>${esc(x.short)}</b> · ${p.pos} · ${p.age} J. · ${natTag(p)} · bis ${S.season + p.contract}`)).join('')}</div>`;
  } else {
    const list = S.fa.filter(groupFilter()).sort((a, b) => estimate(S, b).mid - estimate(S, a).mid);
    body = `<p class="muted small">Vereinslose Spieler kosten keine Ablöse. Ihr Gehalt zählt ab Unterschrift anteilig.</p>${filterSeg()}
      <div class="plist">${list.map(p => marketRow(p, `<span class="badge">${p.age <= 22 && p.pot - p.ovr >= 5 && knowledge(S, p) >= 60 ? 'Talent' : p.age >= 32 ? 'Routinier' : ''}</span><span class="sal"><small>Forderung</small>ca. ${EUR.format(Math.round(demandFor(p, true) / 10000) * 10000)}</span>`, `${p.pos} · ${p.age} J. · ${natTag(p)} · ${esc(p.role)}`)).join('') || '<p class="muted">Keine Spieler gefunden.</p>'}</div>`;
  }
  return `<div class="card"><h2>Transfermarkt</h2>${tabs}
    ${budgetBar(payroll(t), t.budget, 'Gehälter / Budget')}
    <p class="muted small">Kontostand ${EUR.format(t.fin.cash)} · Kader ${t.players.length}/${ROSTER_MAX} · Importspieler ${t.players.filter(isImport).length} (davon dürfen ${IMPORT_MAX} pro Spiel auflaufen) · ${deadlineNote()}</p>
    ${seg}${body}</div>`;
}
function offersHTML() {
  if (!S.offers.length) return '<p class="muted">Zurzeit keine Angebote.</p>';
  const t = me();
  return S.offers.map(o => {
    const p = t.players.find(x => x.id === o.pid), b = S.teams[o.team];
    if (!p) return '';
    return `<div class="offer">${logo(b, 30)}<div><b>${esc(b.name)}</b> bietet <b>${EUR.format(o.fee)}</b> für <b>${esc(pname(p))}</b><small class="muted"> (${p.pos}, Stärke ${p.ovr}, Marktwert ca. ${EUR.format(marketValue(p))}, gültig bis Spieltag ${o.until})</small></div>
      <div class="offer-btns"><button class="btn primary" data-act="offacc" data-id="${o.id}">Annehmen</button><button class="btn" data-act="offrej" data-id="${o.id}">Ablehnen</button></div></div>`;
  }).join('');
}
function scoutScreen(tabs) {
  const t = me(), sc = S.scouting;
  const jobs = sc.jobs.map(j => { const p = findAny(S, j.pid); return p ? `<div class="job"><button class="linkish" data-act="player" data-id="${p.id}"><b>${esc(pname(p))}</b> <small class="muted">${p.pos} · ${p.age} J.</small></button><div class="bbar-t"><i style="width:${knowledge(S, p)}%"></i></div><button class="btn" data-act="unwatch" data-id="${p.id}">Stopp</button></div>` : ''; }).join('');
  const trip = sc.trip ? REGIONS.find(r => r.k === sc.trip.k) : null;
  const finds = [...S.finds].sort((a, b) => estimate(S, b).mid - estimate(S, a).mid);
  return `<div class="card"><h2>Scouting</h2>${tabs}
    <p class="muted small">Je besser deine Scouts einen Spieler kennen, desto genauer siehst du seine Stärke und sein Potenzial. Ein Scout beobachtet einen Spieler pro Spieltag (${EUR.format(SCOUT_JOB_COST)} je Spieltag), nach etwa 3–4 Spieltagen liegt ein genauer Bericht vor.</p>
    <h3>Deine Scouts (${sc.jobs.length}/${SCOUT_SLOTS} im Einsatz)</h3>
    ${jobs || '<p class="muted">Kein Scout im Einsatz. Öffne ein Spielerprofil (z. B. im Markt) und tippe auf „Beobachten lassen“.</p>'}
    <h3>Scouting-Reise</h3>
    ${trip ? `<div class="notice">🧳 Reise nach ${trip.name} läuft – zurück in ${sc.trip.left} ${sc.trip.left === 1 ? 'Spieltag' : 'Spieltagen'}.</div>` : `<div class="regions">${REGIONS.map(r => `<button class="region" data-act="trip" data-v="${r.k}"><b>${r.name}</b><small>${r.desc}</small><span>${EUR.format(r.cost)} · ${r.days} Spieltage</span></button>`).join('')}</div>`}
    <h3>Entdeckte Spieler ${finds.length ? `(${finds.length})` : ''}</h3>
    ${finds.length ? `<p class="muted small">Diese Spieler können zu dir wechseln. Manche Heimatclubs verlangen eine kleine Ablöse. Die Funde verfallen am Saisonende.</p><div class="plist">${finds.map(p => marketRow(p, `<span class="badge">${p.fee ? 'Ablöse ' + EUR.format(p.fee) : 'ablösefrei'}</span><span class="sal"><small>Forderung</small>ca. ${EUR.format(Math.round(demandFor(p, false) / 10000) * 10000)}</span>`, `${p.pos} · ${p.age} J. · ${p.nat} · ${esc(p.origin)}`)).join('')}</div>` : '<p class="muted">Noch keine. Schicke deine Scouts auf eine Reise.</p>'}
  </div>`;
}

function findPlayer(id) {
  for (const t of S.teams) { const x = t.players.find(q => q.id === id); if (x) return { p: x, team: t }; }
  const f = S.fa.find(q => q.id === id);
  if (f) return { p: f, team: null, kind: 'fa' };
  const d = S.finds.find(q => q.id === id);
  if (d) return { p: d, team: null, kind: 'find' };
  const y = (S.youth || []).find(q => q.id === id);
  return y ? { p: y, team: null, kind: 'youth' } : {};
}

function newsCard() {
  const t = me();
  const open = t.players.filter(p => p.contract <= 1 && !p.ext && !(p.neg && p.neg.s === S.season && p.neg.blocked)).length;
  const news = (S.news || []).slice(0, 4);
  if (!news.length && !open && !S.offers.length && !t.players.some(p => p.inj)) return '';
  return `<div class="card"><div class="row-between"><h3>Neuigkeiten</h3><span class="muted small">Kontostand <b class="${t.fin.cash < 0 ? 'neg' : ''}">${EUR.format(t.fin.cash)}</b></span></div>
    ${open && !S.po ? `<button class="notice" data-act="gocontracts">📝 ${open} ${open === 1 ? 'Vertrag läuft' : 'Verträge laufen'} am Saisonende aus – jetzt verhandeln</button>` : ''}
    ${(() => { const inj = t.players.filter(p => p.inj); return inj.length ? `<div class="notice">🩹 Verletzt: ${inj.map(p => `${esc(p.last)} (${p.inj.days} Sp.)`).join(', ')}</div>` : ''; })()}
    ${t.fin.cash < 0 ? '<div class="notice bad">⚠ Das Vereinskonto ist im Minus. Der Vorstand erwartet, dass du Kosten senkst oder die Einnahmen steigerst.</div>' : ''}
    ${S.offers.length ? `<h3>Transferangebote</h3>${offersHTML()}` : ''}
    <ul class="news">${news.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul></div>`;
}

/* ---------- Finanzen ---------- */
function financeScreen() {
  const tab = ui.finTab || 'ov';
  const bar = `<div class="seg tabs wide fin-tabs">${[['ov', 'Übersicht'], ['spon', 'Sponsoren'], ['stad', 'Stadion']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="fintab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (tab === 'spon') return bar + sponsorScreen();
  if (tab === 'stad') return bar + stadiumScreen();
  return bar + financeOverview();
}

function moneyHelp() {
  return `<div class="card"><h3>Wie verdient dein Verein Geld?</h3><ul class="help">
    <li><b>Zuschauer:</b> Tickets und Gastronomie – volle Halle durch Siege, guten Tabellenplatz und einen passenden Ticketpreis.</li>
    <li><b>Sponsoren:</b> Freie Werbeplätze besetzen, auch den Hallennamen. Je erfolgreicher und beliebter dein Verein, desto mehr zahlen sie (Reiter „Sponsoren“).</li>
    <li><b>Stadion ausbauen:</b> Mehr Plätze, VIP-Logen, Gastronomie, Events – kostet erst Geld, bringt dann jedes Jahr mehr (Reiter „Stadion“).</li>
    <li><b>Playoffs:</b> Jedes Playoff-Heimspiel bringt Zusatzeinnahmen, Tickets sind 25 % teurer.</li>
    <li><b>Transfers:</b> Spieler verkaufen, die du nicht brauchst (Transferliste).</li>
    <li><b>Liga & TV:</b> feste Zahlung von ${EUR.format(me().fin.tv)} pro Saison.</li>
  </ul><p class="muted small">Am Saisonende legt der Vorstand das Gehaltsbudget für die nächste Saison fest – vor allem nach den Einnahmen. Mehr Einnahmen heißt also: mehr Geld für bessere Spieler.</p></div>`;
}

function sponsorScreen() {
  const sp = S.spon, ap = sponsorAppeal(S), t = me();
  const names = { rank: 'Tabellenplatz', fans: 'Fan-Stimmung', hall: 'Hallengröße', vip: 'VIP-Logen', screen: 'Videowürfel' };
  const slotCard = k => {
    const L = SPON_SLOTS[k], x = sp.slots[k], o = sp.offers[k];
    const cd = (sp.cool || {})[k], wait = cd && cd > sp.tick ? cd - sp.tick : 0;
    let body;
    if (x) body = `<div class="spon-cur"><b>${esc(x.co)}</b><span>${EUR.format(x.amt)} pro Saison · noch ${x.years} ${x.years === 1 ? 'Saison' : 'Saisons'}</span>${x.po || x.champ ? `<small class="muted">Prämien: ${x.po ? 'Playoffs ' + EUR.format(x.po) : ''}${x.po && x.champ ? ' · ' : ''}${x.champ ? 'Meister ' + EUR.format(x.champ) : ''}</small>` : ''}</div>`;
    else if (o) body = `<p class="muted small">Angebote gültig noch ${o.until - sp.tick} ${o.until - sp.tick === 1 ? 'Spieltag' : 'Spieltage'}:</p>${o.list.map((y, i) => `<div class="spon-off"><div><b>${esc(y.co)}</b> <span class="badge">${y.kind}</span><small>${EUR.format(y.amt)} pro Saison · ${y.years} ${y.years === 1 ? 'Jahr' : 'Jahre'}${y.po ? ' · Playoff-Prämie ' + EUR.format(y.po) : ''}${y.champ ? ' · Meister-Prämie ' + EUR.format(y.champ) : ''}</small></div><button class="btn primary" data-act="sponacc" data-k="${k}" data-i="${i}">Annehmen</button></div>`).join('')}<button class="btn" data-act="spondec" data-k="${k}">Alle ablehnen</button>`;
    else body = `<p class="muted small">Frei – Wert etwa ${EUR.format(round5k(slotValue(S, k)))} pro Saison.</p><button class="btn primary" data-act="sponsearch" data-k="${k}" ${wait ? 'disabled' : ''}>${wait ? `Neue Angebote in ${wait} ${wait === 1 ? 'Spieltag' : 'Spieltagen'}` : 'Angebote einholen'}</button>`;
    return `<div class="spon-slot ${x ? '' : 'free'}"><div class="row-between"><h3>${L.label}</h3>${x ? '<span class="badge ok">vergeben</span>' : '<span class="badge warn">frei</span>'}</div><p class="muted small">${L.desc}</p>${body}</div>`;
  };
  return `<div class="grid2"><div>
    <div class="card"><h2>Sponsoren</h2>
      <div class="kpis"><div><span>Sponsoren-Einnahmen pro Saison</span><b>${EUR.format(t.fin.sponsor)}</b></div><div><span>Attraktivität für Sponsoren</span><b>${Math.round(ap.total * 100)} %</b></div></div>
      <div class="appeal">${Object.entries(ap.parts).map(([k, v]) => `<span class="${v > 1.005 ? 'pos' : v < 0.995 ? 'neg' : 'muted'}">${names[k]} ${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)} %</span>`).join('')}</div>
      <p class="muted small">Ist ein Werbeplatz frei, holst du Angebote ein und wählst eins aus: ein fester Betrag, weniger Fixum mit Prämien für Playoffs und Meistertitel, oder ein langer Vertrag. Ausgezahlt wird gleichmäßig pro Spieltag der Hauptrunde – ein freier Platz kostet also jeden Spieltag Geld. Läuft ein Vertrag aus, bietet der Sponsor meist eine Verlängerung an.</p>
    </div>
    ${['main', 'board'].map(slotCard).join('')}</div>
    <div>${['partner', 'sleeve', 'naming'].map(slotCard).join('')}</div></div>`;
}

function stadiumScreen() {
  const t = me(), f = t.fin, C = S.club, b = C.build;
  return `<div class="card"><h2>${esc(t.arena)}</h2>
    <div class="kpis"><div><span>Kapazität</span><b>${f.cap.toLocaleString('de-DE')} Plätze</b></div><div><span>Kontostand</span><b class="${f.cash < 0 ? 'neg' : ''}">${EUR.format(f.cash)}</b></div><div><span>Unterhalt pro Saison</span><b>${EUR.format(upkeepTotal(S))}</b></div></div>
    ${b ? `<div class="notice">🏗️ Baustelle: <b>${BUILDINGS[b.k].label}</b> (Stufe ${C.lv[b.k] + 1}) – noch ${b.left} ${b.left === 1 ? 'Spieltag' : 'Spieltage'}<div class="bbar-t"><i style="width:${(b.total - b.left) / b.total * 100}%"></i></div></div>` : ''}
    <p class="muted small">Es kann immer nur eine Baustelle gleichzeitig laufen. Bezahlt wird beim Baustart. Was am Saisonende noch im Bau ist, wird über den Sommer fertig.</p>
    <div class="builds">${Object.entries(BUILDINGS).map(([k, B]) => {
      const lv = C.lv[k], max = B.cost.length, cost = buildCost(S, k), why = canBuild(S, k);
      return `<div class="build"><div class="build-h"><span class="build-i">${B.icon}</span><div><b>${B.label}</b><span class="stars">${'★'.repeat(lv)}<i>${'★'.repeat(max - lv)}</i></span></div></div>
        <p class="muted small">${B.desc}</p>
        ${cost != null ? `<div class="row-between"><span class="small">Stufe ${lv + 1}: <b>${EUR.format(cost)}</b> · ${B.days} Spieltage</span><button class="btn ${why ? '' : 'primary'}" data-act="build" data-k="${k}" ${why ? 'disabled' : ''}>${why && b && b.k === k ? 'Im Bau' : 'Bauen'}</button></div>${why && !(b && b.k === k) ? `<small class="muted">${why}</small>` : ''}` : '<span class="badge ok">Höchste Stufe</span>'}
      </div>`;
    }).join('')}</div>
    <p class="muted small">Trainingszentrum und Nachwuchsleistungszentrum baust du unter „Training“ aus.</p></div>`;
}

function financeOverview() {
  const t = me(), f = t.fin;
  const inc = sumObj(f.cur.inc), exp = sumObj(f.cur.exp);
  const g = userGame();
  let progOpp = null;
  if (g && g.h === S.userTeam) progOpp = S.teams[g.a];
  const ranks = {}; computeTable().forEach(r => ranks[r.t.id] = r.pos);
  const opp = progOpp || S.teams.find(x => x.id !== t.id);
  const prog = attendanceFor(S, t, opp, isPO(), ranks[t.id]);
  const maxRow = Math.max(1, ...Object.values(f.cur.inc), ...Object.values(f.cur.exp));
  const row = (lbl, v, lv, cls) => `<div class="frow"><span>${lbl}</span><div class="fbar"><i class="${cls}" style="width:${v / maxRow * 100}%"></i></div><b>${EUR.format(v)}</b>${f.last ? `<small class="muted">${EUR.format(lv || 0)}</small>` : ''}</div>`;
  const games = [...f.games].reverse().slice(0, 30);
  return `<div class="grid2">
  <div>
    <div class="card"><h2>Finanzen ${seasonLabel()}</h2>
      <div class="kpis">
        <div><span>Kontostand</span><b class="${f.cash < 0 ? 'neg' : ''}">${EUR.format(f.cash)}</b></div>
        <div><span>Bilanz der Saison</span><b class="${inc - exp < 0 ? 'neg' : 'pos'}">${inc - exp >= 0 ? '+' : ''}${EUR.format(inc - exp)}</b></div>
      </div>
      ${budgetBar(payroll(t), t.budget, 'Gehälter / Budget')}
      <p class="muted small">Sponsoren zahlen ${EUR.format(f.sponsor)} pro Saison, Liga und TV ${EUR.format(f.tv)}. Beides wird gleichmäßig über die Hauptrunde ausgezahlt, genau wie die Gehälter.${Object.values(S.spon.slots).some(x => !x) ? ' <button class="linkish" data-act="fintab" data-v="spon">⚠ Es sind Werbeplätze frei.</button>' : ''}</p>
    </div>
    ${moneyHelp()}
    <div class="card"><h3>Eintrittspreis &amp; Zuschauer</h3>
      <div class="ticket">
        <button class="btn" data-act="ticket" data-v="-5">−5</button><button class="btn" data-act="ticket" data-v="-1">−1</button>
        <div><b>${EUR.format(f.ticket)}</b><small>Ø Ticketpreis</small></div>
        <button class="btn" data-act="ticket" data-v="1">+1</button><button class="btn" data-act="ticket" data-v="5">+5</button>
      </div>
      <div class="kpis">
        <div><span>Prognose ${progOpp ? 'gegen ' + esc(progOpp.nick) : 'nächstes Heimspiel'}</span><b>${prog.toLocaleString('de-DE')} <small class="muted">/ ${f.cap.toLocaleString('de-DE')}</small></b></div>
        <div><span>Einnahmen pro Spiel (ca.)</span><b>${EUR.format(Math.round(prog * (f.ticket * (isPO() ? 1.25 : 1) + cateringPer(S, t)) * gameFactor(S)))}</b></div>
      </div>
      <div class="bar"><span>Fan-Stimmung</span><div><i class="${f.fans > 0.85 ? 'o-elite' : f.fans > 0.72 ? 'o-good' : 'o-low'}" style="width:${f.fans * 100}%"></i></div><b>${Math.round(f.fans * 100)}</b></div>
      <p class="muted small">Ein höherer Preis bringt mehr pro Ticket, aber weniger Zuschauer. Siege, ein guter Tabellenplatz und starke Gegner füllen die Halle. In den Playoffs sind die Tickets automatisch 25 % teurer.</p>
    </div>
  </div>
  <div>
    <div class="card"><h3>Einnahmen ${f.last ? '<span class="muted small">· rechts: Vorsaison</span>' : ''}</h3>
      ${Object.keys(INC_LABEL).map(k => row(INC_LABEL[k], f.cur.inc[k], f.last && f.last.inc[k], 'inc')).join('')}
      <div class="frow total"><span>Summe</span><div></div><b>${EUR.format(inc)}</b>${f.last ? `<small class="muted">${EUR.format(sumObj(f.last.inc))}</small>` : ''}</div>
      <h3>Ausgaben</h3>
      ${Object.keys(EXP_LABEL).map(k => row(EXP_LABEL[k], f.cur.exp[k], f.last && f.last.exp[k], 'exp')).join('')}
      <div class="frow total"><span>Summe</span><div></div><b>${EUR.format(exp)}</b>${f.last ? `<small class="muted">${EUR.format(sumObj(f.last.exp))}</small>` : ''}</div>
    </div>
    <div class="card"><h3>Heimspiele</h3>
      ${games.length ? `<table class="tbl"><thead><tr><th class="l">Gegner</th><th>Zuschauer</th><th class="hm">Auslastung</th><th class="hm">Preis</th><th>Einnahmen</th></tr></thead><tbody>
      ${games.map(x => `<tr><td class="l">${esc(S.teams[x.opp].nick)}${x.po ? ' <span class="badge warn">PO</span>' : ''}</td><td>${x.att.toLocaleString('de-DE')}</td><td class="hm">${Math.round(x.att / x.cap * 100)} %</td><td class="hm">${EUR.format(x.price)}</td><td>${EUR.format(x.inc)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Noch keine Heimspiele.</p>'}
    </div>
  </div></div>`;
}

function playerModal(id) {
  const { p, team, kind } = findPlayer(id);
  if (!p) return;
  const own = team && team.id === S.userTeam;
  const e = estimate(S, p);
  const keys = p.pos === 'G' ? ['ref', 'stg'] : ['sch', 'pas', 'sko', 'def', 'phy'];
  const potTxt = e.k >= 60 ? potLabel(p) : 'unbekannt';
  const st = p.st || emptyStats(), gs = p.gst || emptyGStats();
  const stats = p.pos === 'G'
    ? `<div class="kv"><span>Spiele</span><b>${gs.gp}</b></div><div class="kv"><span>Siege</span><b>${gs.w}</b></div><div class="kv"><span>Fangquote</span><b>${gs.sa ? ((gs.sa - gs.ga) / gs.sa * 100).toFixed(1) + ' %' : '–'}</b></div><div class="kv"><span>Gegentore/Spiel</span><b>${gs.gp ? (gs.ga / gs.gp).toFixed(2) : '–'}</b></div><div class="kv"><span>Shutouts</span><b>${gs.so}</b></div>`
    : `<div class="kv"><span>Spiele</span><b>${st.gp}</b></div><div class="kv"><span>Tore</span><b>${st.g}</b></div><div class="kv"><span>Vorlagen</span><b>${st.a}</b></div><div class="kv"><span>Punkte</span><b>${st.g + st.a}</b></div><div class="kv"><span>+/-</span><b>${st.pm > 0 ? '+' : ''}${st.pm}</b></div><div class="kv"><span>Schüsse</span><b>${st.sog}</b></div><div class="kv"><span>Strafminuten</span><b>${st.pim}</b></div>`;
  const where = team ? esc(team.name) : kind === 'find' ? `Scouting-Fund · ${esc(p.origin)}` : kind === 'youth' ? 'Eigener Nachwuchs (U20)' : 'Vereinslos';
  const watchWhy = own ? 'own' : canWatch(S, p);
  const watching = S.scouting.jobs.some(j => j.pid === p.id);
  let contract;
  if (team) contract = `<div class="kvs"><div class="kv"><span>Gehalt / Saison</span><b>${EUR.format(p.salary)}</b></div><div class="kv"><span>Läuft bis</span><b>${S.season + p.contract}</b></div>${p.ext ? `<div class="kv"><span>Neuer Vertrag ab ${S.season + 1}</span><b>${EUR.format(p.ext.salary)} · ${p.ext.years} J.</b></div>` : ''}${!own ? `<div class="kv"><span>Marktwert (ca.)</span><b>${EUR.format(marketValue(p))}</b></div>` : ''}</div>`;
  else if (kind === 'youth') { const [a, b] = potRange(p); contract = `<div class="kvs"><div class="kv"><span>Talent-Einschätzung</span><b>Potenzial ${a}–${b}</b></div><div class="kv"><span>Status</span><b>Nachwuchs, ohne Profivertrag</b></div></div>`; }
  else contract = `<div class="kvs"><div class="kv"><span>Forderung (ca.)</span><b>${EUR.format(Math.round(demandMode(S, p, kind) / 10000) * 10000)}</b></div><div class="kv"><span>Wunsch-Laufzeit</span><b>${wishYears(p)} J.</b></div>${kind === 'find' ? `<div class="kv"><span>Ablöse</span><b>${p.fee ? EUR.format(p.fee) : 'keine'}</b></div>` : ''}</div>`;
  let actions = '';
  if (kind === 'youth') {
    const why = canPromote(S, p);
    actions += `<button class="btn primary big" data-act="promote" data-id="${p.id}" ${why ? 'disabled' : ''}>In den Profikader holen${why ? ' – ' + why : ''}</button>`;
    actions += `<button class="btn big danger" data-act="relyouth" data-id="${p.id}">Aus dem Nachwuchs entlassen</button>`;
  } else if (own) {
    const star = S.train.stars.includes(p.id);
    actions += `<div class="kvs"><div class="kv"><span>Entwicklung diese Saison</span><b>${p.ovr0 ?? p.ovr} → ${p.ovr} ${p.ovr - (p.ovr0 ?? p.ovr) > 0 ? '<span class="pos">▲' + (p.ovr - p.ovr0) + '</span>' : ''}</b></div></div>`;
    actions += `<button class="btn big" data-act="star" data-id="${p.id}">${star ? '★ Kein Förderspieler mehr' : '☆ Als Förderspieler fördern'}</button>`;
    actions += canExtend(S, p) ? `<button class="btn primary big" data-act="negopen" data-id="${p.id}" data-mode="ext">Vertrag verlängern</button>`
      : p.ext ? '' : p.neg && p.neg.blocked && p.neg.s === S.season ? '<p class="muted small">Der Spieler verhandelt in dieser Saison nicht mehr mit dir.</p>' : '<p class="muted small">Verhandlungen sind erst im letzten Vertragsjahr möglich.</p>';
    actions += `<button class="btn big" data-act="listtoggle" data-id="${p.id}">${p.listed ? 'Von der Transferliste nehmen' : 'Auf die Transferliste setzen'}</button>`;
    actions += `<button class="btn big danger" data-act="release" data-id="${p.id}">Entlassen (Abfindung ${EUR.format(severanceFor(S, p))})</button>`;
  } else {
    if (team) actions += `<button class="btn primary big" data-act="negopen" data-id="${p.id}" data-mode="tr" ${transferOpen(S) ? '' : 'disabled'}>Transfer anfragen${keyPlayers(team).includes(p) ? ' (Leistungsträger)' : ''}</button>`;
    else actions += `<button class="btn primary big" data-act="negopen" data-id="${p.id}" data-mode="${kind}" ${transferOpen(S) ? '' : 'disabled'}>Vertrag anbieten</button>`;
    if (!transferOpen(S)) actions += '<p class="muted small">Die Transferfrist ist abgelaufen.</p>';
    actions += watching ? `<button class="btn big" data-act="unwatch" data-id="${p.id}">Beobachtung beenden</button>`
      : `<button class="btn big" data-act="watch" data-id="${p.id}" ${watchWhy ? 'disabled' : ''}>🔍 Beobachten lassen${watchWhy ? ' – ' + watchWhy : ''}</button>`;
  }
  $('#modal').innerHTML = `<div class="overlay" data-act="closemodal"><div class="sheet" data-stop>
    <div class="sheet-head">${team ? logo(team, 40) : `<span class="fa-ico">${kind === 'find' ? '🔍' : 'FA'}</span>`}<div><h2>${team ? '#' + p.num + ' ' : ''}${esc(pname(p))}</h2><div class="muted">${POS_LABEL[p.pos]} · ${p.age} Jahre · ${p.nat} · schießt ${p.shoots === 'L' ? 'links' : 'rechts'}</div></div>${estPill(p)}</div>
    <div class="muted small">${where} · Spielertyp: ${esc(p.role)} · Potenzial: ${potTxt}${isImport(p) ? ' · <b>Importspieler</b>' : ''}</div>
    ${p.inj ? `<div class="notice bad">🩹 Verletzt: ${esc(p.inj.type)} – fällt noch ${p.inj.days === 1 ? 'ein Spiel' : `etwa ${p.inj.days} Spiele`} aus.</div>` : ''}
    ${e.exact ? '' : `<div class="kbar"><span>Scouting-Wissen</span><div class="bbar-t"><i style="width:${e.k}%"></i></div><b>${e.k} %</b></div>`}
    <h3>Fähigkeiten${e.exact ? '' : ' (geschätzt)'}</h3>
    ${keys.map(k => { const v = estAttr(S, p, k); return `<div class="bar"><span>${ATTR_LABEL[k]}</span><div><i class="${ovrClass(v)} ${e.exact ? '' : 'fuzzy'}" style="width:${v}%"></i></div><b>${e.exact ? '' : '≈'}${v}</b></div>`; }).join('')}
    <h3>Saison ${seasonLabel()}</h3><div class="kvs">${stats}</div>
    <h3>Vertrag</h3>${contract}
    ${actions}
    <button class="btn big" data-act="closemodal">Schließen</button>
  </div></div>`;
}

/* ---------- Training & Nachwuchs ---------- */
function trainingScreen() {
  fixOvr0(S);
  const tr = S.train, t = me();
  const tabs = `<div class="seg tabs wide">${[['tr', 'Training'], ['youth', `Nachwuchs (${S.youth.length})`]].map(([k, l]) => `<button class="${(ui.trTab || 'tr') === k ? 'on' : ''}" data-act="trtab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (ui.trTab === 'youth') return youthScreen(tabs);
  const fresh = tr.fresh;
  const list = [...t.players].sort((a, b) => (b.ovr - b.ovr0) - (a.ovr - a.ovr0) || a.age - b.age);
  const facCard = (kind, title, lvl, costs, txt) => `<div class="facility"><div><b>${title}</b><span class="stars">${'★'.repeat(lvl)}<i>${'★'.repeat(5 - lvl)}</i></span><small>${txt}</small></div>
    ${lvl < 5 ? `<button class="btn" data-act="upgrade" data-v="${kind}">Ausbauen<small>${EUR.format(costs[lvl + 1])}</small></button>` : '<span class="badge ok">Höchste Stufe</span>'}</div>`;
  return `<div class="grid2"><div>
    <div class="card"><h2>Training</h2>${tabs}
      <div class="field"><span>Trainingsschwerpunkt</span><div class="seg wrap">${Object.entries(FOCUS).map(([k, f]) => `<button class="${tr.focus === k ? 'on' : ''}" data-act="focus" data-v="${k}">${f.label}</button>`).join('')}</div><small class="muted">${FOCUS[tr.focus].desc}</small></div>
      <div class="field"><span>Intensität</span><div class="seg">${Object.entries(INTENS).map(([k, f]) => `<button class="${tr.int === k ? 'on' : ''}" data-act="intens" data-v="${k}">${f.label}</button>`).join('')}</div><small class="muted">${INTENS[tr.int].desc}</small></div>
      <div class="bar"><span>Frische</span><div><i class="${fresh > 70 ? 'o-good' : fresh > 45 ? 'o-elite' : 'o-low'}" style="width:${fresh}%"></i></div><b>${fresh}</b></div>
      <p class="muted small">Frische Spieler spielen am Spieltag besser (bis etwa 3 %), müde schlechter. Die Frische nähert sich je nach Intensität von Spieltag zu Spieltag einem Zielwert an. Junge Spieler mit Potenzial entwickeln sich am stärksten, vor allem wenn sie spielen. Ab etwa 30 Jahren geht es eher bergab.</p>
    </div>
    <div class="card"><h3>Einrichtungen</h3>
      ${facCard('fac', 'Trainingszentrum', tr.fac, FAC_COST, 'Schnellere Entwicklung aller Profis.')}
      ${facCard('yth', 'Nachwuchsleistungszentrum', tr.ylvl, YTH_COST, 'Bessere Talente im Nachwuchs, schnellere Entwicklung.')}
      <p class="muted small">Unterhalt: ${EUR.format(50000 * tr.fac + 40000 * tr.ylvl)} pro Saison · Kontostand ${EUR.format(t.fin.cash)}</p>
    </div></div>
    <div class="card"><h3>Entwicklung ${seasonLabel()} · Förderspieler ${tr.stars.length}/${MAX_STARS}</h3>
      <p class="muted small">Förderspieler bekommen Extra-Einheiten und entwickeln sich 50 % schneller. Tippe auf den Stern.</p>
      <div class="plist">${list.map(p => { const d = p.ovr - p.ovr0; const star = tr.stars.includes(p.id); return `<div class="trow">
        <button class="starbtn ${star ? 'on' : ''}" data-act="star" data-id="${p.id}" aria-label="Förderspieler">${star ? '★' : '☆'}</button>
        <button class="linkish" data-act="player" data-id="${p.id}"><b>${esc(pname(p))}</b><small class="muted"> ${p.pos} · ${p.age} J. · Potenzial ${potLabel(p)}</small></button>
        <span class="dev">${p.ovr0} → <b>${p.ovr}</b> ${d > 0 ? `<span class="pos">▲${d}</span>` : d < 0 ? `<span class="neg">▼${-d}</span>` : ''}</span></div>`; }).join('')}</div>
    </div></div>`;
}
function youthScreen(tabs) {
  const list = [...S.youth].sort((a, b) => b.age - a.age || b.ovr - a.ovr);
  return `<div class="card"><h2>Nachwuchs (U20)</h2>${tabs}
    <p class="muted small">Dein Nachwuchs trainiert mit und wird jedes Jahr besser. Ab 17 Jahren kannst du Spieler in den Profikader holen (3-Jahres-Vertrag, kleines Gehalt). Mit 20 sind sie zu alt für den Nachwuchs und gehen, wenn du sie nicht hochziehst. Zu jeder neuen Saison kommt ein neuer Jahrgang. Wie gut, hängt vom Nachwuchsleistungszentrum ab (Stufe ${S.train.ylvl}).</p>
    <div class="plist">${list.map(p => { const [a, b] = potRange(p); const why = canPromote(S, p); return `<div class="trow y">
      <button class="linkish" data-act="player" data-id="${p.id}"><b>${esc(pname(p))}</b><small class="muted"> ${p.pos} · ${p.age} J.${p.age >= 19 ? ' · <span class="neg">letztes Jahr</span>' : ''}</small></button>
      <span class="dev">Stärke <b>${p.ovr}</b> <small class="muted">(${p.ovr0} → ${p.ovr})</small></span>
      <span class="badge ${b >= 80 ? 'ok' : ''}">Potenzial ${a}–${b}</span>
      <button class="btn" data-act="promote" data-id="${p.id}" ${why ? 'disabled title="' + why + '"' : ''}>Hochziehen</button></div>`; }).join('') || '<p class="muted">Kein Spieler im Nachwuchs.</p>'}</div></div>`;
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
  return `<button class="slot ${sel ? 'sel' : ''} ${f < 1 ? 'warn' : ''} ${p.inj ? 'hurt' : ''}" data-act="slot" data-path="${path}">
    <small>${kind}${isImport(p) ? ' · <span class="imp">' + p.nat + '</span>' : ''}</small><b>${esc(p.first[0] + '. ' + p.last)}</b>
    <span class="slot-meta">${p.inj ? '🩹 ' : ''}${p.pos}${f < 1 ? ' ⚠' : ''} ${ovrPill(p.ovr)}</span></button>`;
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
    <p class="muted small">Tippe einen Spieler an und dann einen zweiten, um beide zu tauschen. ⚠ = Spieler auf ungewohnter Position (schwächer). 🩹 = verletzt. Pro Spiel dürfen höchstens ${IMPORT_MAX} Importspieler (ohne deutschen Pass, Kürzel farbig) auflaufen.</p>
    <div class="two-sel">
      <div class="field"><span>Grundtaktik</span><div class="seg">${[['def', 'Defensiv'], ['bal', 'Ausgewogen'], ['off', 'Offensiv']].map(([v, l]) => `<button class="${t.tactic === v ? 'on' : ''}" data-act="tactic" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field"><span>Eiszeit-Verteilung</span><div class="seg">${[['top', 'Top-Reihen'], ['normal', 'Normal'], ['roll', 'Rollieren']].map(([v, l]) => `<button class="${t.usage === v ? 'on' : ''}" data-act="usage" data-v="${v}">${l}</button>`).join('')}</div></div>
    </div>
    <div class="team-rating">Teamstärke ${ovrPill(teamRating(t))} <span class="badge ${importsInLineup(t) > IMPORT_MAX ? 'bad' : ''}">Importspieler ${importsInLineup(t)}/${IMPORT_MAX}</span></div>
    <h3>Sturmreihen</h3>
    <div class="lines">${L.F.map((l, i) => `<div class="line"><div class="line-h">${i + 1}. Reihe <span>${lineStrength(t, map, l, F_SLOTS)}</span></div><div class="slots">${l.map((_, j) => slotHTML(t, map, `F-${i}-${j}`)).join('')}</div></div>`).join('')}</div>
    <h3>Verteidigerpaare</h3>
    <div class="lines">${L.D.map((l, i) => `<div class="line"><div class="line-h">${i + 1}. Paar <span>${lineStrength(t, map, l, ['D', 'D'])}</span></div><div class="slots s2">${l.map((_, j) => slotHTML(t, map, `D-${i}-${j}`)).join('')}</div></div>`).join('')}</div>
    <h3>Torhüter</h3>
    <div class="lines"><div class="line"><div class="line-h">Starter &amp; Backup</div><div class="slots s2">${slotHTML(t, map, 'G-0')}${slotHTML(t, map, 'G-1')}</div></div></div>
    <h3>Überzählig / Tribüne</h3>
    <div class="bench">${bench.map(p => `<button class="chip-p ${ui.sel && ui.sel.pid === p.id ? 'sel' : ''} ${p.inj ? 'hurt' : ''}" data-act="benchp" data-id="${p.id}"><b>${p.inj ? '🩹 ' : ''}${esc(p.first[0] + '. ' + p.last)}</b> <small>${p.pos}${isImport(p) ? ' · <span class="imp">' + p.nat + '</span>' : ''}</small> ${ovrPill(p.ovr)}</button>`).join('') || '<span class="muted">–</span>'}</div>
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
  const intoLine = (a.path && !path) ? pB : (!a.path && path) ? pA : null;   // Spieler von der Tribüne
  if (intoLine && intoLine.inj) { toast(`${intoLine.last} ist verletzt (${intoLine.inj.type})`); render(); return; }
  const before = importsInLineup(t);
  if (a.path) setSlot(t, a.path, idB);
  if (path) setSlot(t, path, idA);
  if (importsInLineup(t) > IMPORT_MAX && importsInLineup(t) > before) {
    if (a.path) setSlot(t, a.path, idA);
    if (path) setSlot(t, path, idB);
    toast(`Import-Limit: höchstens ${IMPORT_MAX} Importspieler pro Spiel`); render(); return;
  }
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
function prepareTeams() { S.teams.forEach(t => { if (!validLineup(t)) { if (t.id === S.userTeam) repairLineup(t); else autoLineup(t); } }); }

function finishMatchday(m) {
  const day = currentGames(), po = isPO(), g = m ? userGame() : null;
  if (g) { g.r = matchResult(m); applyMatchStats(m, po); }
  day.forEach(x => {
    if (x.r) return;
    const mm = new Match(S.teams[x.h], S.teams[x.a], matchOpts(S, x.h, x.a, po));
    mm.runToEnd();
    x.r = matchResult(mm); applyMatchStats(mm, po);
  });
  const ranks = {};
  computeTable().forEach(r => ranks[r.t.id] = r.pos);
  processFinanceDay(S, day, po, ranks);
  clubDay(S, day, po);
  transferDay(S, day);
  if (!po) trainingDay(S);
  injuryDay(S);
  const ser = po && g ? seriesOf(S.userTeam) : null;
  if (po) poAfterDay(); else { S.day++; if (S.day >= S.schedule.length) poCreate(); }
  if (!g) { save(); return; }
  const label = ser ? `${ser.R.name} · Spiel ${g.n} · Serie ${seriesText(ser.R, ser.x)}` : `Spieltag ${S.day}`;
  S.last = {
    label, h: g.h, a: g.a, hg: m.s[0].goals, ag: m.s[1].goals, ot: m.ot, so: m.so || null, day: S.day - 1,
    shotsP: m.s.map(s => s.shotsP), shots: m.s.map(s => s.shots), pp: m.s.map(s => `${s.ppG}/${s.ppO}`), pim: m.s.map(s => s.pim),
    events: m.events.filter(e => ['goal', 'pen', 'info', 'so', 'inj'].includes(e.type)).map(e => ({ type: e.type, side: e.side, text: e.text, t: e.t, tag: e.tag })),
    stars: threeStars(m),
  };
  save();
}

function newMatch() {
  prepareTeams();
  const g = userGame();
  const m = new Match(S.teams[g.h], S.teams[g.a], matchOpts(S, g.h, g.a, isPO()));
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
  const ic = { goal: '🚨', pen: '⛔', save: '🧤', shot: '🏒', info: '📋', inj: '🚑', period: '⏱', minor: '✔', so: '🎯' }[e.type] || '•';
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

/* ---------- Verhandlung ---------- */
function negModal() {
  const n = ui.neg, { p, team } = findPlayer(n.id);
  if (!p) { $('#modal').innerHTML = ''; return; }
  const t = me(), mode = n.mode;
  const sign = mode !== 'ext';
  const dem = Math.round(demandMode(S, p, mode) / 10000) * 10000, wish = wishYears(p);
  const room = sign ? t.budget - payroll(t) : t.budget - payrollNext(t);
  const title = { ext: 'Vertragsverlängerung', fa: 'Vertragsangebot', find: 'Vertragsangebot', tr: 'Transfer' }[mode];
  const clubStep = mode === 'tr' && !(p.tneg && p.tneg.agreed);
  const stepper = (act, val, sub) => `<div class="ticket">
      <button class="btn" data-act="${act}" data-v="-25000">−25k</button><button class="btn" data-act="${act}" data-v="-5000">−5k</button>
      <div><b>${EUR.format(val)}</b><small>${sub}</small></div>
      <button class="btn" data-act="${act}" data-v="5000">+5k</button><button class="btn" data-act="${act}" data-v="25000">+25k</button></div>`;
  let body;
  if (clubStep) {
    body = `<h3>Schritt 1: Ablöse mit den ${esc(team.nick)} verhandeln</h3>
      <div class="kvs"><div class="kv"><span>Marktwert (ca.)</span><b>${EUR.format(marketValue(p))}</b></div><div class="kv"><span>Dein Kontostand</span><b class="${t.fin.cash < n.fee ? 'neg' : ''}">${EUR.format(t.fin.cash)}</b></div><div class="kv"><span>Vertrag beim Club bis</span><b>${S.season + p.contract}</b></div>${keyPlayers(team).includes(p) ? '<div class="kv"><span>Rolle</span><b>Leistungsträger</b></div>' : ''}</div>
      <h3>Dein Ablöse-Angebot</h3>${stepper('feeoff', n.fee, Math.round(n.fee / marketValue(p) * 100) + ' % des Marktwerts')}
      ${n.msg ? `<div class="notice ${n.ok ? 'good' : ''}">${esc(n.msg)}</div>` : ''}
      ${n.done ? '<button class="btn primary big" data-act="closemodal">Schließen</button>' : '<button class="btn primary big" data-act="clubsend">Ablöse anbieten</button><button class="btn big" data-act="closemodal">Abbrechen</button>'}`;
  } else {
    body = `${mode === 'tr' ? `<div class="notice good">Ablöse vereinbart: ${EUR.format(p.tneg.agreed)}. Schritt 2: Vertrag mit dem Spieler.</div>` : ''}
      <div class="kvs">
        <div class="kv"><span>Forderung des Beraters</span><b>ca. ${EUR.format(dem)}</b></div>
        <div class="kv"><span>Wunsch-Laufzeit</span><b>${wish} ${wish === 1 ? 'Jahr' : 'Jahre'}</b></div>
        <div class="kv"><span>${sign ? 'Frei im Budget' : 'Frei im Budget nächste Saison'}</span><b class="${room < n.offer ? 'neg' : ''}">${EUR.format(room)}</b></div>
        ${team ? `<div class="kv"><span>Bisheriges Gehalt</span><b>${EUR.format(p.salary)}</b></div>` : ''}
        ${mode === 'find' && p.fee ? `<div class="kv"><span>Ablöse an Heimatclub</span><b>${EUR.format(p.fee)}</b></div>` : ''}
      </div>
      <h3>Dein Angebot pro Saison</h3>${stepper('negoff', n.offer, Math.round(n.offer / dem * 100) + ' % der Forderung')}
      <h3>Laufzeit</h3>
      <div class="seg">${[1, 2, 3, 4, 5].map(y => `<button class="${n.years === y ? 'on' : ''}" data-act="negyears" data-v="${y}">${y} J.</button>`).join('')}</div>
      ${n.msg ? `<div class="notice ${n.ok ? 'good' : ''}">${esc(n.msg)}</div>` : ''}
      ${n.done ? '<button class="btn primary big" data-act="closemodal">Fertig</button>' : `<button class="btn primary big" data-act="negsend">Angebot machen</button><button class="btn big" data-act="closemodal">Abbrechen</button>`}`;
  }
  $('#modal').innerHTML = `<div class="overlay" data-act="closemodal"><div class="sheet" data-stop>
    <div class="sheet-head"><div><h2>${title}</h2><div class="muted">${esc(pname(p))} · ${POS_LABEL[p.pos]} · ${p.age} Jahre${team && !team.players.includes(p) ? '' : ''}</div></div>${estPill(p)}</div>
    ${body}
  </div></div>`;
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
    case 'continue': {
      const st = load();
      if (!st) { toast('Kein Spielstand gefunden – starte eine neue Karriere.'); break; }
      try { S = st; ensureEconomy(S); ui.screen = 'home'; render(); }
      catch (e) { S = null; showError('Der Spielstand konnte nicht geladen werden', e); }
      break;
    }
    case 'newgame': ui.screen = 'new'; ui.newTeam = null; draftLeague = null; render(); break;
    case 'toStart': ui.screen = S ? 'home' : 'start'; render(); break;
    case 'cycles': ui.mgr = $('#mgr').value; ui.cycles = +el.dataset.v; render(); break;
    case 'pickteam': ui.mgr = $('#mgr').value; ui.newTeam = +el.dataset.id; ui.custom = customFromTeam(draftLeague[ui.newTeam]); render(); setTimeout(() => $('.club-ed') && $('.club-ed').scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); break;
    case 'clubcol': ui.mgr = $('#mgr').value; ui.custom.colors[+el.dataset.i] = el.dataset.v; render(); break;
    case 'clubshape': ui.mgr = $('#mgr').value; ui.custom.shape = el.dataset.v; render(); break;
    case 'clubsym': ui.mgr = $('#mgr').value; ui.custom.sym = el.dataset.v; render(); break;
    case 'reroll': ui.mgr = $('#mgr').value; draftLeague = null; ui.newTeam = null; render(); break;
    case 'startgame': {
      if (ui.newTeam == null) { toast('Bitte tippe zuerst einen Verein an.'); $('.team-grid') && $('.team-grid').scrollIntoView({ behavior: 'smooth', block: 'center' }); break; }
      const name = ($('#mgr').value || '').trim() || 'Trainer';
      const why = applyCustom(draftLeague[ui.newTeam], draftLeague);
      if (why) { toast(why); $('#clubName') && $('#clubName').focus(); break; }
      S = newGameState(name, ui.newTeam, ui.cycles, draftLeague);
      ensureEconomy(S);
      draftLeague = null; save(); ui.screen = 'home'; render();
      toast(`Willkommen bei den ${S.teams[S.userTeam].nick}!`);
      break;
    }
    case 'live': startLive(); break;
    case 'quick': quickSim(); break;
    case 'showlast': ui.screen = 'result'; render(); break;
    case 'tohome': ui.screen = 'home'; ui.match = null; render(); window.scrollTo(0, 0); break;
    case 'fintab': ui.finTab = el.dataset.v; render(); window.scrollTo(0, 0); break;
    case 'sponsearch': { const why = sponsorSearch(S, el.dataset.k); if (why) toast(why); save(); render(); break; }
    case 'sponacc': { const why = sponsorAccept(S, el.dataset.k, +el.dataset.i); toast(why || 'Vertrag unterschrieben!'); save(); render(); break; }
    case 'spondec': sponsorDecline(S, el.dataset.k); save(); render(); break;
    case 'build': { const B = BUILDINGS[el.dataset.k]; if (!confirm(`${B.label} für ${EUR.format(buildCost(S, el.dataset.k))} bauen?`)) break; const why = startBuild(S, el.dataset.k); toast(why || 'Baustart!'); save(); render(); break; }
    case 'tbltab': ui.tblTab = el.dataset.v; render(); break;
    case 'trtab': ui.trTab = el.dataset.v; render(); break;
    case 'focus': S.train.focus = el.dataset.v; save(); render(); break;
    case 'intens': S.train.int = el.dataset.v; save(); render(); break;
    case 'star': { const why = toggleStar(S, el.dataset.id); if (why) toast(why); save(); if ($('#modal').innerHTML) playerModal(el.dataset.id); render(); break; }
    case 'upgrade': { const why = upgrade(S, el.dataset.v); toast(why || 'Ausgebaut!'); save(); render(); break; }
    case 'promote': { const { p } = findPlayer(el.dataset.id); const why = canPromote(S, p); if (why) { toast(why); break; } promoteYouth(S, p); save(); $('#modal').innerHTML = ''; render(); toast(`${p.last} ist jetzt Profi`); break; }
    case 'relyouth': { const { p } = findPlayer(el.dataset.id); if (confirm(`${pname(p)} aus dem Nachwuchs entlassen?`)) { releaseYouth(S, p); save(); $('#modal').innerHTML = ''; render(); } break; }
    case 'sqtab': ui.squadTab = el.dataset.v; render(); break;
    case 'faflt': ui.faFilter = el.dataset.v; render(); break;
    case 'gocontracts': ui.screen = 'squad'; ui.squadTab = 'vertraege'; render(); window.scrollTo(0, 0); break;
    case 'ticket': me().fin.ticket = U.clamp(me().fin.ticket + +el.dataset.v, 8, 90); save(); render(); break;
    case 'negopen': {
      const { p } = findPlayer(el.dataset.id), mode = el.dataset.mode || 'ext';
      ui.neg = { id: p.id, mode, years: wishYears(p), offer: Math.round(demandMode(S, p, mode) * 0.9 / 5000) * 5000, fee: mode === 'tr' ? Math.round(marketValue(p) * 0.9 / 5000) * 5000 : 0, msg: '', done: false };
      negModal(); break;
    }
    case 'feeoff': ui.neg.fee = Math.max(0, ui.neg.fee + +el.dataset.v); negModal(); break;
    case 'clubsend': {
      const { p } = findPlayer(ui.neg.id);
      const r = clubOffer(S, p, ui.neg.fee);
      ui.neg.msg = r.msg; ui.neg.ok = r.ok; ui.neg.done = !r.ok && p.tneg && p.tneg.blocked;
      save(); negModal(); break;
    }
    case 'mktab': ui.mkTab = el.dataset.v; render(); break;
    case 'watch': { const { p } = findPlayer(el.dataset.id); if (!canWatch(S, p)) { watchPlayer(S, p); save(); toast(`Ein Scout beobachtet jetzt ${p.last}`); playerModal(p.id); render(); } break; }
    case 'unwatch': stopWatch(S, el.dataset.id); save(); if ($('#modal').innerHTML) playerModal(el.dataset.id); render(); break;
    case 'trip': { const why = startTrip(S, el.dataset.v); if (why) toast(why); else { save(); toast('Die Scouts sind unterwegs'); } render(); break; }
    case 'listtoggle': { const { p } = findPlayer(el.dataset.id); p.listed = !p.listed; save(); playerModal(p.id); render(); toast(p.listed ? `${p.last} steht auf der Transferliste` : `${p.last} ist nicht mehr auf der Transferliste`); break; }
    case 'offacc': { const why = acceptOffer(S, el.dataset.id); if (why) toast(why); else { save(); toast('Transfer abgeschlossen'); } render(); break; }
    case 'offrej': rejectOffer(S, el.dataset.id); save(); render(); break;
    case 'negoff': ui.neg.offer = Math.max(30000, ui.neg.offer + +el.dataset.v); negModal(); break;
    case 'negyears': ui.neg.years = +el.dataset.v; negModal(); break;
    case 'negsend': {
      const { p } = findPlayer(ui.neg.id);
      const r = makeOffer(S, p, ui.neg.offer, ui.neg.years, ui.neg.mode);
      ui.neg.msg = r.msg; ui.neg.ok = r.ok; ui.neg.done = !!r.done || (p.neg && p.neg.blocked);
      if (r.done && ui.neg.mode !== 'ext' && !validLineup(me())) repairLineup(me());
      save(); negModal(); if (ui.screen !== 'match') { const m = $('#modal').innerHTML; render(); $('#modal').innerHTML = m; }
      break;
    }
    case 'release': {
      const { p } = findPlayer(el.dataset.id), t = me();
      const why = canRelease(t, p);
      if (why) { toast(why); break; }
      if (confirm(`${pname(p)} wirklich entlassen? Die Abfindung kostet ${EUR.format(severanceFor(S, p))}.`)) {
        releasePlayer(S, p); save(); $('#modal').innerHTML = ''; render(); toast(`${p.last} wurde entlassen`);
      }
      break;
    }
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
    case 'export': exportSave(); break;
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

document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.in && ui.custom) clubInput(e.target); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.act === 'mai' && ui.match) { ui.match.s[ui.match.user].ai = el.checked; updateMatch(); }
  if (el.dataset.act === 'import' && el.files[0]) {
    el.files[0].text().then(txt => {
      try {
        const d = JSON.parse(txt);
        if (!d.teams || !d.schedule) throw new Error();
        S = d; ensureEconomy(S); save(); $('#modal').innerHTML = ''; ui.screen = 'home'; render(); toast('Spielstand geladen');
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
(function boot() {
  const bad = filesMismatch();
  if (bad.length) {
    // gemischte alte/neue Dateien: einmal automatisch alles frisch laden
    if (!sessionStorage.getItem('ehm_reloaded')) { sessionStorage.setItem('ehm_reloaded', '1'); clearCachesAndReload(); return; }
    showError('Alte Programmdateien im Zwischenspeicher', 'Nicht aktuell: ' + bad.join(', '));
    return;
  }
  sessionStorage.removeItem('ehm_reloaded');
  S = load();
  ui.screen = 'start';
  render();
})();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
