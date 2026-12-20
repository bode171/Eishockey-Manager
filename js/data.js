'use strict';
/* Daten: Vereine, Spieler-Generator, Aufstellung, Spielplan */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.data = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

const U = {
  int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  pick: arr => arr[Math.floor(Math.random() * arr.length)],
  gauss() {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  },
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  wpick(items, w) {
    const ws = items.map(w);
    let x = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) { x -= ws[i]; if (x <= 0) return items[i]; }
    return items[items.length - 1];
  },
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },
  uid: () => Math.random().toString(36).slice(2, 10),
};

const NAMES = {
  DE: {
    f: ['Lukas','Jonas','Leon','Felix','Maximilian','Tim','Niklas','Moritz','Paul','Jan','Tobias','Marco','Dominik','Florian','Sebastian','Fabian','Kai','Philipp','Simon','Julian','Matthias','Daniel','Stefan','Marcel','Patrick','Dennis','Yannik','Luca','Ben','Elias','Nico','Robin','Sven','Kevin','Andreas','Benedikt','Lennart','Malte','Henrik','Timo','Jannis','Korbinian','Vincent','Bastian'],
    l: ['Bauer','Fischer','Weber','Wagner','Becker','Hoffmann','Schäfer','Koch','Richter','Klein','Wolf','Schröder','Neumann','Schwarz','Zimmermann','Braun','Krüger','Hartmann','Lange','Schmitt','Werner','Krause','Meier','Lehmann','Köhler','Herrmann','Walter','König','Mayer','Huber','Kaiser','Fuchs','Peters','Scholz','Möller','Weiß','Jung','Hahn','Vogel','Friedrich','Keller','Günther','Berger','Winkler','Roth','Beck','Lorenz','Baumann','Franke','Albrecht','Ludwig','Winter','Kraus','Böhm','Schuster','Graf','Brandt','Haas','Sommer','Seidel','Heinrich','Engel','Pohl','Horn','Busch','Ziegler','Kuhn','Bergmann','Pfeiffer','Voigt','Sauer','Arnold','Dietrich','Schulte','Stein','Ernst','Kramer','Jäger','Sturm','Brunner','Lindner','Rieger','Gruber','Wimmer','Eder','Hofer','Reiter','Lechner']
  },
  NA: {
    f: ['Tyler','Ryan','Connor','Brett','Jake','Cody','Kyle','Brandon','Dylan','Mitch','Evan','Logan','Cole','Hunter','Nolan','Matt','Derek','Trevor','Shane','Brady','Garrett','Austin','Jordan','Chase','Zach','Riley','Owen','Carter','Liam','Mason'],
    l: ['McAllister','Thompson','Robertson','Campbell','MacLeod','Henderson','Fraser','Gallagher','Sullivan','Brennan','Murphy','Harrison','Dawson','Fletcher','Parker','Mitchell','Holloway','Bennett','Walsh','Reid','Morrison','Doyle','Pritchard','Cassidy','Turner','Hayes','Bishop','Dunn','Keating','Monroe','Bradley','Lambert','Fortier','Tremblay','Gagnon','Bouchard','Pelletier','Lavoie','Gauthier','Ostrowski','Kowalczyk','Marchetti']
  },
  SE: {
    f: ['Erik','Oskar','Gustav','Viktor','Linus','Anton','Emil','Albin','Hugo','Isak','Johan','Rasmus','Filip','Axel'],
    l: ['Lindqvist','Bergström','Holmberg','Sjöberg','Nyström','Åberg','Lundgren','Hedlund','Söderberg','Wallin','Engström','Dahlgren','Fransson','Ekdahl','Rosén']
  },
  FI: {
    f: ['Aleksi','Joonas','Mikko','Juuso','Eetu','Ville','Lauri','Otto','Santeri','Niko','Arttu','Valtteri'],
    l: ['Virtanen','Mäkinen','Nieminen','Heikkinen','Koskinen','Lehtonen','Salminen','Hämäläinen','Kallio','Lahtinen','Järvinen','Mattila','Kettunen','Huttunen','Laaksonen']
  },
  CZ: {
    f: ['Tomáš','Jakub','Ondřej','Martin','Lukáš','Petr','Filip','Radek','Michal','Vojtěch','Adam'],
    l: ['Novák','Svoboda','Dvořák','Černý','Procházka','Kučera','Veselý','Horák','Němec','Pokorný','Pospíšil','Hájek','Král','Zeman']
  },
  SK: {
    f: ['Marek','Peter','Juraj','Matúš','Samuel','Tomáš','Martin','Dávid'],
    l: ['Horváth','Kováč','Varga','Tóth','Baláž','Šimko','Lukáč','Molnár']
  },
  LV: {
    f: ['Jānis','Kārlis','Rihards','Artūrs','Edgars','Roberts'],
    l: ['Ozols','Bērziņš','Kalniņš','Liepiņš','Krūmiņš','Zariņš']
  },
  DN: {
    f: ['Mads','Frederik','Magnus','Sondre','Mathias','Kasper','Henrik'],
    l: ['Jensen','Nielsen','Hansen','Larsen','Olsen','Johansen','Dahl','Thorsen']
  },
  CH: {
    f: ['Noah','Luca','Gian','Reto','Andrin','Nino','Fabio','Dario'],
    l: ['Gerber','Steiner','Bühler','Moser','Keller','Frei','Baumgartner','Zürcher']
  },
};
const NAT_POOL = { DE: 'DE', AT: 'DE', CA: 'NA', US: 'NA', SE: 'SE', FI: 'FI', CZ: 'CZ', SK: 'SK', LV: 'LV', DK: 'DN', NO: 'DN', CH: 'CH' };
const IMPORT_NATS = [['CA', 30], ['US', 15], ['SE', 12], ['FI', 12], ['CZ', 10], ['SK', 5], ['LV', 4], ['DK', 4], ['NO', 3], ['AT', 3], ['CH', 2]];

