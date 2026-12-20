'use strict';
/* Transfers und Scouting */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.transfer = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

const SCOUT_SLOTS = 3;
const SCOUT_JOB_COST = 1500;   // pro Spieltag und beobachtetem Spieler
const SCOUT_JOB_GAIN = 22;     // Wissenszuwachs pro Spieltag
const REGIONS = [
  { k: 'NA', name: 'Nordamerika', desc: 'Erfahrene Profis aus den Farmteam-Ligen, sofort stark, aber teuer', cost: 40000, days: 4, nats: ['CA', 'US'], q: [62, 74], age: [23, 30], fee: [0, 0] },
  { k: 'SC', name: 'Skandinavien', desc: 'Schweden, Finnland, Dänemark, Norwegen: solide und gut ausgebildet', cost: 30000, days: 3, nats: ['SE', 'FI', 'FI', 'SE', 'DK', 'NO'], q: [60, 72], age: [21, 29], fee: [10000, 60000] },
  { k: 'CZ', name: 'Tschechien & Slowakei', desc: 'Technisch stark und oft günstig', cost: 25000, days: 3, nats: ['CZ', 'CZ', 'SK'], q: [58, 71], age: [20, 29], fee: [5000, 40000] },
  { k: 'DE', name: 'DEL2 & Nachwuchs', desc: 'Deutsche Talente mit Entwicklungspotenzial, kein Importplatz nötig', cost: 15000, days: 3, nats: ['DE'], q: [50, 64], age: [18, 23], fee: [0, 30000], young: true },
];

function ensureTransfers(S) {
  S.kn = S.kn || {};
  S.finds = S.finds || [];
  S.offers = S.offers || [];
  S.scouting = S.scouting || { jobs: [], trip: null };
}

const transferDeadline = S => Math.ceil(S.schedule.length * 0.75);
const transferOpen = S => !S.po && S.day < transferDeadline(S);
const teamOf = (S, p) => S.teams.find(t => t.players.includes(p)) || null;

/* ---------- Wissen über Spieler ---------- */
function knowledge(S, p) {
  if (S.teams[S.userTeam].players.includes(p) || (S.youth && S.youth.includes(p))) return 100;
  if (S.kn[p.id] != null) return S.kn[p.id];
  return S.fa.includes(p) ? 10 : 20;
}
function addKnowledge(S, p, v, cap = 100) {
  const k = knowledge(S, p);
  if (k < cap) S.kn[p.id] = Math.min(cap, k + v);
}
/* Geschätzte Stärke: je weniger bekannt, desto breiter und ungenauer */
function estimate(S, p) {
  const k = knowledge(S, p);
  if (k >= 90) return { lo: p.ovr, hi: p.ovr, mid: p.ovr, exact: true, k };
  if (p.serr == null) p.serr = Math.round(U.clamp(U.gauss() * 0.6, -1, 1) * 100) / 100;
  const f = 1 - k / 100;
  const w = Math.max(1, Math.round(7 * f)), mid = Math.round(p.ovr + p.serr * w * 0.8); // echter Wert liegt immer in der Spanne
  return { lo: mid - w, hi: mid + w, mid, exact: false, k };
}
function estAttr(S, p, key) {
  const e = estimate(S, p);
  return e.exact ? p.a[key] : Math.round(p.a[key] + p.serr * 6 * (1 - e.k / 100));
}

/* ---------- Beobachten ---------- */
function canWatch(S, p) {
  const sc = S.scouting;
  if (knowledge(S, p) >= 90) return 'Diesen Spieler kennst du schon genau.';
  if (sc.jobs.some(j => j.pid === p.id)) return 'Wird bereits beobachtet.';
  if (sc.jobs.length >= SCOUT_SLOTS) return `Alle ${SCOUT_SLOTS} Scouts sind unterwegs.`;
  return null;
}
function watchPlayer(S, p) { S.scouting.jobs.push({ pid: p.id, name: p.first + ' ' + p.last }); }
function stopWatch(S, pid) { S.scouting.jobs = S.scouting.jobs.filter(j => j.pid !== pid); }

function findAny(S, id) {
  for (const t of S.teams) { const p = t.players.find(q => q.id === id); if (p) return p; }
  return S.fa.find(q => q.id === id) || S.finds.find(q => q.id === id) || null;
}

