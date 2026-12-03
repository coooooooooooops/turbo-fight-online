import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const { createServer } = await import('../server/server.js');
const server = createServer(); await new Promise(r => server.listen(8096, r));
const ROM = process.env.TURBO_ROM;
if (!ROM) { console.error('Set TURBO_ROM to your ROM file'); process.exit(1); }
const OUT = process.env.OUT || (await import('node:os')).tmpdir();
const browser = await chromium.launch();
const fake = () => {
  const mk = (index, id) => ({ index, id, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: { type: 'dual-rumble', playEffect(t, o) { (window.__rumbles ||= []).push(o); return Promise.resolve('complete'); } } });
  window.__pads = [];
  navigator.getGamepads = () => { const a = [null, null, null, null]; for (const p of window.__pads) a[p.index] = p; return a; };
  window.__connect = (i, id) => { const p = mk(i, id); window.__pads.push(p); const e = new Event('gamepadconnected'); e.gamepad = p; dispatchEvent(e); return p; };
  window.__btn = (pi, b, on) => { const p = window.__pads.find(x => x.index === pi); p.buttons[b] = { pressed: on, value: on ? 1 : 0 }; };
  window.__axis = (pi, a, v) => { window.__pads.find(x => x.index === pi).axes[a] = v; };
};
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