const TEAM_DEFS = [
  { city: 'Nordhafen', nick: 'Mariners', short: 'NHM', colors: ['#12305c', '#f2b632'], arena: 'Hafenarena' },
  { city: 'Eisenberg', nick: 'Wolves', short: 'EIW', colors: ['#3a3f47', '#d9dde3'], arena: 'Wolfsbau' },
  { city: 'Rheinau', nick: 'Thunder', short: 'RHT', colors: ['#5b2a86', '#ffd23f'], arena: 'Donnerhalle' },
  { city: 'Talheim', nick: 'Lynx', short: 'TAL', colors: ['#0f6b4f', '#f4f1de'], arena: 'Talheimer Eisstadion' },
  { city: 'Steinbrück', nick: 'Rams', short: 'STR', colors: ['#8c1c13', '#f1e9da'], arena: 'Steinbrück-Arena' },
  { city: 'Falkenau', nick: 'Hawks', short: 'FAH', colors: ['#c8102e', '#111111'], arena: 'Falkenhorst' },
  { city: 'Bergstadt', nick: 'Miners', short: 'BGM', colors: ['#1d1d1d', '#e87722'], arena: 'Grubenhalle' },
  { city: 'Seewald', nick: 'Pikes', short: 'SWP', colors: ['#0077b6', '#caf0f8'], arena: 'Seewaldarena' },
  { city: 'Hochfeld', nick: 'Stallions', short: 'HOS', colors: ['#6b4226', '#f6d55c'], arena: 'Hochfeld Dome' },
  { city: 'Weidenburg', nick: 'Ravens', short: 'WBR', colors: ['#14213d', '#9aa5b1'], arena: 'Rabennest' },
  { city: 'Kaltenbach', nick: 'Comets', short: 'KCO', colors: ['#00a6a6', '#0b132b'], arena: 'Kometenhalle' },
  { city: 'Moorbach', nick: 'Vipers', short: 'MBV', colors: ['#2d6a4f', '#b7e4c7'], arena: 'Schlangengrube' },
  { city: 'Lichtental', nick: 'Phantoms', short: 'LTP', colors: ['#e5e5e5', '#7b2cbf'], arena: 'Lichtental-Forum' },
  { city: 'Ostwall', nick: 'Bulldogs', short: 'OWB', colors: ['#b5179e', '#f8f9fa'], arena: 'Ostwall-Arena' },
];

