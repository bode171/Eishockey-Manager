'use strict';
/* Spiel-Engine: ein Tick = 20 Sekunden Spielzeit */
var EHM_V = window.EHM_V || (window.EHM_V = {}); EHM_V.sim = 10;   // Versionskennung: alle Dateien müssen zusammenpassen

const TICK = 20, P_TICKS = 60, REG_TICKS = 180, OT_TICKS = 15;
const USAGE = {
  top: { F: [0.42, 0.32, 0.17, 0.09], D: [0.44, 0.34, 0.22] },
  normal: { F: [0.34, 0.29, 0.22, 0.15], D: [0.40, 0.34, 0.26] },
  roll: { F: [0.28, 0.27, 0.25, 0.20], D: [0.36, 0.33, 0.31] },
};
const TACTIC = {
  def: { own: 0.86, opp: 0.88, pen: 0.95 },
  bal: { own: 1, opp: 1, pen: 1 },
  off: { own: 1.14, opp: 1.08, pen: 1.05 },
};
const PEN_TYPES = ['Haken', 'Halten', 'Beinstellen', 'Hoher Stock', 'Behinderung', 'Stockschlag', 'Crosscheck', 'Ellbogencheck', 'Spielverzögerung', 'Unkorrekter Körperangriff', 'Halten des Stocks', 'Bandencheck'];

const offR = p => p.pos === 'D' ? p.a.pas * 0.35 + p.a.sko * 0.35 + p.a.sch * 0.3 : p.a.sch * 0.4 + p.a.pas * 0.35 + p.a.sko * 0.25;
const defR = p => p.pos === 'D' ? p.a.def * 0.55 + p.a.phy * 0.25 + p.a.sko * 0.2 : p.a.def * 0.5 + p.a.phy * 0.25 + p.a.sko * 0.25;
const gRat = p => p.a.ref * 0.55 + p.a.stg * 0.45;
const short = p => p.first[0] + '. ' + p.last;
const fmtT = sec => String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

function nextLine(times, w, cur) {
  let best = -1, bv = Infinity;
  for (let i = 0; i < w.length; i++) {
    if (i === cur) continue;
    const v = (times[i] + 1) / w[i];
    if (v < bv) { bv = v; best = i; }
  }
  return best;
}

class Match {
  constructor(home, away, opts = {}) {
    this.playoff = !!opts.playoff;
    this.otNum = 0;
    this.tick = 0;
    this.phase = 'reg';
    this.events = [];
    this.done = false;
    this.breakFlag = null;
    this.ot = null;
    const fm = opts.form || [1, 1];
    this.s = [this._side(home, 0, fm[0]), this._side(away, 1, fm[1])];
    this.cur = [this._unit(this.s[0], this.s[1]), this._unit(this.s[1], this.s[0])];
  }

  _side(team, idx, fm = 1) {
    const map = {};
    team.players.forEach(p => map[p.id] = p);
    const L = team.lineup;
    const F = L.F.map(l => l.map(id => map[id]));
    const D = L.D.map(l => l.map(id => map[id]));
    const fac = {};
    F.forEach(l => l.forEach((p, j) => fac[p.id] = slotFactor(p, F_SLOTS[j])));
    D.forEach(l => l.forEach(p => fac[p.id] = slotFactor(p, 'D')));
    const dressed = [...F.flat(), ...D.flat()];
    const energy = {}, form = {}, ps = {};
    dressed.forEach(p => { energy[p.id] = 100; form[p.id] = (1 + U.gauss() * 0.035) * fm; ps[p.id] = { g: 0, a: 0, pim: 0, pm: 0, sog: 0 }; });
    const goalies = L.G.map(id => map[id]);
    const gs = {};
    gs[goalies[0].id] = { sa: 0, ga: 0 };
    return {
      idx, team, F, D, fac, dressed, energy, form, ps, gs, goalies, gi: 0,
      gForm: goalies.map(() => U.gauss() * 3),
      tactic: team.tactic || 'bal', usage: team.usage || 'normal',
      pulled: false, toUsed: false, toBoost: 0, gChanged: false, ai: true,
      goals: 0, shots: 0, shotsP: [0, 0, 0, 0], ppG: 0, ppO: 0, pim: 0,
      pens: [], out: new Set(), inj: [], curF: 0, curD: 0, fT: [0, 0, 0, 0], dT: [0, 0, 0], otShift: 0,
    };
  }

