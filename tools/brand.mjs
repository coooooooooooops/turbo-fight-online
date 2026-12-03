// Generates Turbo's brand images and README screenshots from the app's own pixel art.
//   node tools/brand.mjs            -> brand/*, docs/icons/*, docs/icon.svg
//   TURBO_ROM=... node tools/brand.mjs   also writes docs/screenshots/* (menus only, never game frames)
// Everything here is original Turbo art. No game graphics are captured.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createServer } = await import('../server/server.js');
const { sprite, PAL } = await import('../docs/js/pixel.js');

for (const d of ['brand', 'docs/icons', 'docs/screenshots']) fs.mkdirSync(path.join(ROOT, d), { recursive: true });

// ---- icon: a fire "T" cartridge-label style, 16x16 pixels
const ICON = [
  'uuuuuuuuuuuuuuuu',
  'ukkkkkkkkkkkkkku',
  'ukwyyyyyyyyyyyku',
  'ukyyyyyyyyyyyyku',
  'ukooooooooooooku',
  'ukkkkkooookkkkku',
  'uuuuukooookuuuuu',
  'uuuuukrrrrkuuuuu',
  'uuuuukrrrrkuuuuu',
  'uuuuukrrrrkuuuuu',
  'uuuuukmmmmkuuuuu',
  'uuuuukmmmmkuuuuu',
  'uuuuukmmmmkuuuuu',
  'uuuuukmmmmkuuuuu',
  'uuuuukkkkkkuuuuu',
  'uuuuuuuuuuuuuuuu',
];
const iconSvg = sprite(ICON, { pal: { ...PAL, u: '#101060' } })
  .replace('<svg class="px "', '<svg xmlns="http://www.w3.org/2000/svg"').replace(' aria-hidden="true"', '');
fs.writeFileSync(path.join(ROOT, 'docs/icon.svg'), iconSvg);
fs.writeFileSync(path.join(ROOT, 'brand/icon.svg'), iconSvg);

const server = createServer(); await new Promise(r => server.listen(8199, r));
const URL = 'http://localhost:8199/';
const browser = await chromium.launch();

async function shoot(file, w, h, html, scale = 1) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  await p.goto(URL); await p.waitForSelector('#screen-rom:not([hidden])');
  await p.evaluate(async html => {
    document.querySelector('#app').innerHTML = html;
    await document.fonts.ready;
    const { px, emblem } = await import('/js/pixel.js');
    for (const el of document.querySelectorAll('[data-px]')) el.innerHTML = px(el.dataset.px);
    for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = el.dataset.icon;
  }, html);
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(ROOT, file), omitBackground: false });
  await ctx.close();
}

const STYLE = `<style>
  body { overflow: hidden; }
  .b-wrap { position: fixed; inset: 0; display: grid; place-items: center; text-align: center; }
  .b-col { display: grid; justify-items: center; gap: var(--gap, 22px); }
  .b-logo { font: 400 var(--logo, 150px)/1 var(--pixel) !important; }
  .b-sub { font: 400 var(--sub, 18px) var(--pixel); color: var(--cream); letter-spacing: .12em; text-transform: uppercase; text-shadow: 3px 3px 0 #000; }
  .b-tag { font: 400 var(--tag, 22px) var(--text); color: #d8dcff; text-shadow: 2px 2px 0 #000; }
  .b-row { display: flex; gap: var(--rowgap, 18px); }
  .b-slot { width: var(--slot, 96px); height: var(--slot, 96px); display: grid; place-items: center; background: #000028; border: 3px solid #000;
    box-shadow: inset 0 0 0 3px #a8a8b8, inset 0 0 0 5px #000, 0 6px 0 rgba(0,0,0,.4); }
  .b-slot span { width: 72%; height: 72%; display: block; } .b-slot span svg { width: 100%; height: 100%; }
  .b-beta { position: fixed; right: 0; top: 34px; padding: 10px 26px 10px 22px; font: 400 18px var(--pixel); color: #000; background: var(--gold);
    border: 3px solid #000; border-right: 0; box-shadow: inset 3px 3px 0 var(--cream), 0 5px 0 rgba(0,0,0,.5); text-transform: uppercase; }
  .b-foot { position: fixed; left: 0; right: 0; bottom: 18px; text-align: center; font: 400 15px var(--text); color: #9aa0d8; text-shadow: 2px 2px 0 #000; }
</style>`;
const slots = ['bot', 'online', 'arcade', 'local', 'watch'].map(n => `<div class="b-slot"><span data-px="${n}"></span></div>`).join('');

