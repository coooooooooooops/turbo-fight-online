// Two emulators + two rollback sessions over a simulated lossy, laggy network.
// Requires TURBO_ROM=/path/to/your/sf2t.smc (the ROM is never part of the repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRom, makeCore } from './helpers.mjs';
import { RollbackSession } from '../public/js/netplay.js';
import { Bot } from '../public/js/bot.js';
import { BOOT } from '../public/js/sf2t.js';

function makeNet(minLat, maxLat, loss, seed = 7) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const queue = []; let now = 0;
  return {
    link(to, reliable) {
      return msg => {
        if (!reliable && rnd() < loss) return;
        const copy = JSON.parse(JSON.stringify(msg));
        queue.push({ at: now + minLat + Math.floor(rnd() * (maxLat - minLat + 1)), to, msg: copy, seq: queue.length });
      };
    },
    tick() { now++; for (let i = 0; i < queue.length;) { if (queue[i].at <= now) { const q = queue.splice(i, 1)[0]; q.to.receive(q.msg); } else i++; } },
  };
}

async function runMatch({ frames, minLat, maxLat, loss, delay, corruptAt = -1 }) {
  const cores = [await makeCore(), await makeCore()];
  for (const c of cores) for (const [a, b] of BOOT.vs) c.frame(a, b, false);
  const net = makeNet(minLat, maxLat, loss);
  const sessions = [];
  const proxies = [{ receive: m => sessions[0].receive(m) }, { receive: m => sessions[1].receive(m) }];
  for (const side of [0, 1]) {
    sessions[side] = new RollbackSession({
      core: cores[side], side, delay, maxRollback: 10,
      send: net.link(proxies[1 - side], false), sendReliable: net.link(proxies[1 - side], true),
    });
  }
  const bots = [new Bot(0, 3, 11), new Bot(1, 3, 22)];
  let desyncs = 0; sessions.forEach(s => (s.onDesync = () => desyncs++));
  let ticks = 0, resynced = 0;
  sessions.forEach(s => (s.onResynced = () => resynced++));
  while (Math.min(sessions[0].frame, sessions[1].frame) < frames && ticks < frames * 3) {
    for (const side of [0, 1]) {
      const s = sessions[side];
      s.setLocalInput(bots[side].step(cores[side]));
      s.advance(false);
    }
    if (ticks === corruptAt) {
      // Flip a bit of P2 health on the guest only, in live RAM and in its rollback buffers.
      cores[1].wram()[0x0836] ^= 0x10;
      const o = cores[1].stateRamOffset();
      for (const st of sessions[1].states.values()) st[o + 0x0836] ^= 0x10;
    }
    net.tick(); ticks++;
  }
  // Drain: stop producing new frames and let all inputs arrive, then resolve rollbacks.
  for (let k = 0; k < 200; k++) { net.tick(); for (const s of sessions) { s.sendInputs(); if (s.rollbackTo !== null) s.doRollback(); } }
  return { sessions, cores, desyncs, ticks, resynced };
}

test('rollback netplay stays in sync under latency and packet loss', { skip: !hasRom && 'set TURBO_ROM', timeout: 600000 }, async () => {
  const { sessions, cores, desyncs, ticks } = await runMatch({ frames: 6000, minLat: 3, maxLat: 9, loss: 0.15, delay: 2 });
  const [a, b] = sessions;
  console.log('frames', a.frame, b.frame, 'ticks', ticks, 'stats', a.stats, b.stats);
  assert.equal(desyncs, 0, 'no desync detected');
  assert.ok(a.stats.rollbacks > 0, 'rollbacks actually happened');
  // Bring both to the same frame and compare full RAM.
  const target = Math.min(a.frame, b.frame);
  for (const s of sessions) { assert.ok(s.lastRemote >= target - 1); }
  const A = a.states.get(target) ? a.core.stateHash(a.states.get(target)) : null;
  const B = b.states.get(target) ? b.core.stateHash(b.states.get(target)) : null;
  if (a.frame === b.frame) assert.equal(cores[0].ramHash(), cores[1].ramHash(), 'final RAM identical');
  else if (A !== null && B !== null) assert.equal(A, B);
  assert.ok(ticks < 6000 * 1.3, 'not stalling excessively');
});

test('desync is detected and repaired by host resync', { skip: !hasRom && 'set TURBO_ROM', timeout: 600000 }, async () => {
  const { sessions, cores, desyncs, resynced } = await runMatch({ frames: 2500, minLat: 2, maxLat: 5, loss: 0.05, delay: 2, corruptAt: 1200 });
  console.log('desyncs', desyncs, 'resynced', resynced, 'frames', sessions[0].frame, sessions[1].frame);
  assert.ok(desyncs >= 1, 'desync detected');
  assert.ok(resynced >= 2, 'both sides resynced');
  const [a, b] = sessions;
  const common = [...a.hashes.keys()].filter(f => b.hashes.has(f) && f > 1300);
  assert.ok(common.length >= 5, 'checksums kept flowing after resync');
  for (const f of common) assert.equal(a.hashes.get(f), b.hashes.get(f), `frame ${f} checksum`);
  assert.equal(desyncs, 2, 'exactly one desync event per side, none after recovery');
});
