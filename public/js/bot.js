// Turbo bot: drives a controller for either side by reading the game's RAM each frame.
// Used for "VS Bot" inside the game's V.S. BATTLE mode (and bot-vs-bot spectating).
import { BTN, SF } from './core.js';
import { readGame, ST, GROUND_Y } from './sf2t.js';

export const DIFFICULTY = [
  // reaction = frames of perception lag; the other values are probabilities per decision
  { name: 'Easy',    reaction: 26, block: 0.15, antiAir: 0.10, special: 0.15, aggro: 0.30, think: 18 },
  { name: 'Normal',  reaction: 17, block: 0.40, antiAir: 0.30, special: 0.30, aggro: 0.45, think: 12 },
  { name: 'Hard',    reaction: 11, block: 0.65, antiAir: 0.55, special: 0.45, aggro: 0.55, think: 8 },
  { name: 'Expert',  reaction: 7,  block: 0.82, antiAir: 0.75, special: 0.55, aggro: 0.60, think: 5 },
  { name: 'Turbo',   reaction: 4,  block: 0.93, antiAir: 0.90, special: 0.65, aggro: 0.65, think: 3 },
];

const P = { L: SF.LP, M: SF.MP, H: SF.HP };
const K = { L: SF.LK, M: SF.MK, H: SF.HK };
const { UP: U, DOWN: D } = BTN;

