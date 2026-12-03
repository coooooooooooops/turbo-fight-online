// Turbo bot: drives a controller for either side by reading the game's RAM each frame.
// Used for "VS Bot" inside the game's V.S. BATTLE mode (and bot-vs-bot spectating).
//
// Design: the bot behaves like a person holding a pad. It commits to a plan (walk in, back off,
// hold ground, poke, special, jump in) for a stretch of frames instead of re-deciding every frame,
// and it reacts ONCE to each thing the opponent starts (an attack, a jump, a fireball) after a
// human-like reaction delay. Difficulty changes reaction time, how often it reacts correctly,
// how quickly it makes decisions, and how often it punishes mistakes.
import { BTN, SF } from './core.js';
import { readGame, ST, GROUND_Y } from './sf2t.js';

export const DIFFICULTY = [
  // reaction: frames of perception lag. block/antiAir/punish: chance to respond to each event.
  // think: frames between decisions. special: chance a decision uses a special. aggro: forward bias.
  { name: 'Easy',    reaction: 24, block: 0.18, antiAir: 0.10, punish: 0.05, special: 0.15, aggro: 0.35, think: 30, mistakes: 0.35 },
  { name: 'Normal',  reaction: 16, block: 0.40, antiAir: 0.30, punish: 0.20, special: 0.30, aggro: 0.45, think: 22, mistakes: 0.20 },
  { name: 'Hard',    reaction: 11, block: 0.62, antiAir: 0.55, punish: 0.45, special: 0.40, aggro: 0.50, think: 16, mistakes: 0.10 },
  { name: 'Expert',  reaction: 8,  block: 0.80, antiAir: 0.75, punish: 0.70, special: 0.50, aggro: 0.55, think: 12, mistakes: 0.05 },
  { name: 'Turbo',   reaction: 5,  block: 0.92, antiAir: 0.90, punish: 0.90, special: 0.55, aggro: 0.60, think: 9,  mistakes: 0.0 },
];

const P = { L: SF.LP, M: SF.MP, H: SF.HP };
const K = { L: SF.LK, M: SF.MK, H: SF.HK };
const { UP: U, DOWN: D } = BTN;
const ALLP = P.L | P.M | P.H;

// Character ids: 0 Ryu 1 Honda 2 Blanka 3 Guile 4 Ken 5 Chun 6 Zangief 7 Dhalsim 8 Bison 9 Sagat 10 Balrog 11 Vega
const FIREBALL = new Set([0, 4, 7, 9]);
const CHARGE_BACK = new Set([1, 2, 3, 5, 8, 10, 11]);
const CHARGE_DOWN = new Set([3, 5, 8, 11]);
// Preferred poke per character: [input, reach in px, preferred spacing]
const POKE = {
  0: [D | K.M, 68, 75], 4: [D | K.M, 68, 75], 9: [K.H, 85, 90], 1: [D | K.M, 60, 70], 2: [D | P.H, 62, 70],
  3: [D | K.M, 66, 85], 5: [D | K.M, 70, 80], 6: [D | K.M, 60, 55], 7: [P.M, 125, 130], 8: [D | K.M, 70, 80],
  10: [D | P.M, 62, 65], 11: [D | P.H, 78, 85],
};
const SWEEP = { 10: D | P.H };

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// press a button mask for n frames, then release for r frames
const tap = (mask, n = 3, r = 2) => [...Array(n).fill(mask), ...Array(r).fill(0)];

export class Bot {
  constructor(side, level = 2, seed = Date.now()) {
    this.side = side;
    this.setLevel(level);
    this.rand = mulberry32(seed >>> 0);
    this.reset();
  }
  setLevel(level) { this.level = Math.max(0, Math.min(DIFFICULTY.length - 1, level)); this.cfg = DIFFICULTY[this.level]; }
  reset() {
    this.queue = []; this.hist = []; this.plan = 0; this.planT = 0; this.nextThink = 0;
    this.chargeBack = 0; this.chargeDown = 0; this.menu = null; this.lastFwdRight = this.side === 0;
    this.react = {}; this.jumpAtk = false; this.blockT = 0; this.blockLow = false; this.prevX = -1; this.stuckT = 0; this.cornered = 0; this.lastOut = 0;
  }

  // Returns the pad mask for this frame.
  step(core) {
    const g = readGame(core);
    this.hist.push(g);
    if (this.hist.length > 48) this.hist.shift();
    let out;
    if (g.fighting) { this.menu = null; out = this.fight(g); this.trackCorner(g, out); }
    else if (g.select) out = this.selectScreen(core);
    else { this.menu = null; this.queue.length = 0; this.plan = 0; this.planT = 0; out = 0; }
    this.trackCharge(out, g);
    return out;
  }

