// Player profile + stats. Stored locally now; CloudSync is the placeholder to wire up later.
import { readGame, CHARACTERS } from './sf2t.js';
import { emblem } from './pixel.js';

const KEY = 'turbo.profile';
export const AVATAR_GLYPHS = ['bolt', 'fist', 'star', 'flame', 'wave', 'crown', 'skull', 'moon'];
export const AVATAR_COLORS = ['#e02818', '#f88818', '#f8d830', '#48c838', '#3870f8', '#58d8f8', '#a050e8', '#f8f8f8'];
export const RANKS = [
  { name: 'Rookie', at: 0 }, { name: 'Street Fighter', at: 5 }, { name: 'Warrior', at: 15 },
  { name: 'Champion', at: 35 }, { name: 'Grand Master', at: 75 }, { name: 'Turbo Legend', at: 150 },
];

const blankStats = () => ({
  playMs: 0,
  rounds: { w: 0, l: 0 },
  matches: { w: 0, l: 0 },
  byMode: { arcade: { w: 0, l: 0 }, bot: { w: 0, l: 0 }, online: { w: 0, l: 0 }, local: { played: 0 } },
  byLevel: Array.from({ length: 5 }, () => ({ w: 0, l: 0 })),
  chars: {},          // id -> { picked, w, l }
  streak: 0, bestStreak: 0,
});

function blankProfile() {
  const id = (crypto.randomUUID && crypto.randomUUID()) || String(Math.random()).slice(2);
  return {
    version: 1, id, name: 'Player', avatar: { glyph: 'bolt', color: AVATAR_COLORS[0] },
    createdAt: Date.now(), updatedAt: Date.now(), stats: blankStats(), history: [],
    sync: { provider: null, lastSyncedAt: null },
  };
}

export class ProfileStore extends EventTarget {
  constructor() {
    super();
    let p = null;
    try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    this.p = p && p.version === 1 ? { ...blankProfile(), ...p, stats: { ...blankStats(), ...p.stats } } : blankProfile();
  }
  get() { return this.p; }
  save() {
    this.p.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(this.p)); } catch {}
    this.dispatchEvent(new Event('change'));
    CloudSync.schedulePush(this.p);
  }
  update(fn) { fn(this.p); this.save(); }
  resetStats() { this.update(p => { p.stats = blankStats(); p.history = []; }); }

  rank() {
    const w = this.p.stats.matches.w;
    let i = 0; while (i + 1 < RANKS.length && w >= RANKS[i + 1].at) i++;
    const next = RANKS[i + 1];
    return { ...RANKS[i], index: i, next, progress: next ? (w - RANKS[i].at) / (next.at - RANKS[i].at) : 1 };
  }

  recordRound(won) { this.update(p => { p.stats.rounds[won ? 'w' : 'l']++; }); }
  recordMatch({ mode, won, me, opp, score, level }) {
    this.update(p => {
      const s = p.stats;
      if (mode === 'local') { s.byMode.local.played++; }
      else {
        s.matches[won ? 'w' : 'l']++;
        if (s.byMode[mode]) s.byMode[mode][won ? 'w' : 'l']++;
        if (mode === 'bot' && level != null) s.byLevel[level][won ? 'w' : 'l']++;
        s.streak = won ? s.streak + 1 : 0;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        const c = (s.chars[me] ||= { picked: 0, w: 0, l: 0 });
        c.picked++; c[won ? 'w' : 'l']++;
      }
      p.history.unshift({ at: Date.now(), mode, me, opp, won, score, level });
      p.history.length = Math.min(p.history.length, 30);
    });
  }
  addPlayTime(ms) { this.p.stats.playMs += ms; try { localStorage.setItem(KEY, JSON.stringify(this.p)); } catch {} }
  exportJson() { return JSON.stringify(this.p, null, 2); }
}

/**
 * CloudSync — PLACEHOLDER. Turbo works fully offline; plug a backend in here later
 * (e.g. Supabase / Firebase / your own API). See docs/PROFILES.md for the data shape.
 * Everything the UI needs is behind these five members.
 */
export const CloudSync = {
  provider: null,                 // e.g. 'supabase'
  isConfigured() { return false; },
  isSignedIn() { return false; },
  async signIn() { throw new Error('Cloud sync is not set up yet.'); },
  async signOut() {},
  async pull() { return null; },  // -> remote profile or null; merge in ProfileStore
  async push(profile) {},         // upload the profile JSON
  schedulePush(profile) { if (this.isSignedIn()) { clearTimeout(this._t); this._t = setTimeout(() => this.push(profile).catch(() => {}), 2000); } },
};

// Watches game RAM and turns round/match outcomes into profile stats for the local human.
export class MatchTracker {
  constructor({ store, mode, side, level, onEvent }) {
    this.store = store; this.mode = mode; this.side = side; this.level = level;
    this.onEvent = onEvent || (() => {});
    this.wasFighting = false; this.offFor = 0; this.pending = null;
    this.score = [0, 0]; this.chars = [null, null];
  }
  update(core) {
    const g = readGame(core);
    if (g.select) { this.score = [0, 0]; }
    if (g.fighting) {
      this.chars = [g.p[0].char, g.p[1].char];
      if (!this.wasFighting) this.pending = null;
      this.offFor = 0;
      this.wasFighting = true;
      return;
    }
    if (this.wasFighting) {
      // Round over: wait a little so a rollback can't flip the result.
      if (!this.pending) this.pending = { h: [g.p[0].health, g.p[1].health] };
      if (++this.offFor < 20) return;
      this.wasFighting = false;
      const [h0, h1] = this.pending.h; this.pending = null;
      if (h0 === h1) return; // draw / double KO
      const winner = h0 > h1 ? 0 : 1;
      this.score[winner]++;
      const you = this.side;
      if (you != null && this.mode !== 'local') this.store.recordRound(winner === you);
      this.onEvent({ type: 'round', winner, score: [...this.score] });
      if (this.score[winner] >= 2) {
        const me = you ?? 0;
        const result = { mode: this.mode, won: winner === me, me: this.chars[me], opp: this.chars[1 - me], score: `${this.score[me]}-${this.score[1 - me]}`, level: this.level };
        if (you != null || this.mode === 'local') this.store.recordMatch(result);
        this.onEvent({ type: 'match', winner, ...result });
        this.score = [0, 0];
      }
    }
  }
}

export function charName(id) { return CHARACTERS[id] ?? '—'; }

export function avatarSvg(av, size = 64) {
  const a = av || {};
  return emblem(AVATAR_GLYPHS.includes(a.glyph) ? a.glyph : 'bolt', AVATAR_COLORS.includes(a.color) ? a.color : AVATAR_COLORS[0], size);
}