  eff(s, p) { return (s.fac[p.id] || 1) * s.form[p.id] * (0.8 + 0.2 * s.energy[p.id] / 100); }
  ef(s, p) { return 0.8 + 0.2 * s.energy[p.id] / 100; }
  period() { return this.phase === 'reg' && !this.otNum ? Math.min(3, Math.floor(this.tick / P_TICKS) + 1) : 4; }
  goalie(s) { return s.goalies[s.gi]; }

  _unit(s, o) {
    const box = new Set(s.pens.map(p => p.pid));
    s.out.forEach(id => box.add(id));
    const ownP = Math.min(2, s.pens.length), oppP = Math.min(2, o.pens.length);
    let nF, nD = 2, kind;
    if (this.phase === 'ot') {
      const sk = Math.min(5, 3 + Math.max(0, oppP - ownP));
      nD = sk >= 4 ? 2 : 1; nF = sk - nD; kind = sk > 3 ? 'pp' : (ownP > oppP ? 'pk' : 'ot');
    } else {
      nF = 5 - ownP - 2;
      kind = ownP > oppP ? 'pk' : oppP > ownP ? 'pp' : ownP > 0 ? '4v4' : 'ev';
    }
    if (s.pulled) nF += 1;
    let fC, dC;
    const allF = s.F.flat(), allD = s.D.flat();
    if (kind === 'pp') {
      fC = [...s.F[0], ...s.F[1]].sort((a, b) => offR(b) * this.ef(s, b) - offR(a) * this.ef(s, a));
      dC = [...s.D[0], ...s.D[1]].sort((a, b) => offR(b) * this.ef(s, b) - offR(a) * this.ef(s, a));
    } else if (kind === 'pk') {
      fC = [...allF].sort((a, b) => defR(b) * this.ef(s, b) - defR(a) * this.ef(s, a));
      dC = [...allD].sort((a, b) => defR(b) * this.ef(s, b) - defR(a) * this.ef(s, a));
    } else if (kind === 'ot') {
      const k = s.otShift % 3;
      fC = [s.F[k][1], s.F[k][0], s.F[k][2], ...allF];
      dC = [...s.D[k], ...allD];
    } else {
      fC = [...s.F[s.curF], ...allF];
      dC = [...s.D[s.curD], ...allD];
    }
    const pickN = (list, n, taken) => {
      const res = [];
      for (const p of list) { if (res.length >= n) break; if (!box.has(p.id) && !taken.has(p.id)) { res.push(p); taken.add(p.id); } }
      return res;
    };
    const taken = new Set();
    const D = pickN(dC, nD, taken);
    let F = pickN(fC, nF, taken);
    if (F.length < nF) F = F.concat(pickN([...allF, ...allD], nF - F.length, taken));
    return { F, D, all: [...F, ...D], kind };
  }

  ev(type, side, text, extra) {
    let t = null;
    if (this.phase !== 'so') {
      t = type === 'period' ? this.tick * TICK : this.tick * TICK + U.int(0, TICK - 1);
      t = Math.max(t, this.lastT || 0);
      this.lastT = t;
    }
    const e = { type, side, text, t, ...extra };
    this.events.push(e);
    return e;
  }

  clockText() {
    if (this.done) return 'Endstand' + (this.ot === 'OT' ? ' n.V.' : this.ot === 'SO' ? ' n.P.' : '');
    if (this.phase === 'so') return 'Penaltyschießen';
    if (this.otNum) return `${this.otNum}. Verlängerung · ` + fmtT((P_TICKS - (this.tick % P_TICKS)) * TICK);
    if (this.phase === 'ot') return 'Verlängerung · ' + fmtT((REG_TICKS + OT_TICKS - this.tick) * TICK);
    return this.period() + '. Drittel · ' + fmtT((P_TICKS - (this.tick % P_TICKS)) * TICK);
  }

