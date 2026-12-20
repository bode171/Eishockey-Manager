'use strict';
/* Stadion & Infrastruktur, Sponsoren (nur dein Verein) */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.club = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

/* ---------- Stadion & Infrastruktur ---------- */
const BUILDINGS = {
  stand: {
    label: 'Tribünenausbau', icon: '🏟️', cost: [1000000, 1300000, 1600000, 2000000], days: 8, upkeep: 20000,
    desc: '+600 Plätze pro Stufe. Lohnt sich, wenn deine Halle oft voll ist. Während des Baus fehlen 400 Plätze.',
  },
  vip: {
    label: 'VIP-Logen & Business-Bereich', icon: '🥂', cost: [600000, 900000, 1300000], days: 6, upkeep: 40000,
    desc: 'Pro Stufe ca. 9.000 € Einnahmen je Heimspiel. Macht deinen Verein für Sponsoren attraktiver (+5 %).',
  },
  gastro: {
    label: 'Gastronomie & Fanshop', icon: '🍺', cost: [350000, 550000, 800000], days: 4, upkeep: 25000,
    desc: 'Jeder Zuschauer gibt pro Stufe 1 € mehr für Essen, Getränke und Fanartikel aus.',
  },
  screen: {
    label: 'Videowürfel & Lichtshow', icon: '📺', cost: [700000, 1100000], days: 5, upkeep: 50000,
    desc: 'Bessere Stimmung: Fan-Stimmung +5 bei Fertigstellung. Sponsoren zahlen 6 % mehr.',
  },
  events: {
    label: 'Event-Technik (Konzerte & Shows)', icon: '🎤', cost: [800000, 1300000], days: 6, upkeep: 60000,
    desc: 'Die Halle wird an spielfreien Tagen vermietet: pro Stufe ca. 4.500 € Einnahmen je Spieltag.',
  },
};
const STAND_SEATS = 600, STAND_BUILD_LOSS = 400;

function ensureClub(S) {
  if (!S.club) S.club = { lv: { stand: 0, vip: 0, gastro: 0, screen: 0, events: 0 }, build: null };
  const t = S.teams[S.userTeam];
  if (!S.spon) {
    S.spon = { base: t.fin.sponsor, slots: {}, offers: {}, tick: 0 };
    // bestehende Sponsoren auf die neuen Plätze verteilen
    for (const k of ['main', 'sleeve', 'board', 'partner']) {
      S.spon.slots[k] = { co: companyName(S, k), amt: round5k(S.spon.base * SPON_SLOTS[k].share), years: U.int(1, 2), po: 0, champ: 0 };
    }
    syncSponsor(S);
  }
  if (!t.arena0) t.arena0 = t.arena;
  const e = emptyBook();
  t.fin.cur.inc = { ...e.inc, ...t.fin.cur.inc }; t.fin.cur.exp = { ...e.exp, ...t.fin.cur.exp };
}

function buildCost(S, k) { const lv = S.club.lv[k], c = BUILDINGS[k].cost; return lv < c.length ? c[lv] : null; }
function canBuild(S, k) {
  const t = S.teams[S.userTeam], cost = buildCost(S, k);
  if (cost == null) return 'Höchste Stufe erreicht';
  if (S.club.build) return 'Es läuft schon eine Baustelle';
  if (t.fin.cash < cost) return 'Zu wenig Geld auf dem Konto';
  return null;
}
function startBuild(S, k) {
  const why = canBuild(S, k);
  if (why) return why;
  const t = S.teams[S.userTeam], cost = buildCost(S, k), B = BUILDINGS[k];
  t.fin.cash -= cost; t.fin.cur.exp.stadium += cost;
  S.club.build = { k, left: B.days, total: B.days };
  if (k === 'stand') t.fin.cap -= STAND_BUILD_LOSS;
  S.news.unshift({ s: S.season, text: `🏗️ Baustart: ${B.label} (Stufe ${S.club.lv[k] + 1}) für ${fmtE(cost)}. Fertig in ${B.days} Spieltagen.` });
  return null;
}
function finishBuild(S, summer) {
  const b = S.club.build, t = S.teams[S.userTeam];
  S.club.build = null;
  S.club.lv[b.k]++;
  if (b.k === 'stand') t.fin.cap += STAND_BUILD_LOSS + STAND_SEATS;
  if (b.k === 'screen') t.fin.fans = U.clamp(t.fin.fans + 0.05, 0.45, 1);
  S.news.unshift({ s: S.season, text: `✅ ${BUILDINGS[b.k].label} ${summer ? 'über den Sommer ' : ''}fertiggestellt (Stufe ${S.club.lv[b.k]}).${b.k === 'stand' ? ` Neue Kapazität: ${t.fin.cap.toLocaleString('de-DE')} Plätze.` : ''}` });
}
const cateringPer = (S, t) => 5 + (S.club && t.id === S.userTeam ? S.club.lv.gastro : 0);
const upkeepTotal = S => Object.keys(BUILDINGS).reduce((s, k) => s + S.club.lv[k] * BUILDINGS[k].upkeep, 0);

