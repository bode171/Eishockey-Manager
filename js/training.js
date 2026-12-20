'use strict';
/* Training, Spielerentwicklung und Nachwuchs */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.training = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

const FOCUS = {
  bal: { label: 'Ausgewogen', desc: 'Alle Bereiche gleichmäßig.', w: { sch: 1, pas: 1, sko: 1, def: 1, phy: 1 } },
  off: { label: 'Offensive', desc: 'Schuss und Passspiel – mehr Tore.', w: { sch: 2.2, pas: 1.8, sko: 0.6, def: 0.2, phy: 0.2 } },
  def: { label: 'Defensive', desc: 'Stellungsspiel und Zweikämpfe – weniger Gegentore.', w: { sch: 0.2, pas: 0.6, sko: 0.8, def: 2.2, phy: 1.2 } },
  skate: { label: 'Skating & Kondition', desc: 'Tempo und Physis – die Reihen halten länger durch.', w: { sch: 0.4, pas: 0.6, sko: 2.4, def: 0.4, phy: 1.2 } },
  gk: { label: 'Torhüter', desc: 'Torhüter entwickeln sich deutlich schneller, Feldspieler etwas langsamer.', w: { sch: 1, pas: 1, sko: 1, def: 1, phy: 1 } },
};
const INTENS = {
  light: { label: 'Locker', prog: 0.6, target: 90, desc: 'Wenig Fortschritt, dafür frische Spieler.' },
  normal: { label: 'Normal', prog: 1, target: 65, desc: 'Ausgewogen zwischen Fortschritt und Frische.' },
  hard: { label: 'Hart', prog: 1.5, target: 30, desc: 'Schnelle Entwicklung, aber müde Beine am Spieltag.' },
};
const FAC_COST = [0, 0, 250000, 400000, 600000, 900000];  // Ausbau auf Stufe n
const YTH_COST = [0, 0, 200000, 350000, 550000, 800000];
const MAX_STARS = 3;

function ensureTraining(S) {
  if (!S.train) S.train = { focus: 'bal', int: 'normal', fresh: 65, stars: [], fac: 2, ylvl: 2 };
  if (!S.youth) {
    S.youth = [];
    for (let i = 0; i < 8; i++) S.youth.push(genAcademy(S, U.int(15, 18)));
  }
  fixOvr0(S);
}
function fixOvr0(S) { S.teams.forEach(t => t.players.forEach(p => { if (p.ovr0 == null) p.ovr0 = p.ovr; })); }

/* Form am Spieltag: Frische der Mannschaft (nur dein Team, andere Teams neutral) */
function teamForm(S, id) { return id === S.userTeam ? 0.95 + 0.08 * S.train.fresh / 100 : 1; }
function matchOpts(S, h, a, po) { return { playoff: po, form: [teamForm(S, h), teamForm(S, a)] }; }

/* ---------- Entwicklung ---------- */
function ageFactor(age) { return age <= 17 ? 1.15 : age <= 20 ? 1 : age <= 23 ? 0.75 : age <= 26 ? 0.5 : age <= 29 ? 0.2 : 0; }
function devGain(S, p, ctx) {
  const gap = U.clamp((p.pot - p.ovr) / 10, 0, 1.5);
  return 0.08 * ageFactor(p.age) * gap * ctx.prog * ctx.fac * (ctx.play ? 1.15 : 0.85) * (ctx.star ? 1.5 : 1) * gameFactor(S);
}
function applyGain(p, gain, focus) {
  if (gain <= 0) return;
  p.xp = p.xp || {};
  let w;
  if (p.pos === 'G') { gain *= focus === 'gk' ? 1.6 : 1; w = { ref: 1, stg: 1 }; }
  else { if (focus === 'gk') gain *= 0.75; w = FOCUS[focus].w; }
  const sum = Object.values(w).reduce((a, b) => a + b, 0), n = Object.keys(w).length;
  for (const k in w) {
    p.xp[k] = (p.xp[k] || 0) + gain * w[k] * n / sum * (0.8 + Math.random() * 0.4);
    while (p.xp[k] >= 1) { p.xp[k] -= 1; if (p.a[k] < 96) p.a[k]++; }
  }
  p.ovr = ovrOf(p);
}
const facFactor = lvl => 0.8 + 0.1 * lvl;