  /* ---- Coaching ---- */
  setTactic(i, v) { this.s[i].tactic = v; }
  setUsage(i, v) { this.s[i].usage = v; }
  timeout(i) {
    const s = this.s[i];
    if (s.toUsed || this.done) return false;
    s.toUsed = true; s.toBoost = 5;
    s.dressed.forEach(p => s.energy[p.id] = Math.min(100, s.energy[p.id] + 14));
    this.ev('info', i, `Auszeit ${s.team.nick}`);
    return true;
  }
  pullGoalie(i, on) {
    const s = this.s[i];
    if (this.phase !== 'reg' || s.pulled === on || this.done) return false;
    s.pulled = on;
    this.ev('info', i, on ? `${s.team.nick} nimmt den Torhüter für einen 6. Feldspieler vom Eis` : `${short(this.goalie(s))} kehrt ins Tor der ${s.team.nick} zurück`);
    return true;
  }
  switchGoalie(i) {
    const s = this.s[i];
    if (this.done || !s.goalies[1] || this.phase === 'so') return false;
    s.gi = 1 - s.gi;
    s.gChanged = true;
    const g = this.goalie(s);
    if (!s.gs[g.id]) s.gs[g.id] = { sa: 0, ga: 0 };
    this.ev('info', i, `Torhüterwechsel bei ${s.team.nick}: ${short(g)} kommt ins Spiel`);
    return true;
  }

  _ai(s, o) {
    const diff = s.goals - o.goals;
    if (this.phase === 'reg') {
      const tl = REG_TICKS - this.tick;
      if (!s.pulled && diff < 0 && diff >= -2 && tl <= (diff === -1 ? 5 : 7) && s.pens.length === 0) this.pullGoalie(s.idx, true);
      if (s.pulled && (diff >= 0 || diff < -2 || s.pens.length > 0)) this.pullGoalie(s.idx, false);
      if (!s.toUsed && diff === -1 && s.pulled) this.timeout(s.idx);
      if (this.tick >= 120) {
        if (diff <= -2 || (diff === -1 && tl <= 30)) s.tactic = 'off';
        else if (diff >= 1 && diff <= 2 && tl <= 30) s.tactic = 'def';
        else s.tactic = s.team.tactic || 'bal';
      }
      const g = this.goalie(s);
      if (!s.gChanged && s.gi === 0 && s.goalies[1] && this.tick < 140 && s.gs[g.id].ga >= 4 && diff <= -2) this.switchGoalie(s.idx);
    }
  }

  /* ---- Ablauf ---- */
  step() {
    if (this.done) return;
    if (this.phase === 'so') { this._shootout(); return; }
    const [A, B] = this.s;
    this.s.forEach(x => {
      x.pens.forEach(p => p.left--);
      const before = x.pens.length;
      x.pens = x.pens.filter(p => p.left > 0);
      if (before > 0 && x.pens.length === 0) this.ev('minor', x.idx, `${x.team.nick} wieder komplett`);
      if (x.toBoost > 0) x.toBoost--;
    });
    this.s.forEach((x, i) => { if (x.ai) this._ai(x, this.s[1 - i]); });
    if (this.phase === 'reg') {
      this.s.forEach(x => {
        const w = USAGE[x.usage];
        if (this.tick % 2 === 0) x.curF = nextLine(x.fT, w.F, x.curF);
        else x.curD = nextLine(x.dT, w.D, x.curD);
      });
    } else if ((this.tick - REG_TICKS) % 2 === 0) {
      this.s.forEach(x => x.otShift++);
    }
    this.cur = [this._unit(A, B), this._unit(B, A)];
    this.s.forEach((x, i) => {
      const on = new Set(this.cur[i].all.map(p => p.id));
      if (this.cur[i].kind === 'ev') { x.fT[x.curF]++; x.dT[x.curD]++; }
      x.dressed.forEach(p => {
        if (on.has(p.id)) x.energy[p.id] = Math.max(25, x.energy[p.id] - 6 * (1.15 - p.a.phy / 200));
        else x.energy[p.id] = Math.min(100, x.energy[p.id] + 2.6);
      });
    });
    const order = Math.random() < 0.5 ? [0, 1] : [1, 0];
    for (const i of order) this._maybeInjury(i);
    for (const i of order) this._maybePenalty(i);
    for (const i of order) { if (this.done) break; this._maybeShot(i); }
    if (this.done) return;
    this.tick++;
    if (this.phase === 'reg' && this.tick % P_TICKS === 0) {
      const p = this.tick / P_TICKS;
      this.ev('period', null, p <= 3 ? `Ende ${p}. Drittel – ${A.goals}:${B.goals}` : `Ende der ${p - 3}. Verlängerung – weiter ${A.goals}:${B.goals}`);
      this.s.forEach(x => x.dressed.forEach(pl => x.energy[pl.id] = Math.min(100, x.energy[pl.id] + 30)));
      if (p < 3) this.breakFlag = `Drittelpause nach dem ${p}. Drittel`;
      else if (A.goals === B.goals && this.playoff) {
        this.otNum = p - 2;
        this.s.forEach(x => { x.pulled = false; x.tactic = x.team.tactic || 'bal'; });
        this.ev('period', null, `${this.otNum}. Verlängerung: 20 Minuten, 5 gegen 5, Sudden Death`);
        this.breakFlag = this.otNum === 1 ? 'Unentschieden – Playoff-Verlängerung' : `Noch keine Entscheidung – ${this.otNum}. Verlängerung`;
      } else if (A.goals === B.goals) {
        this.phase = 'ot';
        this.s.forEach(x => { x.pulled = false; x.tactic = x.team.tactic || 'bal'; });
        this.ev('period', null, 'Verlängerung: 5 Minuten, 3 gegen 3, Sudden Death');
        this.breakFlag = 'Unentschieden – es geht in die Verlängerung';
      } else this._finish(null);
    } else if (this.phase === 'ot' && this.tick >= REG_TICKS + OT_TICKS) {
      this.phase = 'so';
      this.ev('period', null, 'Keine Entscheidung – Penaltyschießen');
      this.breakFlag = 'Penaltyschießen';
    }
  }