/* pro Spieltag: Bau, VIP, Events, Unterhalt, Sponsor-Angebote */
function clubDay(S, games, po) {
  const t = S.teams[S.userTeam], f = t.fin, gf = gameFactor(S), lv = S.club.lv;
  const home = games.find(g => g.h === S.userTeam);
  let inc = 0, exp = 0;
  if (home && lv.vip) { const v = Math.round(lv.vip * 9000 * gf); f.cur.inc.vip += v; inc += v; }
  if (!po) {
    if (lv.events) { const v = Math.round(lv.events * 4500 * gf); f.cur.inc.events += v; inc += v; }
    const up = Math.round(upkeepTotal(S) / S.schedule.length);
    f.cur.exp.stadium += up; exp += up;
  }
  f.cash += inc - exp;
  if (S.club.build && --S.club.build.left <= 0) finishBuild(S, false);
  S.spon.tick++;
  for (const k in S.spon.offers) {
    const o = S.spon.offers[k];
    if (o && o.until <= S.spon.tick && o.list.length === 1 && o.list[0].kind === 'Verlängerung') {
      // nicht reagiert: der Vorstand unterschreibt die Verlängerung, damit kein Werbeplatz leer bleibt
      sponsorAccept(S, k, 0);
      S.news[0].text = `Der Vorstand hat den Vertrag mit ${S.spon.slots[k].co} (${SPON_SLOTS[k].label}) verlängert: ${fmtE(S.spon.slots[k].amt)} pro Saison.`;
      continue;
    }
    if (o && o.until <= S.spon.tick) { delete S.spon.offers[k]; S.news.unshift({ s: S.season, text: `Die Sponsoren-Angebote für „${SPON_SLOTS[k].label}“ sind verfallen.` }); }
  }
}

/* ---------- Sponsoren ---------- */
const SPON_SLOTS = {
  main: { label: 'Hauptsponsor (Trikotbrust)', share: 0.40, desc: 'Der größte Vertrag: Logo vorn auf dem Trikot.' },
  board: { label: 'Bande & Eisfläche', share: 0.25, desc: 'Werbung auf der Bande und unter dem Eis.' },
  partner: { label: 'Premium-Partner', share: 0.20, desc: 'Getränke, Ausrüster oder Autohaus – exklusiver Partner.' },
  sleeve: { label: 'Trikotärmel & Helm', share: 0.15, desc: 'Kleinere Werbeflächen auf Ärmel und Helm.' },
  naming: { label: 'Hallenname (Namensrechte)', share: 0.28, desc: 'Die Halle trägt den Namen des Sponsors. Zusätzliches Geld obendrauf.' },
};
const CO_A = ['Polarstern', 'Nordlicht', 'Kristall', 'Hansa', 'Alpenblick', 'Falkenhof', 'Eichwald', 'Blauwasser', 'Rheintal', 'Weißfels', 'Sonnhalde', 'Granit', 'Silberberg', 'Mühlbach', 'Lindenhof', 'Seeblick'];
const CO_B = {
  main: ['Energie', 'Versicherung', 'Bank', 'Telekom', 'Logistik', 'Stadtwerke'],
  board: ['Bau', 'Möbel', 'Reisen', 'Immobilien', 'Elektro', 'Druck'],
  partner: ['Brauerei', 'Getränke', 'Autohaus', 'Sportartikel', 'Mineralwasser'],
  sleeve: ['Optik', 'Bäckerei', 'Steuerberatung', 'Malerbetrieb', 'Fahrschule', 'Pflegedienst'],
  naming: ['Energie', 'Bank', 'Versicherung', 'Telekom'],
};
function companyName(S, slot) {
  const used = new Set(Object.values(S.spon ? S.spon.slots : {}).filter(Boolean).map(x => x.co));
  for (let i = 0; i < 30; i++) {
    const b = U.pick(CO_B[slot]), a = U.pick(CO_A);
    const n = b === 'Brauerei' || b === 'Bäckerei' || b === 'Autohaus' ? `${b} ${a}` : `${a} ${b}`;
    if (!used.has(n)) return n;
  }
  return 'Muster Holding';
}
function syncSponsor(S) {
  S.teams[S.userTeam].fin.sponsor = Object.values(S.spon.slots).filter(Boolean).reduce((s, x) => s + x.amt, 0);
}
function userRank(S) {
  if (S.po && S.po.seeds) return S.po.seeds.indexOf(S.userTeam) + 1;
  if (S.day < 4) return S.lastRank || Math.ceil(S.teams.length / 2);
  return computeTable().findIndex(r => r.t.id === S.userTeam) + 1;
}
/* Wie attraktiv ist dein Verein für Sponsoren? (1.0 = normal) */
function sponsorAppeal(S) {
  const t = S.teams[S.userTeam], f = t.fin, lv = S.club.lv, n = S.teams.length;
  const parts = {
    rank: 1.12 - 0.24 * (userRank(S) - 1) / (n - 1),
    fans: 0.8 + 0.3 * f.fans,
    hall: Math.pow(f.cap / 8500, 0.35),
    vip: 1 + 0.05 * lv.vip,
    screen: 1 + 0.06 * lv.screen,
  };
  return { parts, total: Object.values(parts).reduce((a, b) => a * b, 1) };
}
const slotValue = (S, k) => S.spon.base * SPON_SLOTS[k].share * sponsorAppeal(S).total;