// Social preview (GitHub recommends 1280x640)
await shoot('brand/social-preview.png', 1280, 640, `${STYLE}<div class="b-wrap"><div class="b-col">
  <h1 class="logo b-logo" data-text="TURBO">TURBO</h1>
  <div class="b-sub">Hyper Browser Fighting</div>
  <div class="b-tag">Rollback online VS · a bot for V.S. mode · controllers, touch and keyboard</div>
  <div class="b-row">${slots}</div></div></div>
  <div class="b-beta">Public beta</div>
  <div class="b-foot">Unofficial · Bring your own Super NES cartridge dump · No game files included</div>`);

// README header banner (wide)
await shoot('brand/banner.png', 1600, 500, `${STYLE}<div class="b-wrap" style="--logo:132px;--gap:18px;--slot:78px"><div class="b-col">
  <h1 class="logo b-logo" data-text="TURBO">TURBO</h1>
  <div class="b-sub">Hyper Browser Fighting</div>
  <div class="b-row">${slots}</div></div></div>
  <div class="b-beta">Public beta</div>`);

// Logo on its own (transparent-free, dark plate) and a square avatar for the repo/org
await shoot('brand/logo.png', 900, 300, `${STYLE}<style>#backdrop,.crt{display:none} body{background:#000020}</style>
  <div class="b-wrap"><h1 class="logo b-logo" style="--logo:150px" data-text="TURBO">TURBO</h1></div>`);
await shoot('brand/avatar.png', 500, 500, `${STYLE}<style>#backdrop,.crt{display:none} body{background:#000020}</style>
  <div class="b-wrap"><div class="b-col" style="--gap:26px"><span style="width:260px;height:260px;display:block" data-icon='${iconSvg}'></span>
  <h1 class="logo b-logo" style="--logo:64px" data-text="TURBO">TURBO</h1></div></div>`);

// App icons (PNG) for the manifest and iOS home screen
for (const [file, size] of [['docs/icons/icon-192.png', 192], ['docs/icons/icon-512.png', 512], ['docs/icons/apple-touch-icon.png', 180]]) {
  const ctx = await browser.newContext({ viewport: { width: size, height: size } });
  const p = await ctx.newPage();
  await p.setContent(`<style>html,body{margin:0;background:#101060}svg{width:${size}px;height:${size}px;display:block}</style>${iconSvg}`);
  await p.screenshot({ path: path.join(ROOT, file) });
  await ctx.close();
}

// ---- README screenshots: menus only (needs a ROM to get past the cartridge screen)
const ROM = process.env.TURBO_ROM;
if (ROM) {
  const shots = [
    ['rom', { viewport: { width: 1280, height: 720 } }, async p => {}],
    ['menu', { viewport: { width: 1280, height: 720 } }, async p => { await load(p); }],
    ['menu-phone', devices['iPhone 13'], async p => { await load(p); }],
    ['menu-landscape', devices['iPhone 13 landscape'], async p => { await load(p); }],
    ['vs-bot', { viewport: { width: 1280, height: 720 } }, async p => { await load(p); await p.click('[data-mode=bot]'); }],
    ['online', { viewport: { width: 1280, height: 720 } }, async p => {
      // Screenshots run offline: use the local lobby, then show a 5-digit code like the public matchmaking gives.
      await load(p); await p.evaluate(() => { window.turbo.settings.server = location.origin; });
      await p.click('[data-mode=online]'); await p.click('#online-host'); await p.waitForSelector('#online-wait:not([hidden])');
      await p.evaluate(() => { document.querySelector('#online-room-code').textContent = '48213'; });
    }],
    ['settings-pad', { viewport: { width: 1280, height: 720 } }, async p => { await load(p); await p.click('#btn-settings'); await p.click('#set-tabs [data-tab=pad]'); }],
    ['settings-touch', devices['iPhone 13'], async p => { await load(p); await p.click('#btn-settings'); }],
  ];
  async function load(p) { await p.setInputFiles('#rom-input', ROM); await p.waitForSelector('#screen-menu:not([hidden])'); }
  for (const [name, dev, go] of shots) {
    const ctx = await browser.newContext({ ...dev, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(URL); await p.waitForSelector('#screen-rom:not([hidden])');
    await go(p); await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(ROOT, `docs/screenshots/${name}.png`) });
    await ctx.close();
  }
}
await browser.close(); server.close();
console.log('brand assets written');
