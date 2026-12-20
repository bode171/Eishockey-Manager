'use strict';
/* Finanzen, Verträge, Vereinslose, Saisonwechsel */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.finance = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

const ROSTER_MAX = 32;
const INC_LABEL = { tickets: 'Ticketverkauf', catering: 'Gastronomie & Fanartikel', sponsor: 'Sponsoren', tv: 'TV & Liga', transfers: 'Transfererlöse', vip: 'VIP-Logen', events: 'Events & Hallenvermietung' };
const EXP_LABEL = { salaries: 'Spielergehälter', ops: 'Spielbetrieb & Halle', travel: 'Reisekosten', severance: 'Abfindungen', transfers: 'Ablösesummen', scouting: 'Scouting', training: 'Training & Nachwuchs', stadium: 'Stadion & Infrastruktur' };
const round5k = v => Math.round(v / 5000) * 5000;

function emptyBook() {
  return { inc: { tickets: 0, catering: 0, sponsor: 0, tv: 0, transfers: 0, vip: 0, events: 0 }, exp: { salaries: 0, ops: 0, travel: 0, severance: 0, transfers: 0, scouting: 0, training: 0, stadium: 0 } };
}
const sumObj = o => Object.values(o).reduce((a, b) => a + b, 0);

function initFinance(t, q) {
  t.budget = t.budget || round5k(payroll(t) * 1.12);
  t.fin = {
    cash: round5k(t.budget * 0.15),
    cap: Math.round((4800 + (q - 60) * 550 + U.int(-800, 800)) / 100) * 100,
    fans: U.clamp(0.74 + (q - 60) * 0.012 + U.gauss() * 0.03, 0.6, 0.95),
    ticket: 22,
    sponsor: round5k(t.budget * 0.35),
    tv: 650000,
    cur: emptyBook(),
    last: null,
    games: [],
  };
}

/* Spielstände aus Version 0.1/0.2 nachrüsten */
function ensureEconomy(S) {
  S.v = Math.max(S.v || 1, 3);
  S.news = S.news || [];
  for (const t of S.teams) if (!t.fin) initFinance(t, teamRating(t));
  if (!S.fa) S.fa = genFreeAgents(S, 18);
  const e = emptyBook();
  for (const t of S.teams) { t.fin.cur.inc = { ...e.inc, ...t.fin.cur.inc }; t.fin.cur.exp = { ...e.exp, ...t.fin.cur.exp }; }
  ensureTransfers(S);
  ensureTraining(S);
  ensureClub(S);
}

function payroll(t) { return t.players.reduce((s, p) => s + p.salary, 0); }
/* Gehälter der nächsten Saison: wer weiterläuft oder verlängert hat */
function payrollNext(t) {
  return t.players.reduce((s, p) => s + (p.ext ? p.ext.salary : p.contract > 1 ? p.salary : 0), 0);
}
const gameFactor = S => 52 / S.schedule.length;

/* ---------- Zuschauer ---------- */
function attendanceFor(S, t, opp, po, rank) {
  const f = t.fin;
  const succ = S.day < 4 || rank == null ? 1 : 1.15 - 0.3 * (rank - 1) / (S.teams.length - 1);
  const oppF = 0.95 + 0.1 * U.clamp((teamRating(opp) - 64) / 10, 0, 1);
  const price = f.ticket * (po ? 1.25 : 1);
  const priceF = Math.pow(22 / price, 1.25);
  const demand = f.cap * f.fans * succ * oppF * priceF * (po ? 1.3 : 1);
  return Math.round(U.clamp(demand, f.cap * 0.15, f.cap));
}

/* Einnahmen und Ausgaben eines Spieltags verbuchen */
function processFinanceDay(S, games, po, ranks) {
  const gf = gameFactor(S), len = S.schedule.length;
  for (const g of games) {
    const h = S.teams[g.h], a = S.teams[g.a];
    const att = attendanceFor(S, h, a, po, ranks ? ranks[h.id] : null);
    const price = h.fin.ticket * (po ? 1.25 : 1);
    const tickets = Math.round(att * price * gf), catering = Math.round(att * cateringPer(S, h) * gf);
    const ops = Math.round((55000 + h.fin.cap * 5) * gf), travel = Math.round(18000 * gf);
    h.fin.cur.inc.tickets += tickets; h.fin.cur.inc.catering += catering; h.fin.cur.exp.ops += ops;
    h.fin.cash += tickets + catering - ops;
    a.fin.cur.exp.travel += travel; a.fin.cash -= travel;
    g.att = att;
    if (h.id === S.userTeam) h.fin.games.push({ opp: a.id, att, cap: h.fin.cap, price, inc: tickets + catering, po: !!po });
    const w = g.r.hg > g.r.ag ? h : a, l = w === h ? a : h;
    w.fin.fans = U.clamp(w.fin.fans + 0.0016, 0.45, 1);
    l.fin.fans = U.clamp(l.fin.fans - 0.0016, 0.45, 1);
  }
  if (po) return;
  for (const t of S.teams) {
    const sal = Math.round(payroll(t) / len), sp = Math.round(t.fin.sponsor / len), tv = Math.round(t.fin.tv / len);
    t.fin.cur.exp.salaries += sal; t.fin.cur.inc.sponsor += sp; t.fin.cur.inc.tv += tv;
    t.fin.cash += sp + tv - sal;
  }
}

