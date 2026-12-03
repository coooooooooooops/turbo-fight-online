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