const F_PROFILES = [
  { role: 'Torjäger', sch: 7, pas: -1, sko: 1, def: -5, phy: -2 },
  { role: 'Spielmacher', sch: -1, pas: 7, sko: 2, def: -3, phy: -4 },
  { role: 'Power Forward', sch: 3, pas: -2, sko: -3, def: 0, phy: 7 },
  { role: 'Zwei-Wege-Stürmer', sch: -2, pas: 0, sko: 0, def: 7, phy: 2 },
  { role: 'Flitzer', sch: 1, pas: 1, sko: 7, def: -3, phy: -5 },
];
const D_PROFILES = [
  { role: 'Offensivverteidiger', sch: 3, pas: 5, sko: 4, def: -4, phy: -3 },
  { role: 'Defensivverteidiger', sch: -5, pas: -2, sko: -1, def: 6, phy: 5 },
  { role: 'Allrounder', sch: 0, pas: 1, sko: 1, def: 1, phy: 0 },
];
const G_PROFILES = [
  { role: 'Reflex-Torhüter', ref: 4, stg: -3 },
  { role: 'Positionstorhüter', ref: -3, stg: 4 },
  { role: 'Allrounder', ref: 0, stg: 0 },
];

const POS_LABEL = { C: 'Center', LW: 'Linksaußen', RW: 'Rechtsaußen', D: 'Verteidiger', G: 'Torhüter' };
const ATTR_LABEL = { sch: 'Schuss', pas: 'Passen', sko: 'Skating', def: 'Defensive', phy: 'Physis', ref: 'Reflexe', stg: 'Stellungsspiel' };

function ovrOf(p) {
  const a = p.a;
  if (p.pos === 'G') return Math.round(a.ref * 0.55 + a.stg * 0.45);
  if (p.pos === 'D') return Math.round(a.def * 0.35 + a.sko * 0.2 + a.pas * 0.2 + a.phy * 0.15 + a.sch * 0.1);
  return Math.round(a.sch * 0.3 + a.pas * 0.25 + a.sko * 0.25 + a.def * 0.1 + a.phy * 0.1);
}

function salaryFor(p) {
  const base = 35000 + Math.pow(Math.max(0, p.ovr - 45), 2) * 300;
  const imp = p.nat !== 'DE' ? 1.15 : 1;
  const ageF = p.age <= 21 ? 0.6 : 1;
  return Math.round(base * imp * ageF / 5000) * 5000;
}

function emptyStats() { return { gp: 0, g: 0, a: 0, pim: 0, pm: 0, sog: 0 }; }
function emptyGStats() { return { gp: 0, sa: 0, ga: 0, w: 0, so: 0 }; }

function genPlayer(pos, target, off, usedNames, forceNat) {
  target = U.clamp(Math.round(target), 35, 90);
  const imp = Math.random() < (off >= 4 ? 0.55 : off >= -2 ? 0.28 : 0.07);
  const nat = forceNat || (imp ? U.wpick(IMPORT_NATS, x => x[1])[0] : 'DE');
  const pool = NAMES[NAT_POOL[nat]];
  let first, last, tries = 0;
  do { first = U.pick(pool.f); last = U.pick(pool.l); tries++; } while (usedNames.has(first + last) && tries < 30);
  usedNames.add(first + last);
  const age = U.clamp(Math.round(27 + U.gauss() * 4 - (off <= -9 ? 5 : 0)), 18, 37);
  let a, prof;
  if (pos === 'G') {
    prof = U.pick(G_PROFILES);
    a = { ref: target + prof.ref + U.gauss() * 2.5, stg: target + prof.stg + U.gauss() * 2.5 };
  } else {
    prof = U.pick(pos === 'D' ? D_PROFILES : F_PROFILES);
    a = {};
    for (const k of ['sch', 'pas', 'sko', 'def', 'phy']) a[k] = target + (prof[k] || 0) + U.gauss() * 3.5;
  }
  const p = { id: U.uid(), first, last, nat, age, pos, role: prof.role, a, num: 0 };
  p.shoots = pos === 'G' ? (Math.random() < 0.85 ? 'L' : 'R') : pos === 'RW' ? (Math.random() < 0.55 ? 'R' : 'L') : (Math.random() < 0.62 ? 'L' : 'R');
  const d = target - ovrOf(p);
  for (const k in a) a[k] = U.clamp(Math.round(a[k] + d), 25, 96);
  p.ovr = ovrOf(p);
  p.pot = U.clamp(age <= 21 ? p.ovr + U.int(4, 16) : age <= 24 ? p.ovr + U.int(1, 8) : p.ovr, 1, 95);
  p.salary = salaryFor(p);
  p.contract = U.int(1, 4);
  p.st = emptyStats();
  if (pos === 'G') p.gst = emptyGStats();
  return p;
}