/* ---------- Scouting-Reisen ---------- */
function startTrip(S, k) {
  const r = REGIONS.find(x => x.k === k), t = S.teams[S.userTeam];
  if (S.scouting.trip) return 'Es läuft schon eine Scouting-Reise.';
  if (t.fin.cash < r.cost) return 'Dafür reicht der Kontostand nicht.';
  t.fin.cash -= r.cost; t.fin.cur.exp.scouting += r.cost;
  S.scouting.trip = { k, left: r.days };
  return null;
}
function genFind(S, r) {
  const pos = U.wpick(['C', 'LW', 'RW', 'D', 'G'], x => ({ C: 2, LW: 2, RW: 2, D: 3, G: 1 })[x]);
  const p = genPlayer(pos, U.int(r.q[0], r.q[1]), 0, allNames(S), U.pick(r.nats));
  p.age = U.int(r.age[0], r.age[1]);
  p.pot = U.clamp(r.young ? p.ovr + U.int(6, 20) : p.age <= 23 ? p.ovr + U.int(2, 10) : p.ovr, 1, 92);
  p.salary = salaryFor(p);
  p.contract = 0;
  p.fee = Math.round(U.int(r.fee[0], r.fee[1]) / 5000) * 5000;
  p.origin = r.name;
  S.kn[p.id] = U.int(35, 50);
  return p;
}

/* ---------- Transfers zu dir ---------- */
function keyPlayers(t) { return [...t.players].sort((a, b) => b.ovr - a.ovr).slice(0, 3); }
function marketValue(p) {
  const v = salaryFor(p) * (0.5 + 0.35 * Math.max(1, p.contract + (p.ext ? p.ext.years : 0))) * (1 + Math.max(0, p.pot - p.ovr) * 0.02) * (p.age >= 32 ? 0.6 : 1);
  return Math.max(10000, round5k(v));
}
function askingFee(S, p) {
  const t = teamOf(S, p);
  return round5k(marketValue(p) * (t && keyPlayers(t).includes(p) ? 1.8 : 1.15));
}
function canLose(t, p) {
  const g = groupOf(p), min = { F: 12, D: 6, G: 2 }[g];
  return t.players.filter(x => groupOf(x) === g).length - 1 >= min;
}
/* Ablöse-Verhandlung mit dem abgebenden Club */
function clubOffer(S, p, fee) {
  const src = teamOf(S, p);
  if (!transferOpen(S)) return { ok: false, msg: 'Die Transferfrist ist abgelaufen.' };
  if (!p.tneg || p.tneg.s !== S.season) p.tneg = { s: S.season, tries: 0, blocked: false, agreed: null };
  if (p.tneg.agreed) return { ok: true, msg: 'Der Club hat bereits zugestimmt.' };
  if (p.tneg.blocked) return { ok: false, msg: `Die ${src.nick} wollen nicht mehr über ${p.last} reden.` };
  if (!canLose(src, p)) { p.tneg.blocked = true; return { ok: false, msg: `Die ${src.nick} haben keinen Ersatz und geben ${p.last} nicht ab.` }; }
  if (fee > S.teams[S.userTeam].fin.cash) return { ok: false, msg: 'So viel Geld hast du nicht auf dem Konto.' };
  const ask = askingFee(S, p), ratio = fee / ask;
  if (ratio >= 1 || (ratio >= 0.85 && Math.random() < (ratio - 0.85) / 0.15 * 0.7)) {
    p.tneg.agreed = fee;
    return { ok: true, msg: `Die ${src.nick} sind einverstanden: ${fmtE(fee)} Ablöse. Jetzt musst du dich noch mit ${p.last} einigen.` };
  }
  p.tneg.tries++;
  if (p.tneg.tries >= 3) { p.tneg.blocked = true; return { ok: false, msg: `Die ${src.nick} brechen die Gespräche ab.` }; }
  const hint = ratio >= 0.85 ? 'Knapp daneben – legen Sie noch etwas drauf.' : ratio >= 0.6 ? 'Das ist uns deutlich zu wenig.' : 'Das ist kein ernsthaftes Angebot.';
  const key = keyPlayers(src).includes(p) && ratio < 0.85 ? ' Er ist einer unserer Leistungsträger – unter deutlich mehr als dem Marktwert geben wir ihn nicht ab.' : '';
  return { ok: false, msg: `${src.nick}: „${hint}${key}“ (Noch ${3 - p.tneg.tries} ${3 - p.tneg.tries === 1 ? 'Versuch' : 'Versuche'})` };
}