function trainingDay(S) {
  const tr = S.train;
  const I = INTENS[tr.int];
  tr.fresh = Math.round(U.clamp(tr.fresh + (I.target - tr.fresh) * 0.25, 0, 100));
  for (const t of S.teams) {
    const user = t.id === S.userTeam;
    const dressed = new Set(lineupIds(t));
    const focus = user ? tr.focus : 'bal';
    const ctx = { prog: user ? I.prog : 1, fac: facFactor(user ? tr.fac : 2) };
    for (const p of t.players) {
      applyGain(p, devGain(S, p, { ...ctx, play: dressed.has(p.id), star: user && tr.stars.includes(p.id) }), focus);
    }
  }
  const yctx = { prog: I.prog, fac: facFactor(tr.ylvl), play: true };
  S.youth.forEach(p => applyGain(p, devGain(S, p, yctx), tr.focus === 'gk' ? 'gk' : 'bal'));
  // hartes Training: mehr Verletzungsgefahr
  const risk = { light: 0, normal: 0.012, hard: 0.05 }[tr.int];
  if (Math.random() < risk) {
    const ut = S.teams[S.userTeam];
    const p = U.pick(ut.players.filter(x => !x.inj));
    if (p) { const r = rollInjury(); p.inj = { type: r.type + ' (Training)', days: Math.min(r.days, 5) }; }
  }
  // Unterhalt für Trainingszentrum und Nachwuchs
  const t = S.teams[S.userTeam];
  const upkeep = Math.round((50000 * tr.fac + 40000 * tr.ylvl) / S.schedule.length);
  t.fin.cash -= upkeep; t.fin.cur.exp.training = (t.fin.cur.exp.training || 0) + upkeep;
}

function toggleStar(S, id) {
  const st = S.train.stars;
  if (st.includes(id)) { S.train.stars = st.filter(x => x !== id); return null; }
  if (st.length >= MAX_STARS) return `Höchstens ${MAX_STARS} Förderspieler gleichzeitig.`;
  st.push(id); return null;
}

function upgrade(S, kind) {
  const tr = S.train, t = S.teams[S.userTeam];
  const lvl = kind === 'fac' ? tr.fac : tr.ylvl;
  if (lvl >= 5) return 'Schon auf der höchsten Stufe.';
  const cost = (kind === 'fac' ? FAC_COST : YTH_COST)[lvl + 1];
  if (t.fin.cash < cost) return `Dafür fehlt das Geld (${fmtE(cost)}).`;
  t.fin.cash -= cost; t.fin.cur.exp.training = (t.fin.cur.exp.training || 0) + cost;
  if (kind === 'fac') tr.fac++; else tr.ylvl++;
  S.news.unshift({ s: S.season, text: `${kind === 'fac' ? 'Trainingszentrum' : 'Nachwuchsleistungszentrum'} auf Stufe ${lvl + 1} ausgebaut (${fmtE(cost)}).` });
  return null;
}

/* ---------- Nachwuchs ---------- */
function genAcademy(S, age) {
  const lvl = S.train ? S.train.ylvl : 2;
  const pos = U.wpick(['C', 'LW', 'RW', 'D', 'G'], x => ({ C: 2, LW: 2, RW: 2, D: 3, G: 1 })[x]);
  const p = genPlayer(pos, U.int(36, 46) + lvl * 2 + (age - 15) * 4, -12, allNames(S), 'DE');
  p.age = age;
  const gem = Math.random() < 0.04 + lvl * 0.02;
  p.pot = U.clamp(gem ? U.int(80, 90) : U.int(58, 72) + lvl * 2, p.ovr + 5, 92);
  p.perr = Math.round(U.gauss() * 100) / 100;
  p.salary = 0; p.contract = 0; p.num = 0;
  p.ovr0 = p.ovr;
  return p;
}
/* Talent-Einschätzung: wird mit dem Alter genauer */
function potRange(p) {
  const w = Math.max(1, Math.round((20 - p.age) * 2));
  const mid = Math.round(p.pot + (p.perr || 0) * w * 0.7);
  return [mid - w, mid + w];
}
function canPromote(S, p) {
  const t = S.teams[S.userTeam];
  if (p.age < 17) return 'Erst ab 17 Jahren.';
  if (t.players.length >= ROSTER_MAX) return 'Der Profikader ist voll.';
  return null;
}
function promoteYouth(S, p, silent) {
  const t = S.teams[S.userTeam];
  S.youth.splice(S.youth.indexOf(p), 1);
  p.salary = Math.max(30000, round5k(salaryFor(p) * 0.6));
  p.contract = 3;
  p.num = pickNum(p.pos, new Set(t.players.map(x => x.num)));
  p.ovr0 = p.ovr;
  t.players.push(p);
  S.kn[p.id] = 100;
  if (!silent) S.news.unshift({ s: S.season, text: `${p.first} ${p.last} (${p.age}) rückt aus dem Nachwuchs in den Profikader auf.` });
}
function releaseYouth(S, p) { S.youth.splice(S.youth.indexOf(p), 1); }