function pickNum(pos, used) {
  const gNums = [1, 30, 31, 33, 35, 29, 32, 39, 40, 70, 72, 80];
  let n;
  if (pos === 'G') n = gNums.find(x => !used.has(x));
  else { do { n = U.int(2, 98); } while (used.has(n) || gNums.slice(0, 5).includes(n)); }
  used.add(n);
  return n;
}

function genTeam(def, id, q, usedNames) {
  const t = {
    id, city: def.city, nick: def.nick, name: def.city + ' ' + def.nick, short: def.short,
    colors: def.colors, arena: def.arena, tactic: 'bal', usage: 'normal', players: [], lineup: null,
  };
  const usedNums = new Set();
  const add = (pos, off) => {
    const p = genPlayer(pos, q + off + U.gauss() * 2.5, off, usedNames);
    p.num = pickNum(pos, usedNums);
    t.players.push(p);
  };
  [6, 2, -2, -6].forEach(o => add('C', o));
  [6, 2, -2, -6, -10].forEach(o => { add('LW', o); add('RW', o); });
  [6, 4, 1, -1, -4, -6, -9, -12].forEach(o => add('D', o));
  [4, -4, -12].forEach(o => add('G', o));
  t.budget = Math.round(t.players.reduce((s, p) => s + p.salary, 0) * U.int(108, 125) / 100 / 10000) * 10000;
  autoLineup(t);
  return t;
}

/* ---------- Aufstellung ---------- */
const F_SLOTS = ['LW', 'C', 'RW'];

function slotFactor(p, slot) {
  if (!p) return 0;
  if (p.pos === 'G') return slot === 'G' ? 1 : 0.3;
  if (slot === 'D') return p.pos === 'D' ? 1 : 0.75;
  if (p.pos === 'D') return 0.8;
  if (p.pos === slot) return 1;
  if (slot === 'C') return 0.93;
  return 0.97;
}

const IMPORT_MAX = 9;                       // höchstens 9 Importspieler pro Spielbericht
const isImport = p => p.nat !== 'DE';
const groupOfP = p => p.pos === 'G' ? 'G' : p.pos === 'D' ? 'D' : 'F';

