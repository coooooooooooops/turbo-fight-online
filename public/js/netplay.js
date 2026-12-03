// Turbo rollback netcode (GGPO-style) for two players.
//
// Both peers run the same deterministic emulator from the same ROM. Each frame a peer
// sends its local input (with redundancy, over an unreliable channel). Missing remote
// input is predicted (repeat last known); when the real input arrives and differs, the
// session rewinds to the first wrong frame via a save state and re-simulates silently.

export class RollbackSession {
  /**
   * @param {object} o
   * @param {import('./core.js').TurboCore} o.core
   * @param {0|1} o.side        which controller port is local (0 = P1 / host)
   * @param {number} o.delay    local input delay in frames (reduces rollbacks)
   * @param {number} o.maxRollback  how many frames we may run ahead of confirmed input
   * @param {(msg:object)=>void} o.send     unreliable sender
   * @param {(msg:object)=>void} [o.sendReliable]
   */
  constructor(o) {
    this.core = o.core;
    this.side = o.side;
    this.delay = o.delay ?? 2;
    this.maxRollback = o.maxRollback ?? 10;
    this.send = o.send;
    this.sendReliable = o.sendReliable || o.send;
    this.onDesync = o.onDesync || (() => {});
    this.onResynced = o.onResynced || (() => {});
    this.epoch = 0;
    this.pool = Array.from({ length: this.maxRollback + 3 }, () => new Uint8Array(this.core.stateSize));
    this.stats = { rollbacks: 0, rolledFrames: 0, stalls: 0, maxRoll: 0 };
    this.rtt = 0;
    this.advHist = [];
    this.lastPingAt = 0;
    this.resetAt(0);
  }

  resetAt(frame) {
    this.frame = frame;           // next frame to simulate
    this.local = new Map();       // frame -> mask
    this.remote = new Map();      // frame -> mask (confirmed)
    this.predicted = new Map();   // frame -> mask we assumed for remote
    this.states = new Map();      // frame -> state buffer (before simulating frame)
    this.hashes = new Map();      // frame -> ram hash after confirmed frame
    this.lastRemote = frame - 1;  // highest frame with contiguous remote input
    this.remoteAck = frame - 1;   // highest of our frames the peer has
    this.remoteFrame = frame;
    this.rollbackTo = null;
    this.paused = false;
    this.peerHashes = new Map();
    this.nextHash = Math.ceil((frame + 1) / 60) * 60;
    for (let f = frame; f < frame + this.delay; f++) this.local.set(f, 0);
  }

  // Call once per tick with the local controller state, then call advance().
  setLocalInput(mask) {
    const f = this.frame + this.delay;
    if (!this.local.has(f)) this.local.set(f, mask & 0xffff);
  }

  // Frames we are ahead of the last confirmed remote input.
  get ahead() { return this.frame - (this.lastRemote + 1); }
  canAdvance() { return !this.paused && this.ahead < this.maxRollback; }

  // Should we skip this tick so the other side can catch up? (time synchronisation)
  shouldWait() {
    if (this.advHist.length < 30) return false;
    const avg = this.advHist.reduce((a, b) => a + b, 0) / this.advHist.length;
    if (avg > 1.2 && this.frame % 20 === 0) { this.advHist.length = 0; return true; }
    return false;
  }

  /** Simulates one frame (after any needed rollback). Returns false when stalled. */
  advance(render = true) {
    if (this.rollbackTo !== null) this.doRollback();
    if (!this.canAdvance()) { this.stats.stalls++; this.sendInputs(); return false; }
    this.checkpoint();
    this.simulate(this.frame, render);
    this.frame++;
    this.sendInputs();
    this.gc();
    return true;
  }

  doRollback() {
    const from = this.rollbackTo;
    this.rollbackTo = null;
    const st = this.states.get(from);
    if (!st) return; // already garbage collected (should not happen)
    this.core.loadState(st);
    const n = this.frame - from;
    this.stats.rollbacks++; this.stats.rolledFrames += n; this.stats.maxRoll = Math.max(this.stats.maxRoll, n);
    for (let f = from; f < this.frame; f++) this.simulate(f, false);
  }

  inputFor(f) {
    if (this.remote.has(f)) return this.remote.get(f);
    return this.remote.get(this.lastRemote) ?? 0; // prediction: repeat last confirmed input
  }

  simulate(f, render) {
    let buf = this.states.get(f);
    if (!buf) { buf = this.pool.pop() || new Uint8Array(this.core.stateSize); this.states.set(f, buf); }
    this.core.saveStateInto(buf);
    const r = this.inputFor(f);
    this.predicted.set(f, r);
    const l = this.local.get(f) ?? 0;
    if (this.side === 0) this.core.frame(l, r, render); else this.core.frame(r, l, render);
  }