// ---- desktop: connect, hint, mapping, rebinding, swap, rumble
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('ERR', e.message); fails++; });
  await p.addInitScript(fake);
  await p.goto('http://localhost:8096/');
  await p.setInputFiles('#rom-input', ROM); await p.waitForSelector('#screen-menu:not([hidden])');
  await p.evaluate(() => window.__connect(0, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'));
  await frame(p);
  ok((await p.textContent('#toast')).includes('Xbox Wireless Controller connected · Player 1'), 'connect toast: ' + await p.textContent('#toast'));
  ok((await p.textContent('#controls-hint')).startsWith('Controller:'), 'hint: ' + await p.textContent('#controls-hint'));
  await p.evaluate(() => window.__btn(0, 13, true)); await frame(p); await p.evaluate(() => window.__btn(0, 13, false)); await frame(p);
  ok(await p.evaluate(() => document.activeElement && document.activeElement !== document.body), 'd-pad focuses a menu item: ' + await p.evaluate(() => document.activeElement.className));
  await p.click('#btn-settings'); await p.click('#set-tabs [data-tab=pad]');
  ok((await p.textContent('#set-pads')).includes('P1') && (await p.textContent('#set-pads')).includes('Xbox Wireless Controller'), 'pad list');
  const labels = await p.$$eval('#set-padmap .pm-btn', b => b.map(x => x.textContent));
  ok(labels.join(',') === 'X,Y,RB,A,B,RT,Menu,View', 'arcade labels ' + labels);
  await p.evaluate(() => window.__btn(0, 2, true)); await frame(p);
  ok(await p.$eval('[data-action=LP]', r => r.classList.contains('live')), 'tester lights LP');
  await p.evaluate(() => window.__btn(0, 2, false)); await frame(p);
  await p.click('[data-action=LP] .pm-btn'); await frame(p);
  await p.evaluate(() => window.__btn(0, 6, true)); await frame(p); await frame(p);
  await p.evaluate(() => window.__btn(0, 6, false)); await frame(p);
  const map = await p.evaluate(() => window.turbo.settings.pad);
  ok(map.map.LP === 6 && map.preset === 'custom', 'rebind LP->LT ' + JSON.stringify(map.map));
  await p.screenshot({ path: OUT + '/pad-settings.png' });
  await p.click('#set-pad-preset [data-v=snes]');
  ok((await p.evaluate(() => window.turbo.settings.pad.map.HP)) === 4, 'snes preset HP=LB');
  await p.evaluate(() => window.__connect(1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')); await frame(p);
  ok((await p.$$('#set-pads li')).length === 2 && !(await p.isHidden('#set-pad-swap')), 'two pads, swap visible');
  await p.click('#set-close');
  await p.click('[data-mode=local]'); await p.waitForSelector('#screen-game:not([hidden])'); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { window.__btn(0, 2, true); window.__axis(1, 0, -0.9); const i = window.turbo.input; const a = [i.read(0, false), i.read(1, false)]; window.__btn(0, 2, false); window.__axis(1, 0, 0); return a; });
  ok(r[0] !== 0 && r[1] !== 0 && r[0] !== r[1], 'P1 pad LP and P2 stick left ' + r);
  const sw = await p.evaluate(() => { const i = window.turbo.input; i.pad.swap = true; window.__btn(0, 2, true); const a = [i.read(0, false), i.read(1, false)]; window.__btn(0, 2, false); i.pad.swap = false; return a; });
  ok(sw[0] === 0 && sw[1] !== 0, 'swap moves pad 0 to P2 ' + sw);
  const d = await p.evaluate(() => { const i = window.turbo.input; window.__axis(0, 0, 0.7); window.__axis(0, 1, 0.7); const m = i.read(0, false); window.__axis(0, 0, 0); window.__axis(0, 1, 0); return m; });
  ok(d !== 0, 'stick diagonal ' + d.toString(2));
  await p.evaluate(() => window.turbo.input.rumble(0, 0.8, 120));
  ok((await p.evaluate(() => (window.__rumbles || []).length)) >= 1, 'rumble effect played');
  await p.evaluate(() => window.__btn(0, 8, true)); await frame(p); await p.evaluate(() => window.__btn(0, 8, false)); await frame(p);
  ok(!(await p.isHidden('#pause')), 'View opens pause');
  await p.evaluate(() => window.__btn(0, 1, true)); await frame(p); await p.evaluate(() => window.__btn(0, 1, false)); await frame(p);
  ok(await p.isHidden('#pause'), 'B closes pause');
  await ctx.close();
}
// ---- phone: controller hides touch, touch brings it back; rotate -> fullscreen
{
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('ERR', e.message); fails++; });
  await p.addInitScript(fake);
  await p.goto('http://localhost:8096/');
  await p.setInputFiles('#rom-input', ROM); await p.waitForSelector('#screen-menu:not([hidden])');
  await p.tap('[data-mode=local]'); await p.waitForSelector('#screen-game:not([hidden])'); await p.waitForTimeout(1200);
  ok(!(await p.isHidden('#touch')), 'touch visible on phone');
  ok(!(await p.evaluate(() => !!document.fullscreenElement)), 'portrait: not fullscreen');
  await p.evaluate(() => { window.__connect(0, 'Xbox Wireless Controller'); window.__btn(0, 0, true); }); await frame(p);
  await p.evaluate(() => window.__btn(0, 0, false)); await frame(p);
  ok(await p.isHidden('#touch'), 'controller use hides touch');
  await p.screenshot({ path: OUT + '/pad-phone-hidden.png' });
  await p.tap('#stage'); await frame(p);
  ok(!(await p.isHidden('#touch')), 'touch brings controls back');
  await p.setViewportSize({ width: 915, height: 412 }); await p.waitForTimeout(300);
  const fs1 = await p.evaluate(() => !!document.fullscreenElement);
  console.log('after rotate fullscreen immediately:', fs1, 'toast:', await p.textContent('#toast'));
  if (!fs1) { await p.tap('#stage'); await p.waitForTimeout(300); }
  ok(await p.evaluate(() => !!document.fullscreenElement), 'landscape -> fullscreen');
  await p.screenshot({ path: OUT + '/pad-phone-landscape.png' });
  await p.evaluate(() => document.querySelector('#btn-pause').click()); await p.click('#p-quit'); await p.waitForTimeout(300);
  ok(!(await p.evaluate(() => !!document.fullscreenElement)), 'quit exits fullscreen');
  await p.tap('[data-mode=local]'); await p.waitForSelector('#screen-game:not([hidden])'); await p.waitForTimeout(800);
  ok(await p.evaluate(() => !!document.fullscreenElement), 'starting sideways goes fullscreen');
  await ctx.close();
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close(); server.close();