function autoLineup(t) {
  const need = { F: 12, D: 6, G: 2 }, chosen = { F: [], D: [], G: [] }, used = new Set();
  let imp = 0;
  const pool = [...t.players].sort((a, b) => (b.pos === 'G') - (a.pos === 'G') || b.ovr - a.ovr); // Torhüter zuerst
  const take = (p, g) => { chosen[g].push(p); used.add(p.id); if (isImport(p)) imp++; };
  const passes = [p => !p.inj && (!isImport(p) || imp < IMPORT_MAX), p => !p.inj, () => true];
  for (const ok of passes) {
    for (const p of pool) { const g = groupOfP(p); if (!used.has(p.id) && ok(p) && chosen[g].length < need[g]) take(p, g); }
    for (const p of pool) {   // zur Not Stürmer in der Abwehr und umgekehrt
      if (used.has(p.id) || p.pos === 'G' || !ok(p)) continue;
      const g = chosen.F.length < 12 ? 'F' : chosen.D.length < 6 ? 'D' : null;
      if (g) take(p, g);
    }
  }
  const fw = chosen.F.sort((a, b) => b.ovr - a.ovr), fu = new Set();
  const best = pos => { const p = fw.find(x => !fu.has(x.id) && x.pos === pos) || fw.find(x => !fu.has(x.id)); fu.add(p.id); return p; };
  const F = [];
  for (let i = 0; i < 4; i++) { const c = best('C'), lw = best('LW'), rw = best('RW'); F.push([lw.id, c.id, rw.id]); }
  const ds = chosen.D.sort((a, b) => b.ovr - a.ovr), D = [];
  for (let i = 0; i < 3; i++) {
    let pair = [ds[i * 2], ds[i * 2 + 1]];
    if (pair[0].shoots === 'R' && pair[1].shoots === 'L') pair = [pair[1], pair[0]];
    D.push(pair.map(p => p.id));
  }
  const gs = chosen.G.sort((a, b) => !!a.inj - !!b.inj || b.ovr - a.ovr);
  t.lineup = { F, D, G: [gs[0].id, gs[1].id] };
}

function importsInLineup(t) {
  const map = new Map(t.players.map(p => [p.id, p]));
  return lineupIds(t).filter(id => map.get(id) && isImport(map.get(id))).length;
}

/* Fehlende/verletzte Spieler ersetzen und Import-Limit einhalten, ohne die Aufstellung umzuwerfen */
function repairLineup(t) {
  if (!t.lineup) { autoLineup(t); return []; }
  const map = new Map(t.players.map(p => [p.id, p]));
  const inL = new Set(lineupIds(t)), changes = [];
  const slots = [];
  t.lineup.F.forEach(l => l.forEach((_, k) => slots.push([l, k, 'F', F_SLOTS[k]])));
  t.lineup.D.forEach(l => l.forEach((_, k) => slots.push([l, k, 'D', 'D'])));
  t.lineup.G.forEach((_, k) => slots.push([t.lineup.G, k, 'G', 'G']));
  const imports = () => [...inL].filter(id => map.get(id) && isImport(map.get(id))).length;
  const replace = (arr, k, g, needDE, kind) => {
    const free = p => !inL.has(p.id) && !p.inj && (!needDE || !isImport(p));
    const val = p => p.ovr * slotFactor(p, kind);   // passende Position bevorzugen
    const c = t.players.filter(p => free(p) && groupOfP(p) === g).sort((a, b) => val(b) - val(a))[0]
      || (g !== 'G' && t.players.filter(p => free(p) && p.pos !== 'G').sort((a, b) => val(b) - val(a))[0]);
    if (!c) return false;
    const old = map.get(arr[k]);
    inL.delete(arr[k]); arr[k] = c.id; inL.add(c.id);
    changes.push({ out: old, in: c });
    return true;
  };
  for (const [arr, k, g, kind] of slots) {
    const p = map.get(arr[k]);
    if (p && !p.inj) continue;
    const after = imports() - (p && isImport(p) ? 1 : 0);
    if (!replace(arr, k, g, after >= IMPORT_MAX, kind)) { autoLineup(t); return [{ auto: true }]; }
  }
  while (imports() > IMPORT_MAX) {
    const cand = slots.filter(([arr, k]) => isImport(map.get(arr[k]))).sort((a, b) => (a[2] === 'G') - (b[2] === 'G') || map.get(a[0][a[1]]).ovr - map.get(b[0][b[1]]).ovr);
    if (!cand.some(([arr, k, g, kind]) => replace(arr, k, g, true, kind))) { autoLineup(t); return [{ auto: true }]; }
  }
  return changes;
}

function lineupIds(t) {
  const L = t.lineup;
  return [...L.F.flat(), ...L.D.flat(), ...L.G];
}