/* Saisonwechsel: altern, zu Alte gehen, neuer Jahrgang */
function youthSeasonEnd(S, news) {
  S.youth.forEach(p => { p.age++; p.st = emptyStats(); if (p.pos === 'G') p.gst = emptyGStats(); });
  const old = S.youth.filter(p => p.age >= 20);
  if (old.length) news.push(`Zu alt für den Nachwuchs, verlassen den Verein: ${old.map(p => `${p.first} ${p.last}`).join(', ')}.`);
  old.forEach(p => { releaseYouth(S, p); if (p.ovr >= 52) { p.contract = 0; S.fa.push(p); } });
  const n = U.int(3, 5) + (S.train.ylvl >= 4 ? 1 : 0);
  const fresh = Array.from({ length: n }, () => genAcademy(S, U.int(15, 16)));
  S.youth.push(...fresh);
  const best = fresh.reduce((a, b) => potRange(b)[1] > potRange(a)[1] ? b : a);
  news.push(`Neuer Nachwuchsjahrgang: ${n} Spieler. Größtes Talent: ${best.first} ${best.last} (${best.pos}, ${best.age} J.).`);
  S.train.stars = S.train.stars.filter(id => S.teams[S.userTeam].players.some(p => p.id === id));
}

/* ---------- Verletzungen: Heilung und Aufstellungen ---------- */
function injuryDay(S) {
  const ut = S.teams[S.userTeam];
  const msgs = [];   // erst Verletzung, dann Folgen für die Aufstellung
  for (const t of S.teams) for (const p of t.players) {
    if (!p.inj) continue;
    if (!p.inj.seen) {
      p.inj.seen = true;
      if (t === ut) msgs.push({ s: S.season, text: `🩹 ${p.first} ${p.last} ist verletzt (${p.inj.type}) und fällt ${p.inj.days === 1 ? 'ein Spiel' : `etwa ${p.inj.days} Spiele`} aus.` });
      continue;
    }
    if (--p.inj.days <= 0) {
      delete p.inj;
      if (t === ut) msgs.push({ s: S.season, text: `✅ ${p.first} ${p.last} ist wieder fit${lineupIds(t).includes(p.id) ? '' : ' – du kannst ihn wieder aufstellen'}.` });
    }
  }
  S.fa.forEach(p => { if (p.inj && --p.inj.days <= 0) delete p.inj; });
  S.teams.forEach(t => { if (t !== ut) autoLineup(t); });
  const ch = repairLineup(ut);
  if (ch.length && ch[0].auto) msgs.push({ s: S.season, text: 'Deine Aufstellung wurde wegen Verletzungen automatisch neu erstellt.' });
  else ch.forEach(c => msgs.push({ s: S.season, text: `Aufstellung angepasst: ${c.in.first} ${c.in.last} ersetzt ${c.out ? c.out.first + ' ' + c.out.last : 'eine Lücke'}${c.out && !c.out.inj ? ' (Import-Limit)' : ''}.` }));
  const hurt = lineupIds(ut).filter(id => { const p = ut.players.find(q => q.id === id); return p && p.inj; }).length;
  if (hurt) msgs.push({ s: S.season, text: `⚠ Zu wenige gesunde Spieler: ${hurt} verletzte ${hurt === 1 ? 'Spieler muss' : 'Spieler müssen'} angeschlagen spielen. Hol Verstärkung (Kader → Markt → Vereinslos).` });
  S.news.unshift(...msgs);
  S.news = S.news.slice(0, 30);
}
