// node tools/botmatch.mjs ROM [frames] [lvl1] [lvl2] [outdir] : bot vs bot through VS mode, prints a log.
import { boot, png } from './snap.mjs';
import { Bot } from '../public/js/bot.js';
import { BOOT, readGame, CHARACTERS } from '../public/js/sf2t.js';
const [rom, frames = 20000, l1 = 2, l2 = 2, outDir] = process.argv.slice(2);
const core = await boot(rom);
for (const [a, b] of BOOT.vs) core.frame(a, b, false);
const bots = [new Bot(0, +l1, +(process.env.SEED||1)), new Bot(1, +l2, +(process.env.SEED||1) + 1)];
let wasFight = false, shots = 0, rounds = 0;
const t = performance.now();
for (let f = 0; f < +frames; f++) {
  const a = bots[0].step(core), b = bots[1].step(core);
  core.frame(a, b, !!outDir && f % 600 === 0);
  const g = readGame(core);
  if (g.fighting && !wasFight) console.log(`f${f} round start: ${CHARACTERS[g.p[0].char]} vs ${CHARACTERS[g.p[1].char]}`);
  if (!g.fighting && wasFight) { rounds++; console.log(`f${f} round end: hp ${g.p[0].health} - ${g.p[1].health}`); }
  wasFight = g.fighting;
  const c6 = core.r8(0xc6); if (process.env.DBG && c6 !== globalThis.lc6) { console.log(" c6", f, c6.toString(16), g.select); globalThis.lc6 = c6; }
  if (outDir && f % 600 === 0 && shots < 30) png(core, `${outDir}/bb${String(shots++).padStart(2, '0')}.png`);
}
console.log('rounds', rounds, 'ms', (performance.now() - t).toFixed(0));
