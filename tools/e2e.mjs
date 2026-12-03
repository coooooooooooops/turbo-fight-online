// End-to-end check in real Chromium: ROM gate, VS Bot, and a full online match between two pages.
// Usage: TURBO_ROM=/path/sf2t.smc node tools/e2e.mjs [outdir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from '../server/server.js';
const ROM = process.env.TURBO_ROM, OUT = process.argv[2] || (await import('node:os')).tmpdir();
const server = createServer(); await new Promise(r => server.listen(8099, r));
const url = 'http://localhost:8099/';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function page(name) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
  await p.goto(url);
  await p.setInputFiles('#rom-input', ROM);
  await p.waitForSelector('#screen-menu:not([hidden])');
  return p;
}
const frames = p => p.evaluate(() => window.turbo.game ? (window.turbo.game.session ? window.turbo.game.session.frame : window.turbo.game.core.frameCount) : -1);

// 1. VS Bot
const a = await page('A');
await a.screenshot({ path: `${OUT}/e2e-menu.png` });
await a.click('[data-mode=bot]');
await a.click('#bot-go');
await a.waitForSelector('#screen-game:not([hidden])');
await a.keyboard.down('KeyA'); await a.waitForTimeout(150); await a.keyboard.up('KeyA'); // LP = confirm Ryu
await a.waitForTimeout(3000);
await a.keyboard.down('Enter'); await a.waitForTimeout(150); await a.keyboard.up('Enter');
await a.waitForTimeout(9000);
const inFight = await a.evaluate(() => window.turbo.game.core.r8(0xc6));
console.log('VS Bot: frames', await frames(a), 'screen byte', inFight.toString(16));
await a.screenshot({ path: `${OUT}/e2e-bot.png` });
await a.keyboard.press('Escape');
await a.screenshot({ path: `${OUT}/e2e-pause.png` });
await a.click('#p-quit');

// 2. Online
const b = await page('B');
// Use the local Turbo server's lobby (the default free PeerJS service is outside the test).
for (const p of [a, b]) await p.evaluate(() => { window.turbo.settings.server = location.origin; });
await a.click('[data-mode=online]');
await a.click('#online-host');
await a.waitForFunction(() => /^[A-Z0-9]{5}$/.test(document.querySelector('#online-room-code').textContent));
const code = await a.textContent('#online-room-code');
await b.click('[data-mode=online]');
await b.fill('#online-code', code);
await b.click('#online-join-form button');
await a.waitForSelector('#online-start:not([disabled])', { timeout: 20000 });
console.log('host status:', await a.textContent('#online-status'));
console.log('guest status:', await b.textContent('#online-status'));
await a.screenshot({ path: `${OUT}/e2e-lobby.png` });
await a.click('#online-start');
await Promise.all([a.waitForSelector('#screen-game:not([hidden])'), b.waitForSelector('#screen-game:not([hidden])')]);
// Each side picks a fighter and fights a bit with scripted inputs.
const press = async (p, k, ms = 120) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); };
await a.waitForTimeout(1500);
await press(a, 'ArrowRight'); await press(b, 'ArrowDown');
await press(a, 'KeyA'); await press(b, 'KeyA');
await a.waitForTimeout(2500);
await press(a, 'Enter'); await press(b, 'Enter');
await a.waitForTimeout(8000);
for (let i = 0; i < 20; i++) { await press(a, i % 2 ? 'KeyD' : 'ArrowRight', 80); await press(b, i % 3 ? 'KeyC' : 'ArrowLeft', 80); }
await a.waitForTimeout(1000);
const st = async p => p.evaluate(() => { const s = window.turbo.game.session; return { frame: s.frame, lastRemote: s.lastRemote, stats: s.stats, rtt: Math.round(s.rtt), desyncs: s.stats.desyncs || 0, hashes: [...s.hashes.entries()].slice(-5) }; });
const sa = await st(a), sb = await st(b);
console.log('host ', JSON.stringify(sa)); console.log('guest', JSON.stringify(sb));
const common = sa.hashes.filter(([f, h]) => sb.hashes.some(([g, k]) => g === f));
console.log('common checksums', common.length, 'all equal', common.every(([f, h]) => sb.hashes.find(([g]) => g === f)[1] === h));
await a.screenshot({ path: `${OUT}/e2e-online-host.png` });
await b.screenshot({ path: `${OUT}/e2e-online-guest.png` });
console.log('errors:', errors.length ? errors : 'none');
await browser.close(); server.close(); process.exit(0);