  runToEnd() { let n = 0; while (!this.done && n++ < 5000) { this.step(); this.breakFlag = null; } }
  runToBreak() { let n = 0; while (!this.done && !this.breakFlag && n++ < 5000) this.step(); }

  _maybeInjury(i) {
    const s = this.s[i];
    if (this.phase === 'so' || s.inj.length >= 2 || Math.random() > 0.0015) return;
    const cand = this.cur[i].all.filter(p => !s.out.has(p.id));
    if (!cand.length) return;
    const p = U.wpick(cand, x => 1.4 - x.a.phy / 100);
    const inj = rollInjury();
    s.out.add(p.id); s.inj.push({ pid: p.id, ...inj });
    this.ev('inj', i, `${short(p)} (${s.team.short}) verletzt sich (${inj.type}) und muss in die Kabine`);
  }

  _maybePenalty(i) {
    const s = this.s[i];
    if (s.pens.length >= 2) return;
    const p = 0.0185 * TACTIC[s.tactic].pen * (this.phase === 'ot' ? 0.5 : 1);
    if (Math.random() >= p) return;
    const pl = U.wpick(this.cur[i].all, x => x.a.phy + 20);
    const r = Math.random();
    let left, min, label;
    if (r < 0.92) { left = 6; min = 2; label = '2 Min.'; }
    else if (r < 0.975) { left = 12; min = 4; label = '2+2 Min.'; }
    else { left = 15; min = 25; label = '5 Min. + Spieldauer'; }
    const type = r < 0.975 ? U.pick(PEN_TYPES) : U.pick(['Check gegen Kopf- und Nackenbereich', 'Check von hinten', 'Stockstich']);
    s.pens.push({ pid: pl.id, left, kind: min === 2 ? 'minor' : min === 4 ? 'double' : 'major' });
    if (min === 25) s.out.add(pl.id);
    s.ps[pl.id].pim += min; s.pim += min;
    this.s[1 - i].ppO++;
    this.ev('pen', i, `Strafe ${label} gegen ${short(pl)} (${s.team.short}) – ${type}`);
    if (s.pulled) this.pullGoalie(i, false);
  }