// Character ids: 0 Ryu 1 Honda 2 Blanka 3 Guile 4 Ken 5 Chun 6 Zangief 7 Dhalsim 8 Bison 9 Sagat 10 Balrog 11 Vega
const FIREBALL = new Set([0, 4, 7, 9]);
const CHARGE_BACK = new Set([1, 2, 3, 8, 10, 11]);
const CHARGE_DOWN = new Set([3, 5, 11]);

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Bot {
  constructor(side, level = 2, seed = Date.now()) {
    this.side = side;
    this.setLevel(level);
    this.rand = mulberry32(seed >>> 0);
    this.reset();
  }
  setLevel(level) { this.level = Math.max(0, Math.min(DIFFICULTY.length - 1, level)); this.cfg = DIFFICULTY[this.level]; }
  reset() {
    this.queue = []; this.hist = []; this.hold = 0; this.holdMask = 0; this.cooldown = 0;
    this.chargeBack = 0; this.chargeDown = 0; this.menu = null; this.lastFwdRight = this.side === 0;
  }

  // Returns the pad mask for this frame.
  step(core) {
    const g = readGame(core);
    this.hist.push(g);
    if (this.hist.length > 40) this.hist.shift();
    let out;
    if (g.fighting) { this.menu = null; out = this.fight(g); }
    else if (g.select) out = this.selectScreen(core);
    else { this.menu = null; this.queue.length = 0; out = 0; }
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
      for (let i = 0; i < 45; i++) this.menu.seq.push(0); // let the screen accept input
      for (const m of moves) { for (let i = 0; i < 3; i++) this.menu.seq.push(m); for (let i = 0; i < 6; i++) this.menu.seq.push(0); }
      for (let i = 0; i < 3; i++) this.menu.seq.push(SF.LP);
    }
    const m = this.menu;
    if (m.t < m.seq.length) return m.seq[m.t++];
    m.t++;
    return (m.t % 60) < 3 ? BTN.START : 0; // handicap screen: accept
  }

  // ---- fighting
  dirs(me, op) {
    if (me.x !== op.x) this.lastFwdRight = op.x > me.x;
    const F = this.lastFwdRight ? BTN.RIGHT : BTN.LEFT;
    const B = this.lastFwdRight ? BTN.LEFT : BTN.RIGHT;
    return { F, B };
  }

  trackCharge(out, g) {
    if (!g.fighting) { this.chargeBack = this.chargeDown = 0; return; }
    const me = g.p[this.side], op = g.p[1 - this.side];
    const { B } = this.dirs(me, op);
    this.chargeBack = out & B ? this.chargeBack + 1 : 0;
    this.chargeDown = out & D ? this.chargeDown + 1 : 0;
  }

  push(frames) { this.queue.push(...frames); }
  holdFor(mask, n) { this.holdMask = mask; this.hold = n; }

  fight(gNow) {
    const c = this.cfg, r = this.rand;
    const me = gNow.p[this.side];
    // Perceive the opponent with a reaction delay; our own state is always current.
    const seen = this.hist[Math.max(0, this.hist.length - 1 - c.reaction)];
    const op = seen.p[1 - this.side];
    const opNow = gNow.p[1 - this.side];
    const { F, B } = this.dirs(me, opNow);
    const dist = Math.abs(opNow.x - me.x);

    if (this.queue.length) return this.queue.shift();
    if (me.control !== 2) return 0;
    if (me.state === ST.HIT) { this.hold = 0; return B | (op.state === ST.CROUCH ? D : 0); }
    if (this.hold > 0) { this.hold--; return this.holdMask; }
    if (this.cooldown > 0) { this.cooldown--; return this.idle(me, F, B, dist); }

    const ch = me.char;
    const opDist = Math.abs(op.x - me.x);
    const opAir = op.y < GROUND_Y - 6;
    const incoming = op.proj >= 0 && Math.abs(op.proj - me.x) < 110 && ((op.proj - me.x) * (op.x - me.x) > 0);

    // 1. Projectile defence
    if (incoming) {
      const roll = r();
      if (FIREBALL.has(ch) && roll < c.special * 0.6 && me.state !== ST.JUMP) { this.push(this.fireball(F)); this.cooldown = 20; return this.queue.shift(); }
      if (roll < c.block) {
        if (dist < 170 && r() < c.aggro * 0.6) { this.push(this.jumpIn(F)); return this.queue.shift(); }
        this.holdFor(B | D, 14); return B | D;
      }
    }

    // 2. Anti-air
    if (opAir && opDist < 120 && r() < c.antiAir) {
      this.push(this.antiAir(ch, F, B)); this.cooldown = 10; return this.queue.shift();
    }

    // 3. Block pressure
    if (op.state === ST.ATTACK && opDist < 125 && r() < c.block) {
      const low = op.y >= GROUND_Y && (this.hist.at(-1 - c.reaction - 4)?.p[1 - this.side].state === ST.CROUCH || r() < 0.4);
      this.holdFor(B | (low ? D : 0), 10);
      return this.holdMask;
    }

    // 4. Think only every few frames, otherwise keep idling
    if (r() > 1 / c.think) return this.idle(me, F, B, dist);

    const roll = r();
    if (dist < 42) {
      if (roll < 0.35) { this.push([F | P.H, F | P.H, F | P.H]); }           // throw attempt
      else if (roll < 0.6) { this.push([D | K.L, 0, 0, D | K.L, 0, 0]); }    // low jabs
      else if (roll < 0.6 + c.special * 0.6) { this.push(this.closeSpecial(ch, F, B)); }
      else { this.push([P.M, P.M, 0, 0]); }
      this.cooldown = 8;
    } else if (dist < 105) {
      if (roll < 0.3) this.push([D | K.M, D | K.M, D, D]);
      else if (roll < 0.5) this.push([D | K.H, D | K.H, D, D]);                // sweep
      else if (roll < 0.62) this.push([K.H, K.H]);
      else if (roll < 0.62 + c.special * 0.5) this.push(this.midSpecial(ch, F, B));
      else if (roll < 0.62 + c.aggro * 0.5) this.push(this.jumpIn(F));
      else this.holdFor(F, 10 + Math.floor(r() * 12));
      this.cooldown = 12;
    } else {
      if (FIREBALL.has(ch) && roll < c.special) { this.push(this.fireball(F)); this.cooldown = 30; }
      else if (CHARGE_BACK.has(ch) && this.chargeBack >= 60 && (ch === 3 || ch === 8) && roll < c.special) { this.push([F, F | P.H, P.H]); this.cooldown = 30; }
      else if (roll < c.aggro) this.holdFor(F, 15 + Math.floor(r() * 25));
      else if (roll < c.aggro + 0.15) this.push(this.jumpIn(F));
      else this.holdFor(B | D, 20);
    }
    return this.queue.length ? this.queue.shift() : this.idle(me, F, B, dist);
  }

  idle(me, F, B, dist) {
    // Charge characters sit in down-back (blocks and builds charge); others drift forward.
    if (CHARGE_BACK.has(me.char) || CHARGE_DOWN.has(me.char)) return B | D;
    if (dist > 140 && this.rand() < this.cfg.aggro) return F;
    return 0;
  }

  // ---- move macros
  fireball(F) { return [D, D, D | F, D | F, F, F | P.H, P.H, 0]; }
  dragon(F) { return [F, F, D, D, D | F, D | F | P.H, P.H, 0]; }
  jumpIn(F) {
    const seq = [U | F, U | F, U | F];
    for (let i = 0; i < 18; i++) seq.push(F);
    seq.push(K.H, K.H, 0, 0, 0, 0, D | K.L, 0);
    return seq;
  }
  antiAir(ch, F, B) {
    if (ch === 0 || ch === 4 || ch === 9) return this.dragon(F);
    if (CHARGE_DOWN.has(ch) && this.chargeDown >= 50) return [U, U | K.H, K.H, 0];
    if (ch === 6) return [P.L | P.M | P.H, P.L | P.M | P.H, P.L | P.M | P.H, 0];
    return [D | P.H, D | P.H, D, D];
  }
  closeSpecial(ch, F, B) {
    switch (ch) {
      case 0: case 4: case 9: return this.dragon(F);
      case 1: case 2: return [P.L, 0, P.L, 0, P.L, 0, P.L, 0, P.L, 0, P.L, 0]; // hundred hand slap / electricity
      case 5: return [K.L, 0, K.L, 0, K.L, 0, K.L, 0, K.L, 0, K.L, 0];          // lightning legs
      case 6: return [P.L | P.M | P.H, P.L | P.M | P.H, P.L | P.M | P.H, 0];   // lariat
      case 7: return [F, D | F, D, D | B, B | P.H, P.H, 0];                    // yoga flame
      default: return this.chargeBack >= 60 ? [F, F | P.H, P.H, 0] : [D | K.M, D | K.M];
    }
  }
  midSpecial(ch, F, B) {
    switch (ch) {
      case 0: case 4: return [D, D, D | B, D | B, B, B | K.M, K.M, 0];          // hurricane kick
      case 9: return [D, D, D | F, F | K.H, K.H, 0];                           // tiger knee
      case 7: return this.fireball(F);
      case 5: case 3: case 11: return this.chargeDown >= 50 ? [U | F, U | K.M, K.M, 0] : [D | K.M, D | K.M];
      default: return this.chargeBack >= 60 ? [F, F | P.H, P.H, 0] : [D | K.M, D | K.M];
    }
  }
}
