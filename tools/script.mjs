// Dev tool: node tools/script.mjs ROM OUTDIR "seq"  where seq = "START*2,wait*120,..." ; snapshot via "snap:name"
import { boot, png } from './snap.mjs';
import { BTN } from '../public/js/core.js';
import fs from 'node:fs';
export async function run(rom, outDir, seq, core) {
  core = core || await boot(rom);
  for (const step of seq.split(',').map(s => s.trim()).filter(Boolean)) {
    if (step.startsWith('snap:')) { png(core, `${outDir}/${step.slice(5)}.png`); continue; }
    if (step.startsWith('save:')) { fs.writeFileSync(`${outDir}/${step.slice(5)}.state`, core.saveState()); continue; }
    if (step.startsWith('load:')) { core.loadState(new Uint8Array(fs.readFileSync(`${outDir}/${step.slice(5)}.state`))); continue; }
    let [btns, n] = step.split('*'); n = +(n || 1);
    const [a, b] = btns.split('/');
    const mask = s => (s && s !== 'wait') ? s.split('+').reduce((m, k) => m | BTN[k], 0) : 0;
    const p1 = mask(a), p2 = mask(b);
    for (let i = 0; i < n; i++) core.frame(p1, p2, true);
    if (p1 || p2) for (let i = 0; i < 4; i++) core.frame(0, 0, true); // release
  }
  return core;
}
if (process.argv[1].endsWith('script.mjs')) await run(process.argv[2], process.argv[3], process.argv[4]);