function sponsorSearch(S, k) {
  if (S.spon.slots[k]) return 'Dieser Platz ist noch vergeben.';
  if (S.spon.offers[k]) return 'Es liegen schon Angebote vor.';
  const cd = (S.spon.cool || {})[k];
  if (cd && cd > S.spon.tick) return `Neue Angebote erst in ${cd - S.spon.tick} ${cd - S.spon.tick === 1 ? 'Spieltag' : 'Spieltagen'}.`;
  const V = slotValue(S, k), r = () => 0.92 + Math.random() * 0.16;
  const list = U.shuffle([
    { kind: 'Fester Betrag', amt: round5k(V * r()), years: U.int(1, 3), po: 0, champ: 0 },
    { kind: 'Mit Erfolgsprämien', amt: round5k(V * 0.8 * r()), years: 2, po: round5k(V * 0.25 * r()), champ: round5k(V * 0.6 * r()) },
    { kind: 'Langfristig', amt: round5k(V * 0.94 * r()), years: U.int(3, 4), po: round5k(V * 0.05), champ: 0 },
  ]).map(o => ({ ...o, co: companyName(S, k) }));
  S.spon.offers[k] = { list, until: S.spon.tick + 5 };
  return null;
}
function sponsorAccept(S, k, i) {
  const o = S.spon.offers[k] && S.spon.offers[k].list[i];
  if (!o) return 'Das Angebot ist nicht mehr gültig.';
  S.spon.slots[k] = { co: o.co, amt: o.amt, years: o.years, po: o.po, champ: o.champ };
  delete S.spon.offers[k];
  syncSponsor(S);
  const t = S.teams[S.userTeam];
  if (k === 'naming') t.arena = `${o.co} Arena`;
  S.news.unshift({ s: S.season, text: `🤝 Neuer Sponsor: ${o.co} (${SPON_SLOTS[k].label}), ${fmtE(o.amt)} pro Saison für ${o.years} ${o.years === 1 ? 'Jahr' : 'Jahre'}.${k === 'naming' ? ` Die Halle heißt jetzt „${t.arena}“.` : ''}` });
  return null;
}
function sponsorDecline(S, k) {
  if (!S.spon.offers[k]) return;
  const renewal = S.spon.offers[k].list.some(o => o.kind === 'Verlängerung');
  delete S.spon.offers[k];
  S.spon.cool = S.spon.cool || {};
  S.spon.cool[k] = S.spon.tick + (renewal ? 0 : 3);   // neue Suche erst nach kurzer Pause
}

/* Saisonende: Prämien, Laufzeiten, Verlängerungsangebote, Bau im Sommer fertig */
function clubSeasonEnd(S) {
  const t = S.teams[S.userTeam], f = t.fin;
  const rank = S.po && S.po.seeds ? S.po.seeds.indexOf(S.userTeam) + 1 : null;
  const inPO = rank != null && rank <= 10, champ = S.po && S.po.champ === S.userTeam;
  let bonus = 0;
  for (const [k, x] of Object.entries(S.spon.slots)) {
    if (!x) continue;
    const b = (inPO ? x.po : 0) + (champ ? x.champ : 0);
    if (b) { bonus += b; S.news.unshift({ s: S.season, text: `💰 ${x.co} zahlt eine Erfolgsprämie von ${fmtE(b)}.` }); }
  }
  f.cur.inc.sponsor += bonus; f.cash += bonus;
  S.lastRank = rank || S.lastRank;
  // Basiswert der Sponsoren entwickelt sich mit der Fan-Stimmung
  S.spon.base = round5k(U.clamp(S.spon.base * (0.9 + 0.2 * f.fans), S.spon.base * 0.9, S.spon.base * 1.15));
  for (const [k, x] of Object.entries(S.spon.slots)) {
    if (!x) continue;
    if (--x.years > 0) continue;
    S.spon.slots[k] = null;
    if (k === 'naming') t.arena = t.arena0;
    // Verlängerungsangebot vom bisherigen Partner
    const V = slotValue(S, k) * (0.95 + Math.random() * 0.15);
    S.spon.offers[k] = { list: [{ kind: 'Verlängerung', co: x.co, amt: round5k(V), years: U.int(2, 3), po: x.po ? round5k(V * 0.1) : 0, champ: 0 }], until: S.spon.tick + 8 };
    S.news.unshift({ s: S.season + 1, text: `Der Vertrag mit ${x.co} (${SPON_SLOTS[k].label}) ist ausgelaufen. ${x.co} bietet eine Verlängerung an Du kannst annehmen oder ablehnen und neue Angebote einholen. Tust du nichts, verlängert der Vorstand nach 8 Spieltagen.` });
  }
  syncSponsor(S);
  if (S.club.build) finishBuild(S, true);
}