  // ---- menus. On the character select ($C6 = 0) pick a random fighter and confirm;
  // on the win/loss records screen ($C6 = 8) press a button to continue.
  selectScreen(core) {
    if (core.r8(0x00c6) !== 0) {
      this.menu = null;
      this.recordsT = (this.recordsT || 0) + 1;
      return (this.recordsT % 40) < 3 ? BTN.START : 0;
    }
    if (!this.menu) {
      const moves = [];
      const n = Math.floor(this.rand() * 12);
      for (let i = 0; i < n; i++) moves.push(this.rand() < 0.5 ? BTN.RIGHT : BTN.DOWN);
      this.menu = { t: 0, seq: [] };
      for (let i = 0; i < 100; i++) this.menu.seq.push(0); // let the screen accept input
      for (const m of moves) { for (let i = 0; i < 3; i++) this.menu.seq.push(m); for (let i = 0; i < 8; i++) this.menu.seq.push(0); }
      for (let i = 0; i < 3; i++) this.menu.seq.push(SF.LP);
    }
    const m = this.menu;
    if (m.t < m.seq.length) return m.seq[m.t++];
    m.t++;
    return (m.t % 60) < 3 ? BTN.START : 0; // handicap screen: accept
  }

  // ---- fighting
  dirs(me, op) {
    if (Math.abs(me.x - op.x) > 2) this.lastFwdRight = op.x > me.x;
    const F = this.lastFwdRight ? BTN.RIGHT : BTN.LEFT;
    const B = this.lastFwdRight ? BTN.LEFT : BTN.RIGHT;
    return { F, B };
  }

  // Holding back without moving means our back is to the wall.
  trackCorner(g, out) {
    const me = g.p[this.side];
    const { B } = this.dirs(me, g.p[1 - this.side]);
    if (out & B && me.state === ST.STAND && me.x === this.prevX) this.stuckT++; else if (!(out & B)) this.stuckT = 0;
    if (this.stuckT > 12) { this.cornered = 150; this.stuckT = 0; }
    if (this.cornered > 0) this.cornered--;
    this.prevX = me.x;
  }

  trackCharge(out, g) {
    if (!g.fighting) { this.chargeBack = this.chargeDown = 0; return; }
    const { B } = this.dirs(g.p[this.side], g.p[1 - this.side]);
    this.chargeBack = out & B ? this.chargeBack + 1 : 0;
    this.chargeDown = out & D ? this.chargeDown + 1 : 0;
  }

  // Look at the opponent as we saw them `reaction` frames ago; fire one-shot events on changes.
  perceive() {
    const c = this.cfg, r = this.rand, o = 1 - this.side;
    const n = this.hist.length;
    const seen = this.hist[Math.max(0, n - 1 - c.reaction)].p[o];
    const before = this.hist[Math.max(0, n - 2 - c.reaction)].p[o];
    const ev = this.react;
    if (seen.state === ST.ATTACK && before.state !== ST.ATTACK) { ev.block = r() < c.block; ev.wasCrouch = before.state === ST.CROUCH; }
    if (seen.state !== ST.ATTACK && before.state === ST.ATTACK) ev.punish = r() < c.punish;
    if (seen.state === ST.JUMP && before.state !== ST.JUMP) ev.aa = r() < c.antiAir;
    if (seen.state !== ST.JUMP) ev.aa = false;
    if (seen.proj >= 0 && before.proj < 0) ev.proj = r() < Math.max(c.block, c.antiAir);
    if (seen.proj < 0) ev.proj = false;
    return seen;
  }