/* Saisonende: Vorstand legt das neue Gehaltsbudget fest */
function financeSeasonEnd(S) {
  for (const t of S.teams) {
    const f = t.fin, inc = sumObj(f.cur.inc), exp = sumObj(f.cur.exp);
    f.last = { season: S.season, ...f.cur, net: inc - exp };
    const nb = 0.62 * inc + 0.1 * Math.max(0, f.cash);
    const old = t.budget;
    if (inc > 0) t.budget = round5k(U.clamp(nb, old * 0.85, old * 1.2)); // ohne Buchungen (alter Spielstand) bleibt das Budget
    if (t.id !== S.userTeam) f.sponsor = round5k(U.clamp(f.sponsor * (0.9 + 0.2 * f.fans), f.sponsor * 0.9, f.sponsor * 1.15));
    f.cur = emptyBook();
    f.games = [];
    if (t.id === S.userTeam && inc > 0) {
      S.news.unshift({ s: S.season + 1, text: `Der Vorstand setzt das Gehaltsbudget auf ${fmtE(t.budget)} (bisher ${fmtE(old)}). Bilanz der Saison: ${inc - exp >= 0 ? '+' : ''}${fmtE(inc - exp)}.` });
    }
  }
}
const fmtE = n => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

/* ---------- Verträge ---------- */
function perfFactor(p) {
  if (p.pos === 'G') {
    const g = p.gst;
    if (!g || g.gp < 5 || !g.sa) return 0;
    return U.clamp(((g.sa - g.ga) / g.sa - 0.905) * 8, -0.15, 0.25);
  }
  const s = p.st;
  if (!s || s.gp < 10) return 0;
  const exp = Math.max(0.12, (p.ovr - 50) / 45) * (p.pos === 'D' ? 0.6 : 1);
  return U.clamp(((s.g + s.a) / s.gp / exp - 1) * 0.25, -0.15, 0.25);
}
function wishYears(p) { return p.age <= 23 ? 3 : p.age <= 29 ? 3 : p.age <= 32 ? 2 : 1; }
function demandFor(p, fa) {
  if (p.greed == null) p.greed = Math.round((0.93 + Math.random() * 0.17) * 100) / 100;
  let v = salaryFor(p) * (1 + perfFactor(p)) * (1 + Math.max(0, p.pot - p.ovr) * 0.01) * p.greed;
  if (fa) v *= 0.9;
  return Math.max(30000, round5k(v));
}

const canExtend = (S, p) => p.contract <= 1 && !p.ext && !(p.neg && p.neg.s === S.season && p.neg.blocked);