/* ---------- Angebote für deine Spieler ---------- */
function genOffer(S) {
  const t = S.teams[S.userTeam];
  const listed = t.players.filter(p => p.listed);
  const pool = listed.length && Math.random() < 0.75 ? listed : t.players.filter(p => p.ovr >= 60 && !S.offers.some(o => o.pid === p.id));
  if (!pool.length) return;
  const p = U.pick(pool);
  if (S.offers.some(o => o.pid === p.id)) return;
  const fee = round5k(marketValue(p) * (0.8 + Math.random() * 0.45) * (p.listed ? 0.9 : 1));
  const buyers = S.teams.filter(x => x.id !== t.id && x.fin.cash > fee && x.players.length < ROSTER_MAX);
  if (!buyers.length) return;
  const b = U.pick(buyers);
  S.offers.push({ id: U.uid(), pid: p.id, team: b.id, fee, until: S.day + 3 });
  S.news.unshift({ s: S.season, text: `Transferangebot: Die ${b.nick} bieten ${fmtE(fee)} für ${p.first} ${p.last}.` });
}
function acceptOffer(S, oid) {
  const o = S.offers.find(x => x.id === oid);
  if (!o) return 'Das Angebot ist nicht mehr gültig.';
  if (!transferOpen(S)) { S.offers = []; return 'Die Transferfrist ist abgelaufen.'; }
  const t = S.teams[S.userTeam], p = t.players.find(x => x.id === o.pid), b = S.teams[o.team];
  if (!p) { S.offers = S.offers.filter(x => x !== o); return 'Der Spieler ist nicht mehr bei dir.'; }
  const why = canRelease(t, p);
  if (why) return why;
  if (b.fin.cash < o.fee) { S.offers = S.offers.filter(x => x !== o); return `Die ${b.nick} können sich den Transfer nicht mehr leisten.`; }
  t.players.splice(t.players.indexOf(p), 1);
  delete p.neg; delete p.listed; // ein bereits verlängerter Vertrag geht mit
  const used = new Set(b.players.map(x => x.num));
  if (used.has(p.num)) p.num = pickNum(p.pos, used);
  b.players.push(p);
  b.fin.cash -= o.fee; b.fin.cur.exp.transfers += o.fee;
  t.fin.cash += o.fee; t.fin.cur.inc.transfers += o.fee;
  autoLineup(b);
  if (!validLineup(t)) repairLineup(t);
  S.offers = S.offers.filter(x => x.pid !== p.id);
  S.kn[p.id] = 100;
  S.news.unshift({ s: S.season, text: `${p.first} ${p.last} wechselt für ${fmtE(o.fee)} zu den ${b.nick}.` });
  return null;
}
function rejectOffer(S, oid) { S.offers = S.offers.filter(x => x.id !== oid); }

/* ---------- Pro Spieltag ---------- */
function transferDay(S, games) {
  const t = S.teams[S.userTeam];
  // Gegner sieht man im Spiel: etwas Wissen über deren Aufstellung
  const g = games.find(x => x.h === S.userTeam || x.a === S.userTeam);
  if (g) {
    const opp = S.teams[g.h === S.userTeam ? g.a : g.h];
    lineupIds(opp).forEach(id => { const p = opp.players.find(x => x.id === id); if (p) addKnowledge(S, p, 6, 60); });
  }
  // Scouts
  const sc = S.scouting;
  sc.jobs = sc.jobs.filter(j => {
    const p = findAny(S, j.pid);
    if (!p || t.players.includes(p)) return false;
    addKnowledge(S, p, SCOUT_JOB_GAIN);
    t.fin.cash -= SCOUT_JOB_COST; t.fin.cur.exp.scouting += SCOUT_JOB_COST;
    if (knowledge(S, p) >= 90) {
      S.news.unshift({ s: S.season, text: `Scouting-Bericht fertig: ${p.first} ${p.last} – Stärke ${p.ovr}, Potenzial ${potLabel(p)}.` });
      return false;
    }
    return true;
  });
  if (sc.trip && --sc.trip.left <= 0) {
    const r = REGIONS.find(x => x.k === sc.trip.k);
    const found = Array.from({ length: U.int(4, 6) }, () => genFind(S, r));
    S.finds.push(...found);
    sc.trip = null;
    S.news.unshift({ s: S.season, text: `Die Scouting-Reise (${r.name}) ist zurück: ${found.length} interessante Spieler entdeckt.` });
  }
  // Angebote
  S.offers = S.offers.filter(o => o.until > S.day);
  if (transferOpen(S)) {
    const listed = t.players.filter(p => p.listed).length;
    if (Math.random() < 0.08 + 0.12 * Math.min(listed, 3)) genOffer(S);
  }
}
function potLabel(p) {
  const d = p.pot - p.ovr;
  return d >= 10 ? 'sehr hoch' : d >= 5 ? 'hoch' : d >= 2 ? 'etwas' : 'ausgeschöpft';
}

function transfersSeasonEnd(S) {
  ensureTransfers(S);
  S.offers = [];
  S.finds = [];
  S.scouting.trip = null;
  S.teams.forEach(t => t.players.forEach(p => { delete p.listed; delete p.tneg; }));
}