  fight(gNow) {
    const c = this.cfg, r = this.rand, ev = this.react;
    const me = gNow.p[this.side];
    const op = this.perceive();
    const { F, B } = this.dirs(me, gNow.p[1 - this.side]);
    this._F = F; this._B = B;
    this.idleDist = Math.abs(gNow.p[1 - this.side].x - me.x);
    const dist = Math.abs(gNow.p[1 - this.side].x - me.x);
    const seenDist = Math.abs(op.x - me.x);
    const ch = me.char;
    const [poke, reach, spacing] = POKE[ch] || POKE[0];

    // Committed inputs (special motions, attacks) finish first, like a real player mid-motion.
    if (this.queue.length) return this.queue.shift();
    if (me.control !== 2) { this.plan = 0; this.planT = 0; return 0; }

    // In the air: attack on the way down when close enough (jump-in).
    if (me.state === ST.JUMP) {
      if (this.jumpAtk && me.y > GROUND_Y - 48 && dist < 90) { this.jumpAtk = false; this.queue.push(...tap(r() < 0.6 ? K.H : P.H, 3, 0)); return this.queue.shift(); }
      return this.planT-- > 0 ? this.plan & (BTN.LEFT | BTN.RIGHT) : 0;
    }
    this.jumpAtk = false;

    // Being hit or blocking: keep holding back (crouched if we were blocking low).
    if (me.state === ST.HIT) return B | (this.blockLow ? D : 0);

    // ---- reactions, each decided once per opponent action
    const incoming = op.proj >= 0 && Math.abs(op.proj - me.x) < 150 && (op.proj - me.x) * (op.x - me.x) > 0;
    if (incoming && ev.proj) {
      const pd = Math.abs(op.proj - me.x);
      if (FIREBALL.has(ch) && pd > 70 && r() < c.special * 0.5) { ev.proj = false; return this.commit(this.fireball(F), 0); }
      if (pd > 60 && pd < 120 && seenDist < 200 && r() < c.aggro * 0.25) { ev.proj = false; return this.commit(this.jump(F), 0); }
      this.blockLow = true; return B | D;
    }
    if (op.y < GROUND_Y - 8 && ev.aa && seenDist < 140) {
      ev.aa = false;
      if (seenDist > 25) return this.commit(this.antiAir(ch, F, B), 8);
    }
    if (op.state === ST.ATTACK && seenDist < reach + 55) {
      if (ev.block) { this.blockLow = ev.wasCrouch || r() < 0.3; return B | (this.blockLow ? D : 0); }
    }
    if (ev.punish && seenDist < reach + 6 && op.state !== ST.JUMP) {
      ev.punish = false;
      return this.commit(seenDist < 42 && r() < 0.5 ? this.closeSpecial(ch, F, B) : tap(seenDist < 40 ? D | P.H : poke), 6);
    }
    this.blockLow = false;

    // ---- continue the current plan
    if (this.planT > 0) { this.planT--; return this.plan; }
    if (this.nextThink > 0) { this.nextThink--; return this.idle(ch, B, D); }
    this.nextThink = Math.round(c.think * (0.6 + r() * 0.8));

    // ---- decide something new
    const roll = r();
    const mistake = r() < c.mistakes;
    if (dist < 42) {                                  // point blank
      if (roll < 0.28) return this.commit(tap(F | P.H, 3, 4), 10);                 // throw
      if (roll < 0.5) return this.commit([...tap(D | K.L, 2, 4), ...tap(D | K.L, 2, 4)], 6);
      if (roll < 0.5 + c.special * 0.5) return this.commit(this.closeSpecial(ch, F, B), 10);
      if (roll < 0.85) return this.walk(B, 10, 18);
      return this.commit(tap(P.M, 3, 6), 8);
    }
    if (dist < reach + 8) {                           // in poke range
      if (roll < 0.5 && !mistake) return this.commit(tap(roll < 0.32 ? poke : (SWEEP[ch] || D | K.H), 3, 6), 8);
      if (roll < 0.5 + c.special * 0.4) return this.commit(this.midSpecial(ch, F, B), 10);
      if (roll < 0.78) return this.walk(B, 6, 16);   // step out and fish for whiffs
      if (roll < 0.9) return this.walk(F, 6, 12);
      return this.hold(this.idle(ch, B, D), 10, 22);
    }
    if (dist < 160) {                                 // mid range: footsies
      if (FIREBALL.has(ch) && roll < c.special * 0.7) return this.commit(this.fireball(F), 20);
      if (CHARGE_BACK.has(ch) && this.chargeBack > 50 && roll < c.special * 0.7) return this.commit(this.chargeMove(ch, F), 20);
      if (dist > 70 && dist < 140 && roll < 0.12 + c.aggro * 0.12) return this.commit(this.jump(F), 0);
      if (roll < 0.62 + c.aggro * 0.2) return this.walk(F, 10, 26);
      if (roll < 0.88) return this.walk(B, 6, 16);
      return this.hold(this.idle(ch, B, D), 10, 26);
    }
    // far
    if (FIREBALL.has(ch) && roll < c.special * 1.1) return this.commit(this.fireball(F), 24);
    if (CHARGE_BACK.has(ch) && this.chargeBack > 50 && (ch === 3 || ch === 8) && roll < c.special) return this.commit(this.chargeMove(ch, F), 24);
    if (roll < 0.6 + c.aggro * 0.5) return this.walk(F, 18, 44);
    return this.hold(this.idle(ch, B, D), 14, 30);
  }