  _maybeShot(i) {
    const s = this.s[i], o = this.s[1 - i], u = this.cur[i], v = this.cur[1 - i];
    const att = avg(u.F.map(p => offR(p) * this.eff(s, p))) * 0.7 + avg(u.D.map(p => offR(p) * this.eff(s, p))) * 0.3;
    const dfn = avg(v.D.map(p => defR(p) * this.eff(o, p))) * 0.55 + avg(v.F.map(p => defR(p) * this.eff(o, p))) * 0.45;
    const sk = u.all.length - v.all.length;
    const man = sk > 0 ? 1 + 0.75 * sk : sk < 0 ? Math.max(0.3, 1 + 0.45 * sk) : 1;
    let p = 0.158 * Math.pow(att / dfn, 1.8) * man * TACTIC[s.tactic].own * TACTIC[o.tactic].opp *
      (i === 0 ? 1.04 : 0.96) * (s.toBoost > 0 ? 1.08 : 1) * (this.phase === 'ot' ? 1.35 : 1);
    p = U.clamp(p, 0.02, 0.6);
    if (Math.random() >= p) return;
    const shooter = U.wpick(u.all, x => Math.pow(x.a.sch, 2) * (x.pos === 'D' ? 0.45 : 1) * this.eff(s, x));
    s.shots++; s.shotsP[this.period() - 1]++; s.ps[shooter.id].sog++;
    const pp = o.pens.length > s.pens.length;
    const g = o.pulled ? null : this.goalie(o);
    let pg;
    if (g) {
      const gr = gRat(g) + o.gForm[o.gi];
      pg = 0.074 * Math.pow(shooter.a.sch * this.eff(s, shooter) / 70, 1.6) * Math.pow(75 / gr, 2.2) * (pp ? 1.5 : 1) * (this.phase === 'ot' ? 1.1 : 1);
      pg = U.clamp(pg, 0.02, 0.35);
      o.gs[g.id].sa++;
    } else pg = 0.55;
    if (Math.random() < pg) this._goal(i, shooter, pp, !g);
    else if (g) {
      if (shooter.a.sch >= 74 && Math.random() < 0.35) this.ev('save', 1 - i, `Starke Parade von ${short(g)} gegen ${short(shooter)}`);
      else if (Math.random() < 0.18) this.ev('shot', i, `Schuss von ${short(shooter)} – ${short(g)} hält`);
      else if (Math.random() < 0.04) this.ev('shot', i, `${short(shooter)} trifft nur den Pfosten!`);
    }
  }

  _goal(i, shooter, pp, en) {
    const s = this.s[i], o = this.s[1 - i], u = this.cur[i], v = this.cur[1 - i];
    s.goals++;
    s.ps[shooter.id].g++;
    const g = this.goalie(o);
    if (!en) o.gs[g.id].ga++;
    const mates = u.all.filter(p => p.id !== shooter.id);
    const assists = [];
    const r = Math.random();
    const nA = r < 0.1 ? 0 : r < 0.35 ? 1 : 2;
    for (let k = 0; k < nA && mates.length; k++) {
      const a = U.wpick(mates, x => Math.pow(x.a.pas, 2) * this.eff(s, x));
      assists.push(a); mates.splice(mates.indexOf(a), 1);
      s.ps[a.id].a++;
    }
    const sh = s.pens.length > o.pens.length;
    if (!pp) {
      u.all.forEach(p => s.ps[p.id].pm++);
      v.all.forEach(p => o.ps[p.id].pm--);
    } else {
      s.ppG++;
      const minors = o.pens.filter(x => x.kind !== 'major').sort((a, b) => a.left - b.left);
      if (minors.length) {
        const m = minors[0];
        if (m.kind === 'double' && m.left > 6) { m.left = 6; m.kind = 'minor'; }
        else o.pens.splice(o.pens.indexOf(m), 1);
      }
    }
    const tag = pp ? 'PP' : sh ? 'SH' : en ? 'EN' : (this.phase === 'ot' || this.otNum ? 'OT' : '');
    const as = assists.length ? ` (${assists.map(short).join(', ')})` : ' (ohne Vorlage)';
    const score = `${this.s[0].goals}:${this.s[1].goals}`;
    this.ev('goal', i, `TOR für ${s.team.nick}! ${score} – ${short(shooter)}${as}`, { tag, score, scorer: shooter.id, assists: assists.map(a => a.id) });
    if (this.phase === 'ot' || this.otNum) { this._finish('OT'); }
  }

  _shootout() {
    const sh = this.s.map(x => x.F.flat().filter(p => !x.out.has(p.id)).sort((a, b) => b.a.sch - a.a.sch));
    const sc = [0, 0], taken = [0, 0];
    let done = false;
    for (let r = 0; r < 30 && !done; r++) {
      for (const i of [0, 1]) {
        const s = this.s[i], o = this.s[1 - i];
        const shooter = sh[i][r % sh[i].length];
        const g = this.goalie(o);
        const p = U.clamp(0.33 * Math.pow(shooter.a.sch / 72, 1.6) * Math.pow(72 / (gRat(g) + o.gForm[o.gi]), 1.6), 0.1, 0.6);
        const hit = Math.random() < p;
        if (hit) sc[i]++;
        taken[i]++;
        this.ev('so', i, hit ? `Penalty: ${short(shooter)} (${s.team.short}) trifft! ${sc[0]}:${sc[1]}` : `Penalty: ${short(shooter)} (${s.team.short}) scheitert an ${short(g)}`, { hit });
        if (r < 3) {
          const rem = [3 - taken[0], 3 - taken[1]];
          if (sc[0] + rem[0] < sc[1] || sc[1] + rem[1] < sc[0]) { done = true; break; }
        }
      }
      if (!done && r >= 2 && sc[0] !== sc[1]) done = true;
    }
    const w = sc[0] > sc[1] ? 0 : 1;
    this.so = sc;
    this.s[w].goals++;
    this.ev('goal', w, `${this.s[w].team.nick} gewinnt das Penaltyschießen ${sc[0]}:${sc[1]}`, { tag: 'SO', score: `${this.s[0].goals}:${this.s[1].goals}` });
    this._finish('SO');
  }

