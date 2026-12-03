import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRom, makeCore } from './helpers.mjs';

test('emulation is deterministic and save states round-trip', { skip: !hasRom && 'set TURBO_ROM' }, async () => {
  const a = await makeCore(), b = await makeCore();
  for (let i = 0; i < 900; i++) { const p = (i * 2654435761) >>> 20 & 0xfff; a.frame(p, 0, false); b.frame(p, 0, false); }
  assert.equal(a.ramHash(), b.ramHash());
  const st = a.saveState(); const h = a.ramHash();
  for (let i = 0; i < 100; i++) a.frame(0, 0, false);
  a.loadState(st); assert.equal(a.ramHash(), h);
});

test('every game speed boots into V.S. character select and arcade', { skip: !hasRom && 'set TURBO_ROM', timeout: 120000 }, async () => {
  const { bootScript, readGame } = await import('../public/js/sf2t.js');
  for (const speed of ['normal', 't0', 't1', 't2', 't3', 't4']) {
    const core = await makeCore();
    for (const [a, b] of bootScript('vs', speed)) core.frame(a, b, false);
    assert.ok(readGame(core).select, `V.S. select reached at speed ${speed}`);
  }
});