/* Angebot an einen Spieler. mode: 'ext' (Verlängerung), 'fa' (vereinslos), 'find' (Scouting-Fund), 'tr' (Transfer von anderem Club) */
function demandMode(S, p, mode) {
  if (mode === 'fa') return demandFor(p, true);
  if (mode === 'tr') return Math.max(round5k(demandFor(p, false) * 1.1), round5k(p.salary * 1.05));
  return demandFor(p, false);
}
function makeOffer(S, p, offer, years, mode) {
  if (mode === true) mode = 'fa';
  if (!mode || mode === false) mode = 'ext';
  const sign = mode !== 'ext';
  const t = S.teams[S.userTeam];
  const fee = mode === 'find' ? p.fee || 0 : mode === 'tr' ? (p.tneg && p.tneg.agreed) || 0 : 0;
  if (sign) {
    if (!transferOpen(S)) return { ok: false, msg: 'Die Transferfrist ist abgelaufen. Neue Spieler kannst du erst wieder vor der nächsten Saison holen.' };
    if (t.players.length >= ROSTER_MAX) return { ok: false, msg: `Der Kader ist voll (höchstens ${ROSTER_MAX} Spieler).` };
    if (payroll(t) + offer > t.budget) return { ok: false, msg: `Das sprengt dein Gehaltsbudget: Es bleiben nur ${fmtE(Math.max(0, t.budget - payroll(t)))}.` };
    if (fee > t.fin.cash) return { ok: false, msg: `Für die Ablöse von ${fmtE(fee)} reicht dein Kontostand nicht.` };
  } else if (payrollNext(t) + offer > t.budget) {
    return { ok: false, msg: `Für die nächste Saison bleiben im Budget nur ${fmtE(Math.max(0, t.budget - payrollNext(t)))}.` };
  }
  if (!p.neg || p.neg.s !== S.season) p.neg = { s: S.season, tries: 0, blocked: false };
  if (p.neg.blocked) return { ok: false, msg: `${p.last} will nicht mehr mit dir verhandeln.` };
  const dem = demandMode(S, p, mode), wish = wishYears(p);
  const ratio = offer / dem * (1 - 0.03 * Math.abs(years - wish));
  if (ratio >= 1 || (ratio >= 0.9 && Math.random() < (ratio - 0.9) * 8)) {
    if (sign) {
      let from = '';
      if (mode === 'fa') S.fa.splice(S.fa.indexOf(p), 1);
      else if (mode === 'find') { S.finds.splice(S.finds.indexOf(p), 1); from = ` (${p.origin})`; }
      else {
        const src = teamOf(S, p);
        src.players.splice(src.players.indexOf(p), 1);
        autoLineup(src);
        src.fin.cash += fee; src.fin.cur.inc.transfers += fee;
        from = ` von den ${src.nick}`;
      }
      if (fee) { t.fin.cash -= fee; t.fin.cur.exp.transfers += fee; }
      const used = new Set(t.players.map(x => x.num));
      if (used.has(p.num) || !p.num) p.num = pickNum(p.pos, used);
      p.salary = offer; p.contract = years;
      delete p.neg; delete p.tneg; delete p.fee; delete p.origin; delete p.listed;
      t.players.push(p);
      S.kn[p.id] = 100;
      S.news.unshift({ s: S.season, text: `${p.first} ${p.last} wechselt${from} zu uns: ${years} ${years === 1 ? 'Jahr' : 'Jahre'}, ${fmtE(offer)} pro Saison${fee ? `, Ablöse ${fmtE(fee)}` : ''}.` });
    } else {
      p.ext = { years, salary: offer };
      S.news.unshift({ s: S.season, text: `${p.first} ${p.last} verlängert bis ${S.season + 1 + years} (${fmtE(offer)} pro Saison).` });
    }
    return { ok: true, done: true, msg: 'Einverstanden! Der Vertrag ist unterschrieben.' };
  }
  p.neg.tries++;
  if (p.neg.tries >= 3) {
    p.neg.blocked = true;
    return { ok: false, msg: `${p.last} ist verärgert und bricht die Verhandlungen ab.` };
  }
  const hint = ratio >= 0.9 ? 'Wir liegen nah beieinander, aber das reicht noch nicht.' : ratio >= 0.75 ? 'Da musst du schon deutlich mehr bieten.' : 'Das Angebot ist weit von meinen Vorstellungen entfernt.';
  const yr = years !== wish ? ` Am liebsten wären mir ${wish} ${wish === 1 ? 'Jahr' : 'Jahre'}.` : '';
  return { ok: false, msg: `${hint}${yr} (Noch ${3 - p.neg.tries} ${3 - p.neg.tries === 1 ? 'Versuch' : 'Versuche'})` };
}

function severanceFor(S, p) {
  const left = S.po ? 0 : 1 - S.day / S.schedule.length;
  return round5k(p.salary * ((p.contract - 1) + left) * 0.5);
}
function canRelease(t, p) {
  const rest = t.players.filter(x => x !== p);
  const n = pos => rest.filter(x => pos.includes(x.pos)).length;
  if (n(['C', 'LW', 'RW']) < 12) return 'Du brauchst mindestens 12 Stürmer.';
  if (n(['D']) < 6) return 'Du brauchst mindestens 6 Verteidiger.';
  if (n(['G']) < 2) return 'Du brauchst mindestens 2 Torhüter.';
  return null;
}
function releasePlayer(S, p) {
  const t = S.teams[S.userTeam];
  const cost = severanceFor(S, p);
  t.fin.cash -= cost; t.fin.cur.exp.severance += cost;
  t.players.splice(t.players.indexOf(p), 1);
  delete p.ext; delete p.neg; delete p.listed; p.greed = null;
  S.fa.push(p);
  if (!validLineup(t)) repairLineup(t);
  S.news.unshift({ s: S.season, text: `${p.first} ${p.last} wurde entlassen (Abfindung ${fmtE(cost)}).` });
  return cost;
}