  // Checksum the state after every 60th frame once its inputs are final on both sides.
  checkpoint() {
    while (this.nextHash + 1 < this.frame && this.nextHash <= this.lastRemote) {
      const f = this.nextHash; this.nextHash += 60;
      const st = this.states.get(f + 1);
      if (!st) continue;
      const h = this.core.stateHash(st);
      this.hashes.set(f, h);
      this.sendReliable({ t: 'h', e: this.epoch, f, h });
      this.checkHash(f);
    }
  }

  gc() {
    const keepFrom = Math.min(this.lastRemote + 1, this.frame) - 1;
    for (const f of this.states.keys()) if (f < keepFrom) { this.pool.push(this.states.get(f)); this.states.delete(f); }
    const old = this.frame - 600;
    for (const m of [this.local, this.predicted]) for (const f of m.keys()) if (f < old) m.delete(f);
    for (const f of this.remote.keys()) if (f < old && f < this.lastRemote) this.remote.delete(f);
    for (const f of this.hashes.keys()) if (f < old) this.hashes.delete(f);
  }

  sendInputs() {
    const start = Math.max(this.remoteAck + 1, this.frame + this.delay - 48);
    const end = this.frame + this.delay; // inclusive
    const i = [];
    for (let f = start; f <= end; f++) { const v = this.local.get(f); if (v === undefined) break; i.push(v); }
    this.send({ t: 'i', e: this.epoch, s: start, i, a: this.lastRemote, f: this.frame });
    const now = Date.now();
    if (now - this.lastPingAt > 1000) { this.lastPingAt = now; this.send({ t: 'ping', at: now }); }
  }

  /** Feed every message received from the peer here. */
  receive(m) {
    switch (m.t) {
      case 'i': {
        if (m.e !== this.epoch) return;
        if (m.a > this.remoteAck) this.remoteAck = m.a;
        this.remoteFrame = m.f;
        for (let k = 0; k < m.i.length; k++) {
          const f = m.s + k;
          if (f <= this.lastRemote || this.remote.has(f)) continue;
          this.remote.set(f, m.i[k]);
          if (f < this.frame && this.predicted.has(f) && this.predicted.get(f) !== m.i[k]) {
            if (this.rollbackTo === null || f < this.rollbackTo) this.rollbackTo = f;
          }
        }
        while (this.remote.has(this.lastRemote + 1)) this.lastRemote++;
        // Time sync: how far ahead of the peer we are, compensating for half the RTT.
        const adv = this.frame - (m.f + (this.rtt / 2) / (1000 / 60));
        this.advHist.push(adv); if (this.advHist.length > 60) this.advHist.shift();
        break;
      }
      case 'ping': this.send({ t: 'pong', at: m.at }); break;
      case 'pong': this.rtt = this.rtt ? this.rtt * 0.8 + (Date.now() - m.at) * 0.2 : Date.now() - m.at; break;
      case 'h': if (m.e === this.epoch) { this.peerHashes = this.peerHashes || new Map(); this.peerHashes.set(m.f, m.h); this.checkHash(m.f); } break;
      case 'resync': this.applyResync(m); break;
      case 'resync-ok': if (m.e === this.epoch && this.pendingResync) { this.pendingResync = null; this.paused = false; this.onResynced(); } break;
    }
  }

  checkHash(f) {
    const mine = this.hashes.get(f), theirs = this.peerHashes && this.peerHashes.get(f);
    if (mine === undefined || theirs === undefined) return;
    this.peerHashes.delete(f);
    if (mine !== theirs) {
      this.stats.desyncs = (this.stats.desyncs || 0) + 1;
      this.onDesync(f);
      if (this.side === 0 && !this.pendingResync) this.startResync();
    }
  }

  // Host-authoritative recovery: host pauses and ships its current state to the guest.
  startResync() {
    if (this.rollbackTo !== null) this.doRollback();
    this.epoch++;
    const state = this.core.saveState();
    // Reset now, not when the guest confirms: the guest resumes as soon as it has the state,
    // and inputs it sends in the new epoch must not be thrown away by a later reset.
    this.resetAt(this.frame);
    this.paused = true;
    this.pendingResync = { frame: this.frame };
    this.sendReliable({ t: 'resync', e: this.epoch, frame: this.frame, state: toB64(state) });
  }
  applyResync(m) {
    this.epoch = m.e;
    this.core.loadState(fromB64(m.state));
    this.resetAt(m.frame);
    this.peerHashes = new Map();
    this.sendReliable({ t: 'resync-ok', e: this.epoch });
    this.onResynced();
  }
}

export function toB64(u8) {
  if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u;
}