  _finish(ot) {
    this.done = true;
    this.ot = ot;
    this.phase = 'end';
    const [A, B] = this.s;
    this.ev('period', null, `Spielende – ${A.team.nick} ${A.goals}:${B.goals} ${B.team.nick}${ot === 'OT' ? ' nach Verlängerung' : ot === 'SO' ? ' nach Penaltyschießen' : ''}`);
  }

  winner() { return this.s[0].goals > this.s[1].goals ? 0 : 1; }
}

/* Statistik nach Spielende auf die Spieler übertragen */
const INJ_TYPES = [
  ['Prellung', 1, 3, 30], ['Zerrung', 2, 6, 22], ['Gehirnerschütterung', 3, 12, 12], ['Schulterverletzung', 5, 16, 10],
  ['Knieverletzung', 6, 24, 9], ['Handbruch', 8, 18, 6], ['Leistenverletzung', 3, 10, 11],
];
function rollInjury() {
  const [type, a, b] = U.wpick(INJ_TYPES, x => x[3]);
  return { type, days: U.int(a, b) };
}
function applyMatchStats(m, po) {
  m.s.forEach(s => s.inj.forEach(x => {
    const p = s.team.players.find(q => q.id === x.pid);
    if (p) p.inj = { type: x.type, days: Math.max(x.days, p.inj ? p.inj.days : 0) };
  }));
  const w = m.winner();
  const SK = po ? 'pst' : 'st', GK = po ? 'pgst' : 'gst';
  m.s.forEach((s, i) => {
    s.dressed.forEach(p => {
      const g = s.ps[p.id];
      const st = p[SK] || (p[SK] = emptyStats());
      st.gp++; st.g += g.g; st.a += g.a; st.pim += g.pim; st.pm += g.pm; st.sog += g.sog;
    });
    const endG = s.goalies[s.gi];
    for (const gid in s.gs) {
      const gk = s.goalies.find(x => x.id === gid);
      const x = s.gs[gid];
      const gst = gk[GK] || (gk[GK] = emptyGStats());
      gst.gp++; gst.sa += x.sa; gst.ga += x.ga;
      if (gk === endG && i === w) gst.w++;
    }
    const conceded = m.s[1 - i].goals - (m.ot === 'SO' && w !== i ? 1 : 0);
    if (conceded === 0 && Object.keys(s.gs).length === 1) s.goalies[0][GK].so++;
  });
}

function matchResult(m) {
  return { hg: m.s[0].goals, ag: m.s[1].goals, ot: m.ot, hs: m.s[0].shots, as: m.s[1].shots };
}

function threeStars(m) {
  const list = [];
  m.s.forEach((s, i) => {
    s.dressed.forEach(p => {
      const g = s.ps[p.id];
      list.push({ p, i, v: g.g * 3 + g.a * 2 + g.pm * 0.5 + g.sog * 0.15 + Math.random() * 0.1 });
    });
    for (const gid in s.gs) {
      const gk = s.goalies.find(x => x.id === gid), x = s.gs[gid];
      list.push({ p: gk, i, v: (x.sa - x.ga) * 0.13 - x.ga * 0.6 + (x.ga === 0 && x.sa > 10 ? 3 : 0) + (m.winner() === i ? 1 : 0) });
    }
  });
  list.sort((a, b) => b.v - a.v);
  return list.slice(0, 3).map(x => {
    const s = m.s[x.i];
    let line;
    if (x.p.pos === 'G') { const g = s.gs[x.p.id]; line = `${g.sa - g.ga} Paraden, ${g.sa ? ((g.sa - g.ga) / g.sa * 100).toFixed(1) : '0.0'} %`; }
    else { const g = s.ps[x.p.id]; line = `${g.g} Tore, ${g.a} Vorlagen, ${g.pm > 0 ? '+' : ''}${g.pm}`; }
    return { name: x.p.first + ' ' + x.p.last, team: s.team.short, side: x.i, line };
  });
}
