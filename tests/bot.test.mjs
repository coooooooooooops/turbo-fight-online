// Bot sanity: plays real rounds through the V.S. BATTLE menus, and difficulty matters.
// Requires TURBO_ROM=/path/to/your/sf2t.smc
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRom, makeCore } from './helpers.mjs';
import { Bot } from '../public/js/bot.js';
import { BOOT, readGame } from '../public/js/sf2t.js';

async function match(l1, l2, frames) {
  const core = await makeCore();
  for (const [a, b] of BOOT.vs) core.frame(a, b, false);
  const bots = [new Bot(0, l1, 5), new Bot(1, l2, 6)];
  let was = false; const wins = [0, 0]; const chars = new Set();
  for (let f = 0; f < frames; f++) {
    core.frame(bots[0].step(core), bots[1].step(core), false);
    const g = readGame(core);
    if (g.fighting) chars.add(g.p[0].char + '/' + g.p[1].char);
    if (was && !g.fighting) { if (g.p[0].health > g.p[1].health) wins[0]++; else if (g.p[1].health > g.p[0].health) wins[1]++; }
    was = g.fighting;
  }
  return { wins, chars };
}

test('Turbo-level bot beats Easy bot and both navigate menus', { skip: !hasRom && 'set TURBO_ROM', timeout: 300000 }, async () => {
  const { wins, chars } = await match(4, 0, 40000);
  console.log('wins', wins, 'matchups', [...chars]);
  assert.ok(wins[0] + wins[1] >= 8, 'many rounds were played');
  assert.ok(wins[0] > wins[1] * 3, 'harder bot wins clearly');
  assert.ok(chars.size >= 2, 'bots re-pick characters between matches');
});