function validLineup(t) {
  if (!t.lineup) return false;
  const ids = lineupIds(t);
  if (ids.length !== 20 || new Set(ids).size !== 20) return false;
  const map = new Map(t.players.map(p => [p.id, p]));
  if (!ids.every(id => map.has(id))) return false;
  return t.lineup.G.every(id => map.get(id).pos === 'G') &&
    [...t.lineup.F.flat(), ...t.lineup.D.flat()].every(id => map.get(id).pos !== 'G') &&
    ids.every(id => !map.get(id).inj) && importsInLineup(t) <= IMPORT_MAX;
}

function teamRating(t) {
  const map = new Map(t.players.map(p => [p.id, p]));
  const L = t.lineup;
  const fw = L.F.flat().map(id => map.get(id).ovr);
  const d = L.D.flat().map(id => map.get(id).ovr);
  const g = map.get(L.G[0]).ovr;
  const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  return Math.round(avg(fw) * 0.45 + avg(d) * 0.3 + g * 0.25);
}

/* ---------- Spielplan ---------- */
function makeSchedule(n, cycles) {
  let arr = [...Array(n).keys()];
  U.shuffle(arr);
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      games.push(flip ? [b, a] : [a, b]);
    }
    rounds.push(games);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  const sched = [];
  for (let c = 0; c < cycles; c++) {
    const order = U.shuffle([...rounds.keys()]);
    for (const ri of order) sched.push(rounds[ri].map(([h, a]) => c % 2 ? { h: a, a: h, r: null } : { h, a, r: null }));
  }
  return sched;
}

function seasonStart(year) {
  const d = new Date(year, 8, 15);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return d;
}
function matchDate(year, day) {
  const d = seasonStart(year);
  d.setDate(d.getDate() + Math.floor(day / 2) * 7 + (day % 2) * 2);
  return d;
}

function newGameState(manager, teamIdx, cycles, teams) {
  return {
    v: 3, manager, userTeam: teamIdx, season: 2026, day: 0, cycles,
    schedule: makeSchedule(teams.length, cycles), teams, last: null, news: [], fa: null,
  };
}

function genLeague() {
  const qs = U.shuffle([73, 72, 71, 70, 70, 69, 68, 68, 67, 66, 66, 65, 64, 63]);
  const usedNames = new Set();
  return TEAM_DEFS.map((d, i) => { const t = genTeam(d, i, qs[i], usedNames); initFinance(t, qs[i]); return t; });
}

/* ---------- Neue Saison ---------- */
function startNewSeason(S) {
  ensureEconomy(S);
  clubSeasonEnd(S);
  financeSeasonEnd(S);
  transfersSeasonEnd(S);
  const news = contractsRollover(S);
  const develop = p => {
    p.age++;
    let delta;
    if (p.age <= 26) delta = 0;            // junge Spieler entwickeln sich im Training während der Saison
    else if (p.age <= 28) delta = U.int(-1, 1);
    else if (p.age <= 31) delta = U.int(-1, 0);
    else delta = U.int(-3, 0);
    for (const k in p.a) p.a[k] = U.clamp(p.a[k] + delta, 25, 96);
    p.ovr = ovrOf(p);
    if (p.pot < p.ovr) p.pot = p.ovr;
    p.st = emptyStats();
    if (p.pos === 'G') p.gst = emptyGStats();
    delete p.pst; delete p.pgst;
  };
  S.teams.forEach(t => t.players.forEach(develop));
  S.fa.forEach(develop);
  youthSeasonEnd(S, news);
  fillRosters(S, news);
  refreshFreeAgents(S);
  S.teams.forEach(t => t.players.forEach(p => delete p.inj));   // über den Sommer heilt alles aus
  S.fa.forEach(p => delete p.inj);
  for (const t of S.teams) if (t.id !== S.userTeam || !validLineup(t)) autoLineup(t);
  S.teams.forEach(t => t.players.forEach(p => p.ovr0 = p.ovr));
  S.season++;
  S.day = 0;
  S.schedule = makeSchedule(S.teams.length, S.cycles);
  S.last = null;
  S.po = null;
  news.forEach(text => S.news.unshift({ s: S.season, text }));
  S.news = S.news.slice(0, 30);
}