  // Run a fixed input list, then pause `rest` frames before the next decision.
  commit(seq, rest) { this.queue.push(...seq); this.nextThink = rest; this.planT = 0; if (seq === this._jumpSeq) this.jumpAtk = true; return this.queue.shift(); }
  walk(dir, lo, hi) {
    if (this.cornered && dir === this._B) {
      // back to the wall: jump out or push forward
      if (this.rand() < 0.35) return this.commit(this.jump(this._F), 0);
      return this.hold(this._F, lo, hi);
    }
    return this.hold(dir, lo, hi);
  }
  hold(mask, lo, hi) { this.plan = mask; this.planT = lo + Math.floor(this.rand() * (hi - lo)); return mask; }
  // Standing still: chargers keep their charge while they wait.
  idle(ch, B, D_) {
    if (this.cornered) return ch === 3 ? B | D_ : 0;
    // Chargers sit in down-back up close (blocks low and builds both charges); at range they stand.
    if (CHARGE_BACK.has(ch) || CHARGE_DOWN.has(ch)) return this.idleDist < 130 ? B | D_ : 0;
    return 0;
  }

  // ---- move macros
  fireball(F) { return [D, D, D | F, D | F, F, F | P.H, F | P.H, 0, 0, 0]; }
  dragon(F) { return [F, F, 0, D, D, D | F, D | F | P.H, P.H, 0, 0]; }
  jump(F) {
    const seq = [U | F, U | F, U | F];
    for (let i = 0; i < 14; i++) seq.push(F);
    this._jumpSeq = seq;
    return seq;
  }
  chargeMove(ch, F) {
    if (ch === 1) return [F, F | P.H, P.H, 0, 0];      // headbutt
    if (ch === 2) return [F, F | P.H, P.H, 0, 0];      // rolling attack
    if (ch === 3) return [F, F | P.M, P.M, 0, 0];      // sonic boom
    if (ch === 8) return [F, F | P.H, P.H, 0, 0];      // psycho crusher
    if (ch === 10) return [F, F | P.H, P.H, 0, 0];     // dash punch
    if (ch === 11) return [F, F | P.H, P.H, 0, 0];     // rolling crystal flash
    return [F, F | K.M, K.M, 0, 0];                    // Chun: spinning bird
  }
  antiAir(ch, F, B) {
    if (ch === 0 || ch === 4 || ch === 9) return this.dragon(F);
    if (CHARGE_DOWN.has(ch) && this.chargeDown >= 45) return [U, U | K.H, K.H, 0, 0];
    if (ch === 6) return tap(ALLP, 3, 2);
    if (ch === 7) return tap(D | P.H, 3, 4);
    return tap(D | P.H, 3, 4);
  }
  closeSpecial(ch, F, B) {
    switch (ch) {
      case 0: case 4: case 9: return this.dragon(F);
      case 1: return [P.L, 0, P.L, 0, P.L, 0, P.L, 0, P.L, 0, P.L, 0, 0];        // hundred hand slap
      case 2: return [P.M, 0, P.M, 0, P.M, 0, P.M, 0, P.M, 0, P.M, 0, 0];        // electricity
      case 5: return [K.L, 0, K.L, 0, K.L, 0, K.L, 0, K.L, 0, K.L, 0, 0];        // lightning legs
      case 6: return tap(ALLP, 3, 4);                                            // lariat
      case 7: return [F, D | F, D, D | B, B | P.H, P.H, 0, 0];                   // yoga flame
      default: return this.chargeBack >= 50 ? this.chargeMove(ch, F) : tap(D | P.M, 3, 5);
    }
  }
  midSpecial(ch, F, B) {
    switch (ch) {
      case 0: case 4: return [D, D, D | B, D | B, B, B | K.M, K.M, 0, 0];         // hurricane kick
      case 9: return [D, D, D | F, F | K.H, K.H, 0, 0];                          // tiger knee
      case 7: return this.fireball(F);                                           // yoga fire
      case 3: case 5: case 11: case 8: return this.chargeDown >= 45 ? [U | F, U | K.M, K.M, 0, 0] : tap(POKE[ch][0], 3, 5);
      default: return this.chargeBack >= 50 ? this.chargeMove(ch, F) : tap(POKE[ch]?.[0] ?? D | K.M, 3, 5);
    }
  }
}