/* ---------- Vereinslose ---------- */
function allNames(S) {
  const set = new Set();
  S.teams.forEach(t => t.players.forEach(p => set.add(p.first + p.last)));
  (S.fa || []).forEach(p => set.add(p.first + p.last));
  return set;
}
function genFreeAgents(S, n) {
  const used = allNames(S), out = [];
  const posList = ['C', 'LW', 'RW', 'D', 'D', 'C', 'LW', 'RW', 'D', 'G'];
  for (let i = 0; i < n; i++) {
    const pos = posList[i % posList.length];
    const p = genPlayer(pos, U.int(54, 71), U.int(-10, 4), used);
    p.age = U.clamp(p.age + U.int(-1, 4), 19, 36);
    p.st = emptyStats(); if (pos === 'G') p.gst = emptyGStats();
    p.contract = 0;
    out.push(p);
  }
  return out;
}
function genYouth(S, pos) {
  const p = genPlayer(pos, U.int(48, 57), -12, allNames(S));
  p.age = U.int(18, 19); p.nat = 'DE';
  p.pot = U.clamp(p.ovr + U.int(8, 22), 1, 90);
  p.salary = 30000; p.contract = U.int(2, 3);
  return p;
}

/* ---------- Saisonwechsel ---------- */
function contractsRollover(S) {
  const news = [];
  const leftUser = [];
  for (const t of S.teams) {
    for (const p of [...t.players]) {
      p.contract--;
      if (p.ext) { p.contract = p.ext.years; p.salary = p.ext.salary; delete p.ext; }
      delete p.neg;
      if (p.contract > 0) continue;
      const stays = t.id !== S.userTeam && Math.random() < 0.72;
      if (stays) { p.contract = U.int(1, 3); p.salary = salaryFor(p); continue; }
      t.players.splice(t.players.indexOf(p), 1);
      p.greed = null;
      if (p.age < 36) S.fa.push(p);
      if (t.id === S.userTeam) leftUser.push(p);
    }
  }
  if (leftUser.length) news.push(`Vertrag ausgelaufen, verlassen den Verein: ${leftUser.map(p => p.first + ' ' + p.last).join(', ')}.`);
  return news;
}

const NEED = { F: 14, D: 8, G: 3 };
const groupOf = p => p.pos === 'G' ? 'G' : p.pos === 'D' ? 'D' : 'F';
function fillRosters(S, news) {
  for (const t of S.teams) {
    const user = t.id === S.userTeam;
    const need = user ? { F: 12, D: 6, G: 2 } : NEED;
    const youth = [];
    for (const g of ['F', 'D', 'G']) {
      let have = t.players.filter(p => groupOf(p) === g).length;
      while (have < need[g]) {
        let p = null;
        if (!user) {
          const cands = S.fa.filter(x => groupOf(x) === g).sort((a, b) => b.ovr - a.ovr).slice(0, 4);
          if (cands.length && Math.random() < 0.7) {
            p = U.pick(cands);
            S.fa.splice(S.fa.indexOf(p), 1);
            p.contract = U.int(1, 3); p.salary = salaryFor(p);
          }
        }
        if (!p && user) {
          const y = S.youth.filter(x => groupOf(x) === g && x.age >= 17).sort((a, b) => b.ovr - a.ovr)[0];
          if (y) { promoteYouth(S, y, true); youth.push(y); have++; continue; }
        }
        if (!p) {
          const pos = g === 'F' ? U.pick(['C', 'LW', 'RW']) : g;
          p = genYouth(S, pos);
          youth.push(p);
        }
        const used = new Set(t.players.map(x => x.num));
        if (!p.num || used.has(p.num)) p.num = pickNum(p.pos, used);
        t.players.push(p);
        have++;
      }
    }
    if (user && youth.length) news.push(`Aus dem eigenen Nachwuchs rücken in den Profikader auf: ${youth.map(p => `${p.first} ${p.last} (${p.pos}, ${p.age})`).join(', ')}.`);
  }
}

function refreshFreeAgents(S) {
  S.fa = S.fa.filter(p => p.age < 36).sort((a, b) => b.ovr - a.ovr).slice(0, 40);
  S.fa.forEach(p => { p.st = emptyStats(); if (p.pos === 'G') p.gst = emptyGStats(); delete p.neg; p.contract = 0; });
  S.fa.push(...genFreeAgents(S, 12));
}
