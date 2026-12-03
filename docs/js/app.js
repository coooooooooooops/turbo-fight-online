// Turbo app: screens, game loop, modes (Arcade, VS Local, VS Bot, VS Online, Bot vs Bot), profile.
import { TurboCore } from './core.js';
import { bootScript, CHARACTERS, readPlayer } from './sf2t.js';
import { Bot, DIFFICULTY } from './bot.js';
import { RollbackSession } from './netplay.js';
import { OnlineLink } from './transport.js';
import { PeerLink } from './peerlink.js';
import { Input, DEFAULT_KEYS, DEFAULT_PAD, PAD_PRESETS, PAD_ACTIONS, ACTIONS, ACTION_LABEL, keyLabel, buttonName, padFamily, padName } from './input.js';
import { AutoFullscreen, enterFullscreen, exitFullscreen, isFullscreen } from './screenfit.js';
import { AudioOut } from './audio.js';
import { readRomFile, inspectRom, rememberRom, recallRom, forgetRom } from './romfile.js';
import { Backdrop, ART, vsSplash } from './art.js';
import { TouchPad } from './touch.js';
import { NavPad } from './navpad.js';
import { watchFit, refit } from './fit.js';
import { ProfileStore, MatchTracker, CloudSync, AVATAR_GLYPHS, AVATAR_COLORS, avatarSvg, charName } from './profile.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const FRAME_MS = 1000 / 60.0988;
const PROTOCOL = 1;
export const VERSION = '0.9.0-beta.1';
const REPO_URL = document.querySelector('meta[name=turbo-repo]')?.content || '';
const LEVEL_DESC = [
  'Slow to react and rarely blocks. Good for learning moves.',
  'Blocks some attacks and throws the odd special.',
  'Reacts quickly, anti-airs jump-ins and pressures you.',
  'Blocks most things and punishes mistakes.',
  'Near-instant reactions. Good luck.',
];

// ---------------------------------------------------------------- settings
const settings = (() => {
  const defaults = {
    volume: 0.7, scanlines: false, aspect: 'tv', smooth: false, stats: true, motion: false,
    touch: 'auto', tstyle: 'glass', tsize: 1, topac: 0.55, haptics: true,
    keys: structuredClone(DEFAULT_KEYS), server: '', botLevel: 1, botLevel2: 2, botSide: 0, speed: 't3',
    pad: structuredClone(DEFAULT_PAD), autoFull: true,
  };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('turbo.settings') || '{}'); } catch {}
  if (typeof saved.touch === 'boolean') saved.touch = saved.touch ? 'on' : 'off';
  if (typeof saved.aspect === 'boolean') saved.aspect = saved.aspect ? 'tv' : 'pixel';
  if (saved.tstyle === 'retro') saved.tstyle = 'na';   // the old controller-shaped skin became the North America colours
  if (saved.tstyle && !['glass', 'na', 'jp'].includes(saved.tstyle)) saved.tstyle = 'glass';
  const pad = { ...defaults.pad, ...(saved.pad || {}) };
  pad.map = { ...defaults.pad.map, ...((saved.pad && saved.pad.map) || {}) };
  return { ...defaults, ...saved, pad };
})();
function saveSettings() { try { localStorage.setItem('turbo.settings', JSON.stringify(settings)); } catch {} }

const input = new Input(settings.keys, settings.pad);
const audio = new AudioOut();
audio.setVolume(settings.volume);
const profile = new ProfileStore();
let rom = null, wasmBytes = null, game = null, link = null, backdrop = null, touchpad = null;
const autoFull = new AutoFullscreen({ active: () => settings.autoFull && current === 'screen-game', notify: (t, ms) => toast(t, ms), entered: () => { $('#toast').hidden = true; } });

const coarse = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches;
// While someone plays on a controller, Auto hides the touch controls until the screen is touched again.
let padActive = false;
const touchEnabled = () => settings.touch === 'on' || (settings.touch === 'auto' && coarse() && !(padActive && settings.pad.hideTouch));

// ---------------------------------------------------------------- screens
let current = null;
function show(id) {
  for (const s of $$('.screen')) {
    const on = s.id === id;
    s.hidden = !on;
    if (on && current !== id) { s.classList.remove('enter'); void s.offsetWidth; s.classList.add('enter'); }
  }
  current = id;
  const inGame = id === 'screen-game';
  document.body.classList.toggle('in-game', inGame);
  input.enabled = inGame;
  if (backdrop) inGame ? backdrop.pause() : backdrop.start();
  if (id === 'screen-menu') renderProfileChip();
  if (id === 'screen-profile') renderProfile();
  window.scrollTo(0, 0);
}
function setStatus(text, kind = '') { const el = $('#online-status'); el.textContent = text; el.className = 'status ' + kind; }
function toast(text, ms = 2500) { const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms); }
function bigPop(text) { const el = $('#round-pop'); el.textContent = text; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; clearTimeout(bigPop.t); bigPop.t = setTimeout(() => (el.hidden = true), 2100); }

// ---------------------------------------------------------------- ROM
async function acceptRom(info, remember, animate) {
  rom = info;
  if (remember) rememberRom(info.data);
  const chip = $('#rom-chip');
  chip.textContent = info.known || info.title || 'Unknown ROM';
  chip.classList.toggle('warn', !info.known);
  chip.title = info.known ? 'Verified: ' + info.known : 'Not the verified Street Fighter II Turbo (USA) dump. The game may run, but the bot and online play are built for that version.';
  if (animate) { $('#cart-art').classList.add('insert'); await new Promise(r => setTimeout(r, 800)); }
  const join = new URLSearchParams(location.search).get('join');
  if (join) { history.replaceState(null, '', location.pathname); openOnline(join); }
  else show('screen-menu');
}
async function handleRomFile(file) {
  const err = $('#rom-error'); err.hidden = true;
  try {
    const info = await readRomFile(file);
    if (!info.looksLikeSF2T && !info.known) throw new Error(`This doesn't look like Street Fighter II Turbo (internal title: "${info.title || 'none'}").`);
    await acceptRom(info, $('#rom-remember').checked, true);
  } catch (e) { err.textContent = e.message; err.hidden = false; }
}
function setupRomScreen() {
  const drop = $('#rom-drop');
  $('#cart-art').innerHTML = ART.cart;
  $('#rom-input').addEventListener('change', e => e.target.files[0] && handleRomFile(e.target.files[0]));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) handleRomFile(e.dataTransfer.files[0]); });
}

// ---------------------------------------------------------------- game runner
class Game {
  constructor(o) {
    Object.assign(this, { mode: o.mode, bots: o.bots || [null, null], boot: o.boot || 'none', speed: o.speed || settings.speed, localSides: o.localSides || [0], title: o.title || '' });
    this.sessionOpts = o.session || null; this.session = null;
    this.running = false; this.paused = false; this.stalled = 0; this.saved = null;
    const human = this.localSides.length === 1 ? this.localSides[0] : null;
    const level = this.bots.find(Boolean)?.level ?? null;
    this.tracker = this.mode === 'watch' ? null : new MatchTracker({
      store: profile, mode: this.mode, side: this.mode === 'local' ? null : human, level,
      onEvent: e => this.onMatchEvent(e, human),
    });
  }
  onMatchEvent(e, human) {
    if (e.type !== 'match') return;
    if (this.mode === 'local') bigPop(`Player ${e.winner + 1} wins ${e.score}`);
    else if (human != null) bigPop(e.won ? `Victory ${e.score}` : `Defeat ${e.score}`);
  }
  async start() {
    this.core = await TurboCore.create(wasmBytes);
    this.core.loadRom(rom.data);
    for (const [a, b] of bootScript(this.boot, this.speed)) this.core.frame(a, b, false);
    if (this.sessionOpts) this.session = new RollbackSession({ ...this.sessionOpts, core: this.core });
    this.canvas = $('#screen'); this.ctx2d = this.canvas.getContext('2d'); this.img = this.ctx2d.createImageData(256, 224);
    this.draw();
    $('#gb-title').textContent = this.title;
    show('screen-game');
    applyView();
    if (settings.autoFull) autoFull.check();
    audio.clear();
    this.running = true; this.last = performance.now(); this.acc = 0; this.playClock = performance.now();
    this.raf = requestAnimationFrame(t => this.loop(t));
  }
  stop() {
    this.running = false; cancelAnimationFrame(this.raf); audio.clear();
    profile.addPlayTime(performance.now() - this.playClock);
    if (touchpad) touchpad.release();
  }
  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(t => this.loop(t));
    if (this.paused && !this.session) { this.last = now; return; }
    this.acc += Math.min(now - this.last, 250); this.last = now;
    let steps = 0;
    while (this.acc >= FRAME_MS && steps < 4) {
      const lastStep = this.acc < FRAME_MS * 2 || steps === 3;
      if (this.session ? this.netTick(lastStep) : this.tick(lastStep)) { this.acc -= FRAME_MS; steps++; } else break;
    }
    if (this.acc > FRAME_MS * 8) this.acc = FRAME_MS;
    if (steps) this.draw();
    this.hud();
  }
  padFor(side) {
    if (this.bots[side]) return this.bots[side].step(this.core);
    if (!this.localSides.includes(side) || this.paused) return 0;
    return input.read(side, this.localSides.length === 1);
  }
  tick(render) {
    this.core.frame(this.padFor(0), this.padFor(1), render);
    audio.push(this.core.audio());
    if (this.tracker) this.tracker.update(this.core);
    this.feel();
    return true;
  }
  // Controller rumble when a local human loses health.
  feel() {
    if (!settings.pad.rumble || !this.localSides.length) return;
    const solo = this.localSides.length === 1;
    this.lastHp = this.lastHp || [0, 0];
    for (const side of this.localSides) {
      const hp = readPlayer(this.core, side).health, drop = this.lastHp[side] - hp;
      this.lastHp[side] = hp;
      if (drop > 0 && drop < 100) input.rumble(solo ? 0 : side, 0.35 + Math.min(drop, 40) / 60, 90 + Math.min(drop, 40) * 4, solo);
    }
  }
  netTick(render) {
    const s = this.session;
    if (s.shouldWait()) return true;
    s.setLocalInput(this.paused ? 0 : input.read(0, true));
    if (!s.advance(render)) { this.stalled++; return false; }
    this.stalled = 0;
    audio.push(this.core.audio());
    if (this.tracker) this.tracker.update(this.core);
    this.feel();
    return true;
  }
  draw() { this.img.data.set(this.core.framebuffer()); this.ctx2d.putImageData(this.img, 0, 0); }
  hud() {
    const el = $('#hud');
    if (this.session && settings.stats) {
      const s = this.session;
      el.textContent = `${link?.mode === 'relay' ? 'RELAY' : 'P2P'} ${Math.round(s.rtt)}ms · d${s.delay} · rb ${s.stats.maxRoll}f` + (this.stalled > 20 ? '\nwaiting for opponent…' : '');
      if (this.stalled > 20) s.stats.maxRoll = 0;
    } else el.textContent = '';
  }
  saveState() { this.saved = this.core.saveState(); toast('State saved'); }
  loadState() { if (this.saved) { this.core.loadState(this.saved); toast('State loaded'); } else toast('No saved state yet'); }
  reset() { this.core.reset(); this.bots.forEach(b => b && b.reset()); toast('Game reset'); }
}

async function startGame(opts, splash) {
  if (game) game.stop();
  // Still inside the tap that started the match, so the browser allows fullscreen.
  if (settings.autoFull && autoFull.touchDevice() && autoFull.landscape.matches) enterFullscreen();
  await audio.start().catch(() => {});
  if (!wasmBytes) wasmBytes = await (await fetch('core/turbo-core.wasm')).arrayBuffer();
  const splashDone = splash ? vsSplash(...splash) : Promise.resolve();
  game = new Game(opts);
  await game.start();
  await splashDone;
  $('#pause-bot').hidden = !game.bots.some(Boolean);
  buildSeg($('#pause-bot-level'), DIFFICULTY.map((d, i) => [i, d.name]), (game.bots.find(Boolean) || { level: 0 }).level, v => game.bots.forEach(b => b && b.setLevel(+v)));
  for (const el of $$('.offline-only')) el.hidden = !!game.session;
  $('#pause-title').textContent = game.session ? 'Menu' : 'Paused';
}
function quitGame() {
  if (game) game.stop();
  game = null;
  $('#pause').hidden = true;
  if (link) { link.sendReliable({ t: 'bye' }); link.close(); link = null; }
  autoFull.disarm(); exitFullscreen();
  show('screen-menu');
}
function togglePause(force) {
  if (!game) return;
  const p = $('#pause');
  const open = force !== undefined ? force : p.hidden;
  p.hidden = !open; game.paused = open; input.enabled = !open;
  if (touchpad) touchpad.release();
  if (open) setTimeout(() => $('#p-resume').focus(), 50);
}

function applyView() {
  const tv = settings.aspect === 'tv';
  document.documentElement.style.setProperty('--ar', tv ? '4 / 3' : '256 / 224');
  document.documentElement.style.setProperty('--arn', tv ? '1.3333' : String(256 / 224));
  document.documentElement.style.setProperty('--tsize-base', settings.tsize);
  document.documentElement.style.setProperty('--topac', settings.topac);
  $('#scanlines').hidden = !settings.scanlines;
  document.body.classList.toggle('smooth', settings.smooth);
  document.body.classList.toggle('calm', settings.motion);
  const t = touchEnabled();
  document.body.classList.toggle('touch-on', t);
  $('#touch').hidden = !t;
  if (touchpad) { if (touchpad.style !== settings.tstyle) touchpad.setStyle(settings.tstyle); touchpad.haptics = settings.haptics; }
}

// Auto-hide the in-game bar on desktop when the mouse is still.
let idleT;
function poke() { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (game && !touchEnabled()) document.body.classList.add('idle'); }, 2500); }
addEventListener('pointermove', poke); addEventListener('keydown', poke);

// ---------------------------------------------------------------- menus
function buildSeg(el, items, current, onPick) {
  el.innerHTML = '';
  for (const [v, label] of items) {
    const b = document.createElement('button');
    b.textContent = label; b.dataset.v = v; b.type = 'button';
    if (String(v) === String(current)) b.classList.add('on');
    b.onclick = () => { for (const x of el.children) x.classList.remove('on'); b.classList.add('on'); onPick(v); };
    el.appendChild(b);
  }
}
function segValue(el) { return el.querySelector('.on')?.dataset.v; }

let botMode = 'bot';
function openBotSetup(mode) {
  botMode = mode;
  const watch = mode === 'watch';
  $('#screen-bot .panel-art').innerHTML = ART[watch ? 'watch' : 'bot'];
  $('#bot-title').textContent = watch ? 'Bot vs Bot' : 'VS Bot';
  $('#bot-side-field').hidden = watch;
  $('#bot-level2-field').hidden = !watch;
  $('#bot-level-label').textContent = watch ? 'Player 1 bot' : 'Bot difficulty';
  const levels = DIFFICULTY.map((d, i) => [i, d.name]);
  const desc = () => ($('#bot-level-desc').textContent = watch ? '' : LEVEL_DESC[settings.botLevel]);
  buildSeg($('#bot-level'), levels, settings.botLevel, v => { settings.botLevel = +v; saveSettings(); desc(); });
  buildSeg($('#bot-level2'), levels, settings.botLevel2, v => { settings.botLevel2 = +v; saveSettings(); });
  buildSeg($('#bot-side'), [[0, 'Player 1 (left)'], [1, 'Player 2 (right)']], settings.botSide, v => { settings.botSide = +v; saveSettings(); });
  desc();
  show('screen-bot');
}

function setupMenu() {
  for (const el of $$('[data-art]')) el.innerHTML = ART[el.dataset.art] || '';
  const me = () => profile.get().name;
  for (const b of $$('.mode')) b.onclick = () => {
    const m = b.dataset.mode;
    if (m === 'arcade') startGame({ mode: 'arcade', boot: 'arcade', localSides: [0], title: 'Arcade' }, [me(), 'CPU', `Arcade · ${speedLabel(settings.speed)}`]);
    if (m === 'local') startGame({ mode: 'local', boot: 'vs', localSides: [0, 1], title: 'VS Local' }, ['Player 1', 'Player 2', `V.S. Battle · ${speedLabel(settings.speed)}`]);
    if (m === 'bot' || m === 'watch') openBotSetup(m);
    if (m === 'online') openOnline();
  };
  for (const b of $$('[data-back]')) b.onclick = () => show('screen-menu');
  $('#btn-profile').onclick = () => show('screen-profile');
  $('#bot-go').onclick = () => {
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const L = DIFFICULTY;
    if (botMode === 'watch') {
      startGame({ mode: 'watch', boot: 'vs', localSides: [], title: 'Bot vs Bot', bots: [new Bot(0, settings.botLevel, seed), new Bot(1, settings.botLevel2, seed + 1)] },
        [`Bot · ${L[settings.botLevel].name}`, `Bot · ${L[settings.botLevel2].name}`, `Exhibition · ${speedLabel(settings.speed)}`]);
    } else {
      const human = settings.botSide, botSide = 1 - human;
      const bots = [null, null]; bots[botSide] = new Bot(botSide, settings.botLevel, seed);
      const names = [me(), `Bot · ${L[settings.botLevel].name}`]; if (human === 1) names.reverse();
      startGame({ mode: 'bot', boot: 'vs', localSides: [human], bots, title: `VS Bot · ${L[settings.botLevel].name}` }, [...names, `Pick your fighter · ${speedLabel(settings.speed)}`]);
    }
  };
  $('#btn-pause').onclick = () => togglePause();
  $('#btn-full').onclick = toggleFullscreen;
  $('#p-resume').onclick = () => togglePause(false);
  $('#p-save').onclick = () => { game.saveState(); togglePause(false); };
  $('#p-load').onclick = () => { game.loadState(); togglePause(false); };
  $('#p-reset').onclick = () => { game.reset(); togglePause(false); };
  $('#p-quit').onclick = quitGame;
  $('#p-settings').onclick = openSettings;
  addEventListener('keydown', e => {
    if (e.code !== 'Escape') return;
    if (!$('#settings').hidden) { e.preventDefault(); closeSettings(); return; }
    if (game) { e.preventDefault(); togglePause(); }
  });
  updateControlsHint();
}
async function toggleFullscreen() {
  if (isFullscreen()) return exitFullscreen();
  if (!(await enterFullscreen({ lock: true }))) toast(/iPhone|iPod/.test(navigator.userAgent) ? 'On iPhone: Share, then Add to Home Screen, for fullscreen' : 'Fullscreen is not available here');
}
function updateControlsHint() {
  const k = settings.keys[0], gp = input.pads()[0];
  if (gp) {
    const f = padFamily(gp), m = settings.pad.map, n = a => buttonName(m[a], f);
    $('#controls-hint').textContent = `Controller: d-pad or stick to move · ${['LP', 'MP', 'HP'].map(n).join(' ')} punch · ${['LK', 'MK', 'HK'].map(n).join(' ')} kick · ${n('START')} start · ${buttonName(8, f)} menu.`;
    return;
  }
  $('#controls-hint').textContent = `Keyboard: ${['UP', 'LEFT', 'DOWN', 'RIGHT'].map(a => keyLabel(k[a])).join(' ')} move · ${['LP', 'MP', 'HP'].map(a => keyLabel(k[a])).join(' ')} punch · ${['LK', 'MK', 'HK'].map(a => keyLabel(k[a])).join(' ')} kick · ${keyLabel(k.START)} start · Esc menu. Controllers and touch work too.`;
}

// ---------------------------------------------------------------- game speed
const SPEED_IDS = ['normal', 't0', 't1', 't2', 't3', 't4'];
function speedLabel(sp) { return sp === 'normal' ? 'Normal' : `Turbo ${'★'.repeat(+sp.slice(1)) || '0'}`; }
const SPEED_NOTE = { normal: 'Classic speed, like the original arcade game.', t0: 'Turbo with no stars: a touch faster than Normal.', t1: 'Turbo, a little faster.', t2: 'Turbo, faster.', t3: 'Turbo at the default speed.', t4: 'Fastest. Hyper fighting.' };
function setSpeedLabels(text) { for (const el of document.querySelectorAll('[data-speed-label]')) el.textContent = text; }
function renderSpeed() {
  const sp = settings.speed, turbo = sp !== 'normal', stars = turbo ? +sp.slice(1) : -1;
  for (const b of document.querySelectorAll('[data-speed]')) { const on = (b.dataset.speed === 'turbo') === turbo; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
  document.getElementById('speed-stars').classList.toggle('off', !turbo);
  for (const b of document.querySelectorAll('[data-stars]')) { const n = +b.dataset.stars; b.classList.toggle('lit', turbo && (n === 0 ? stars === 0 : n <= stars)); b.setAttribute('aria-checked', n === stars); }
  document.getElementById('speed-note').textContent = SPEED_NOTE[sp];
  setSpeedLabels(`Game speed: ${speedLabel(sp)} (change it on the main menu)`);
}
function setupSpeed() {
  if (!SPEED_IDS.includes(settings.speed)) settings.speed = 't3';
  for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => { settings.speed = b.dataset.speed === 'normal' ? 'normal' : (settings.lastTurbo || 't3'); saveSettings(); renderSpeed(); };
  for (const b of document.querySelectorAll('[data-stars]')) b.onclick = () => { settings.speed = settings.lastTurbo = 't' + b.dataset.stars; saveSettings(); renderSpeed(); };
  renderSpeed();
}

// ---------------------------------------------------------------- profile
function renderProfileChip() {
  const p = profile.get();
  $('#pc-avatar').innerHTML = avatarSvg(p.avatar, 36);
  $('#pc-name').textContent = p.name;
  $('#pc-rank').textContent = profile.rank().name;
}
function fmtTime(ms) { const m = Math.round(ms / 60000); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; }
function ago(t) { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; return `${Math.floor(s / 86400)}d ago`; }
function renderProfile() {
  const p = profile.get(), s = p.stats, r = profile.rank();
  $('#pf-avatar').innerHTML = avatarSvg(p.avatar, 96);
  $('#pf-name').value = p.name;
  $('#pf-rank-name').textContent = r.name;
  $('#pf-rank-next').textContent = r.next ? `${r.next.at - s.matches.w} more wins to ${r.next.name}` : 'Top rank reached';
  requestAnimationFrame(() => ($('#pf-rank-bar').style.width = `${Math.round(r.progress * 100)}%`));
  const total = s.matches.w + s.matches.l, rate = total ? s.matches.w / total : 0;
  $('#pf-winrate').textContent = `${Math.round(rate * 100)}%`;
  requestAnimationFrame(() => ($('#pf-ring').style.width = `${Math.round(rate * 100)}%`));
  const stat = (v, l) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`;
  $('#pf-stats').innerHTML = stat(total, 'matches') + stat(`${s.matches.w}–${s.matches.l}`, 'won–lost') + stat(s.rounds.w, 'rounds won') + stat(s.bestStreak, 'best streak') + stat(`${s.byMode.online.w}–${s.byMode.online.l}`, 'online') + stat(fmtTime(s.playMs), 'played');
  const bar = (label, w, l) => { const t = w + l || 1; return `<div class="brow"><span>${label}</span><span class="track"><i style="width:${w / t * 100}%"></i><i style="width:${l / t * 100}%"></i></span><span>${w}–${l}</span></div>`; };
  $('#pf-levels').innerHTML = DIFFICULTY.map((d, i) => bar(d.name, s.byLevel[i].w, s.byLevel[i].l)).join('');
  const chars = Object.entries(s.chars).sort((a, b) => b[1].picked - a[1].picked).slice(0, 6);
  $('#pf-chars').innerHTML = chars.length ? chars.map(([id, c]) => bar(charName(+id), c.w, c.l)).join('') : '<p class="empty">Win or lose a match and your fighters show up here.</p>';
  const modeName = { bot: 'VS Bot', online: 'Online', arcade: 'Arcade', local: 'Local' };
  $('#pf-history').innerHTML = p.history.length ? p.history.slice(0, 10).map(h => {
    const res = h.mode === 'local' ? '<span class="res p">PLAY</span>' : h.won ? '<span class="res">WIN</span>' : '<span class="res l">LOSS</span>';
    const lvl = h.mode === 'bot' && h.level != null ? ` · ${DIFFICULTY[h.level].name}` : '';
    return `<li>${res}<span>${esc(charName(h.me))} vs ${esc(charName(h.opp))} <small class="hint">${modeName[h.mode] || ''}${lvl}</small></span><span class="sc">${esc(h.score)}</span><span class="when">${ago(h.at)}</span></li>`;
  }).join('') : '<li><span class="empty">No matches yet. Jump into VS Bot to get started.</span></li>';
  $('#pf-sync-state').textContent = CloudSync.isSignedIn() ? 'Synced' : 'Not connected';
  trimHistory();
}
// Show only as many recent matches as fit, so the profile never scrolls.
function trimHistory() {
  requestAnimationFrame(() => {
    const ol = $('#pf-history');
    if (!ol.offsetParent) return;
    while (ol.children.length > 1 && ol.scrollHeight > ol.clientHeight + 1) ol.lastElementChild.remove();
  });
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function setupProfile() {
  for (const b of $$('#pf-tabs button')) b.onclick = () => {
    for (const x of $$('#pf-tabs button')) x.classList.toggle('on', x === b);
    $('#pf-grid').dataset.pane = b.dataset.pane;
    renderProfile();
  };
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => current === 'screen-profile' && renderProfile(), 150); });
  profile.addEventListener('change', () => { renderProfileChip(); if (current === 'screen-profile') renderProfile(); });
  $('#pf-name').addEventListener('change', e => { const v = e.target.value.trim().slice(0, 16) || 'Player'; profile.update(p => (p.name = v)); });
  $('#pf-name').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('#pf-avatar').onclick = () => {
    const el = $('#avatar-picker');
    if (!el.hidden) { el.hidden = true; return; }
    const p = profile.get();
    el.innerHTML = '<span class="label">Emblem</span><div class="seg" id="ap-glyph"></div><span class="label">Colour</span><div class="seg" id="ap-color"></div>';
    for (const g of AVATAR_GLYPHS) { const b = document.createElement('button'); b.innerHTML = avatarSvg({ glyph: g, color: p.avatar.color }, 40); b.className = g === p.avatar.glyph ? 'on' : ''; b.setAttribute('aria-label', g); b.onclick = () => { profile.update(q => (q.avatar.glyph = g)); $('#avatar-picker').hidden = true; $('#pf-avatar').click(); }; $('#ap-glyph').appendChild(b); }
    for (const c of AVATAR_COLORS) { const b = document.createElement('button'); b.className = 'swatch' + (c === p.avatar.color ? ' on' : ''); b.style.background = c; b.setAttribute('aria-label', 'colour ' + c); b.onclick = () => { profile.update(q => (q.avatar.color = c)); $('#avatar-picker').hidden = true; $('#pf-avatar').click(); }; $('#ap-color').appendChild(b); }
    el.hidden = false;
  };
  $('#pf-export').onclick = () => {
    const blob = new Blob([profile.exportJson()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'turbo-profile.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#pf-reset').onclick = e => {
    const b = e.currentTarget;
    if (b.dataset.armed) { profile.resetStats(); b.textContent = 'Reset stats'; delete b.dataset.armed; return; }
    b.dataset.armed = '1'; b.textContent = 'Tap again to confirm';
    setTimeout(() => { b.textContent = 'Reset stats'; delete b.dataset.armed; }, 3000);
  };
}

// ---------------------------------------------------------------- settings UI
function closeSettings() {
  const o = $('#settings');
  if (o.hidden || o.classList.contains('closing')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { o.hidden = true; return; }
  o.classList.add('closing');
  setTimeout(() => { o.classList.remove('closing'); o.hidden = true; }, 140);
}
function openSettings() {
  $('#settings').classList.remove('closing');
  buildSeg($('#set-touch'), [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']], settings.touch, v => { settings.touch = v; saveSettings(); applyView(); });
  buildSeg($('#set-aspect'), [['tv', '4:3 TV'], ['pixel', 'Square pixels']], settings.aspect, v => { settings.aspect = v; saveSettings(); applyView(); });
  for (const b of $$('#set-style button')) { b.classList.toggle('on', b.dataset.v === settings.tstyle); b.onclick = () => { settings.tstyle = b.dataset.v; saveSettings(); applyView(); for (const x of $$('#set-style button')) x.classList.toggle('on', x === b); }; }
  $('#set-size').value = settings.tsize; $('#set-opacity').value = settings.topac; $('#set-haptics').checked = settings.haptics;
  $('#set-volume').value = settings.volume; $('#set-scanlines').checked = settings.scanlines; $('#set-smooth').checked = settings.smooth;
  $('#set-stats').checked = settings.stats; $('#set-motion').checked = settings.motion; $('#set-server').value = settings.server;
  $('#set-autofull').checked = settings.autoFull; $('#set-rumble').checked = settings.pad.rumble; $('#set-pad-hide').checked = settings.pad.hideTouch;
  $('#app-version').textContent = 'v' + VERSION;
  if (REPO_URL) $('#about-link').href = REPO_URL; else $('#about-link').hidden = true;
  $('#set-rom-name').textContent = rom ? `Loaded: ${rom.known || rom.title || 'unknown ROM'}` : '';
  renderKeys(); renderPads(); renderPadMap();
  $('#settings').hidden = false;
  padTester();
}
function renderPads() {
  const pads = input.pads();
  $('#set-pads').innerHTML = pads.length
    ? pads.map((p, i) => `<li><span class="pad-slot p${Math.min(i, 2) + 1}">${i < 2 ? `P${i + 1}` : '—'}</span><span class="pad-name">${esc(padName(p))}</span><span class="pad-rumble">${p.vibrationActuator ? 'Rumble' : ''}</span></li>`).join('')
    : '<li class="empty">No controller found. Connect one by USB or Bluetooth, then press any button on it.</li>';
  $('#set-pad-swap').hidden = pads.length < 2;
  if (!$('#settings').hidden) renderPadMap();
  updateControlsHint();
}
function renderPadMap() {
  const fam = padFamily(input.pads()[0]);
  const pd = settings.pad;
  const presets = [...Object.entries(PAD_PRESETS).map(([id, p]) => [id, p.name]), ['custom', 'Custom']];
  buildSeg($('#set-pad-preset'), presets, pd.preset, v => {
    if (v !== 'custom') { pd.map = { ...PAD_PRESETS[v].map }; }
    pd.preset = v; saveSettings(); renderPadMap(); updateControlsHint();
  });
  $('#set-pad-note').textContent = pd.preset === 'custom' ? 'Your own layout.' : PAD_PRESETS[pd.preset].note;
  const el = $('#set-padmap'); el.innerHTML = '';
  for (const a of PAD_ACTIONS) {
    const row = document.createElement('div'); row.className = 'pm-row'; row.dataset.action = a;
    const lab = document.createElement('span'); lab.className = 'pm-label'; lab.textContent = ACTION_LABEL[a];
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pm-btn'; b.textContent = buttonName(pd.map[a], fam);
    b.onclick = async () => {
      if (input.capturing) return;
      b.classList.add('wait'); b.textContent = 'Press…';
      const i = await input.captureButton();
      if (i != null) {
        // Swap with whatever action already used that button, so nothing is left doubled up.
        const other = PAD_ACTIONS.find(x => x !== a && pd.map[x] === i);
        if (other) pd.map[other] = pd.map[a];
        pd.map[a] = i; pd.preset = 'custom';
        for (const [id, p] of Object.entries(PAD_PRESETS)) if (PAD_ACTIONS.every(x => p.map[x] === pd.map[x])) pd.preset = id;
        saveSettings(); updateControlsHint();
      }
      renderPadMap();
      b.focus?.();
    };
    row.append(lab, b); el.appendChild(row);
  }
}
// Light up the actions being pressed while the Gamepad tab is open.
function padTester() {
  if ($('#settings').hidden) return;
  const pads = input.pads(), pd = settings.pad;
  for (const row of $$('#set-padmap .pm-row')) {
    const i = pd.map[row.dataset.action];
    row.classList.toggle('live', pads.some(p => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5)));
  }
  requestAnimationFrame(padTester);
}
function renderKeys() {
  const head = dup => ['Action', 'Player 1', 'Player 2'].map(t => `<span class="h${dup ? ' h-dup' : ''}">${t}</span>`).join('');
  const el = $('#set-keys'); el.innerHTML = head(false) + head(true);
  for (const a of ACTIONS) {
    const lab = document.createElement('span'); lab.textContent = ACTION_LABEL[a]; el.appendChild(lab);
    for (const p of [0, 1]) {
      const b = document.createElement('button');
      b.textContent = keyLabel(settings.keys[p][a]);
      b.onclick = async () => {
        b.classList.add('wait'); b.textContent = 'press…';
        const code = await input.captureKey();
        if (code) settings.keys[p][a] = code;
        input.keys = settings.keys; saveSettings(); renderKeys(); updateControlsHint();
      };
      el.appendChild(b);
    }
  }
}
function setupSettings() {
  $('#btn-settings').onclick = openSettings;
  for (const t of $$('#set-tabs button')) t.onclick = () => {
    for (const x of $$('#set-tabs button')) x.classList.toggle('on', x === t);
    for (const body of $$('[data-tab-body]')) body.hidden = body.dataset.tabBody !== t.dataset.tab;
  };
  const num = (id, key, after) => $(id).addEventListener('input', e => { settings[key] = +e.target.value; saveSettings(); after && after(); });
  num('#set-volume', 'volume', () => audio.setVolume(settings.volume));
  num('#set-size', 'tsize', applyView); num('#set-opacity', 'topac', applyView);
  for (const [id, key] of [['#set-scanlines', 'scanlines'], ['#set-smooth', 'smooth'], ['#set-stats', 'stats'], ['#set-motion', 'motion'], ['#set-haptics', 'haptics']]) {
    $(id).onchange = e => { settings[key] = e.target.checked; saveSettings(); applyView(); };
  }
  $('#set-server').onchange = e => { settings.server = e.target.value.trim(); saveSettings(); };
  $('#set-forget').onclick = async e => { await forgetRom(); e.currentTarget.textContent = 'Forgotten'; };
  $('#set-change-rom').onclick = () => { closeSettings(); if (game) quitGame(); $('#cart-art').classList.remove('insert'); $('#rom-input').value = ''; show('screen-rom'); };
  $('#set-reset-keys').onclick = () => { settings.keys = structuredClone(DEFAULT_KEYS); input.keys = settings.keys; saveSettings(); renderKeys(); updateControlsHint(); };
  $('#set-close').onclick = () => { closeSettings(); };
  $('#set-autofull').onchange = e => { settings.autoFull = e.target.checked; saveSettings(); };
  $('#set-rumble').onchange = e => { settings.pad.rumble = e.target.checked; saveSettings(); if (e.target.checked) input.rumble(0, 0.6, 160, true); };
  $('#set-pad-hide').onchange = e => { settings.pad.hideTouch = e.target.checked; saveSettings(); applyView(); };
  $('#set-pad-swap').onclick = () => { settings.pad.swap = !settings.pad.swap; saveSettings(); renderPads(); };
  addEventListener('gamepadconnected', e => {
    renderPads();
    const slot = input.pads().findIndex(p => p.index === e.gamepad.index);
    toast(`${padName(e.gamepad)} connected${slot >= 0 && slot < 2 ? ` · Player ${slot + 1}` : ''}`);
    input.rumble(slot, 0.5, 120);
  });
  addEventListener('gamepaddisconnected', e => {
    renderPads();
    if (!input.gamepadCount() && padActive) { padActive = false; applyView(); }
    if (game) toast(`${padName(e.gamepad)} disconnected`);
  });
}

// ---------------------------------------------------------------- online
function serverUrl() {
  if (settings.server) { let u = settings.server.replace(/^http/, 'ws'); if (!/\/ws\/?$/.test(u)) u = u.replace(/\/?$/, '/ws'); return u; }
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}
let lobby = null;
function vsCard(p, extra = '') { return `${avatarSvg(p.avatar || { glyph: 'bolt', color: '#888' }, 54)}<b>${esc(p.name || 'Player')}</b><small>${esc(extra)}</small>`; }
function resetOnlineUi() {
  $('#online-choose').hidden = false; $('#online-wait').hidden = true;
  $('#online-start').hidden = true; $('#online-start').disabled = true; $('#online-delay-field').hidden = true;
  $('#vs-them').className = 'vs-card waiting'; $('#vs-them').innerHTML = '<span class="vs-av"></span><b>Waiting…</b><small>Share the code</small>';
  setStatus('');
  const ci = $('#online-code');
  ci.inputMode = settings.server ? 'text' : 'numeric'; ci.placeholder = settings.server ? 'CODE' : '12345';
  renderSpeed();
}
async function openOnline(joinCode) {
  show('screen-online'); resetOnlineUi();
  if (link) { link.close(); link = null; }
  if (joinCode) { $('#online-code').value = joinCode; connectOnline('join', joinCode); }
}
async function connectOnline(role, code) {
  // Default: free public matchmaking with a 5-digit code. A custom server (Settings → More) uses its own lobby and relay.
  setStatus(settings.server ? 'Connecting to server…' : 'Connecting…');
  link = settings.server ? new OnlineLink(serverUrl()) : new PeerLink();
  lobby = { role, peerOk: false, rtts: [], peer: null };
  link.onmessage = onNetMessage;
  link.addEventListener('room', e => {
    $('#online-choose').hidden = true; $('#online-wait').hidden = false;
    $('#online-room-code').textContent = e.detail;
    $('#vs-me').innerHTML = vsCard(profile.get(), role === 'host' ? 'Host · P1' : 'Guest · P2');
    setStatus(role === 'host' ? 'Waiting for your opponent to join…' : 'Connecting to host…');
  });
  link.addEventListener('error', e => setStatus(e.detail, 'err'));
  link.addEventListener('open', e => {
    setStatus(`Connected (${e.detail === 'p2p' ? 'direct' : 'via server relay'}). Checking ROMs…`);
    clearTimeout(lobby?.slowTimer);
    const p = profile.get();
    link.sendReliable({ t: 'hello', v: PROTOCOL, sha1: rom.sha1, name: p.name, avatar: p.avatar, speed: settings.speed });
  });
  link.addEventListener('peer-left', () => {
    if (game && game.session) { game.stop(); game = null; $('#pause').hidden = true; show('screen-online'); resetOnlineUi(); }
    setStatus('Your opponent left.', 'err');
    if (lobby) lobby.peerOk = false;
    $('#online-start').disabled = true;
  });
  link.addEventListener('closed', () => { if (!game) setStatus('Disconnected from server.', 'err'); });
  if (role !== 'host') lobby.slowTimer = setTimeout(() => { if (link && link.mode === 'connecting') setStatus('Still connecting… Some networks block direct connections; if this doesn\'t finish, try Wi-Fi or mobile data instead.'); }, 9000);
  try { await link.connect(); } catch (e) { setStatus(e.message, 'err'); return; }
  if (role === 'host') link.host(); else link.join(code);
}
function onNetMessage(m) {
  if (game && game.session) {
    if (m.t === 'bye') { toast('Opponent left the match', 4000); setTimeout(quitGame, 1500); return; }
    game.session.receive(m); return;
  }
  switch (m.t) {
    case 'hello':
      if (m.v !== PROTOCOL) { setStatus('Your opponent is running a different version of Turbo.', 'err'); return; }
      lobby.peer = { name: String(m.name || 'Player').slice(0, 16), avatar: m.avatar && AVATAR_GLYPHS.includes(m.avatar.glyph) && AVATAR_COLORS.includes(m.avatar.color) ? m.avatar : null };
      $('#vs-them').className = 'vs-card'; $('#vs-them').innerHTML = vsCard(lobby.peer, lobby.role === 'host' ? 'Guest · P2' : 'Host · P1');
      if (m.sha1 !== rom.sha1) { setStatus('ROM mismatch: you need the same Street Fighter II Turbo (USA) dump as your opponent.', 'err'); return; }
      lobby.peerOk = true;
      if (lobby.role !== 'host' && SPEED_IDS.includes(m.speed)) setSpeedLabels(`Game speed: ${speedLabel(m.speed)} (host's choice)`);
      if (lobby.role === 'host') {
        setStatus('Opponent connected. ROMs match. Measuring ping…', 'ok');
        $('#online-delay-field').hidden = false; $('#online-start').hidden = false;
        let n = 0; const iv = setInterval(() => { if (!link || n++ >= 6) { clearInterval(iv); return; } link.sendReliable({ t: 'lping', at: performance.now() }); }, 250);
      } else setStatus('Connected. ROMs match. Waiting for the host to start…', 'ok');
      break;
    case 'lping': link.sendReliable({ t: 'lpong', at: m.at }); break;
    case 'lpong': {
      lobby.rtts.push(performance.now() - m.at);
      const rtt = Math.min(...lobby.rtts);
      lobby.autoDelay = rtt < 40 ? 1 : rtt < 90 ? 2 : rtt < 150 ? 3 : 4;
      setStatus(`Ready. Ping ${Math.round(rtt)} ms, auto delay ${lobby.autoDelay}.`, 'ok');
      $('#online-start').disabled = false;
      break;
    }
    case 'start': beginOnlineMatch(1, m.delay, SPEED_IDS.includes(m.speed) ? m.speed : 't3'); break;
  }
}
function beginOnlineMatch(side, delay, speed = settings.speed) {
  const session = {
    side, delay, maxRollback: 10,
    send: m => link.sendFast(m), sendReliable: m => link.sendReliable(m),
    onDesync: f => console.warn('desync at frame', f),
    onResynced: () => toast('Resynchronised with opponent'),
  };
  const names = [profile.get().name, lobby?.peer?.name || 'Rival']; if (side === 1) names.reverse();
  startGame({ mode: 'online', boot: 'vs', speed, session, localSides: [side], title: `Online · ${lobby?.peer?.name || 'Rival'}` }, [...names, `Online · ${speedLabel(speed)}`]);
}
function setupOnline() {
  $('#online-host').onclick = () => connectOnline('host');
  $('#online-join-form').onsubmit = e => { e.preventDefault(); const c = $('#online-code').value.trim().toUpperCase(); if (c.length === 5) connectOnline('join', c); else setStatus(settings.server ? 'Room codes are 5 characters.' : 'Room codes are 5 digits.', 'err'); };
  $('#online-back').onclick = () => { if (link) { link.close(); link = null; } show('screen-menu'); };
  $('#online-copy').onclick = async () => {
    const url = `${location.origin}${location.pathname}?join=${link.code}`;
    try { await navigator.clipboard.writeText(url); setStatus('Invite link copied. Send it to your opponent.', 'ok'); } catch { setStatus(url); }
  };
  for (const b of $$('#online-delay button')) b.onclick = () => { for (const x of $$('#online-delay button')) x.classList.remove('on'); b.classList.add('on'); };
  $('#online-start').onclick = () => {
    if (!lobby?.peerOk) return;
    const v = segValue($('#online-delay'));
    const delay = v === 'auto' ? (lobby.autoDelay ?? 2) : +v;
    link.sendReliable({ t: 'start', delay, speed: settings.speed });
    beginOnlineMatch(0, delay);
  };
}

// ---------------------------------------------------------------- boot
async function main() {
  backdrop = new Backdrop($('#backdrop'));
  watchFit();
  setupRomScreen(); setupMenu(); setupSettings(); setupOnline(); setupProfile(); setupSpeed();
  touchpad = new TouchPad($('#touch'), input, { onMenu: () => togglePause() });
  touchpad.setStyle(settings.tstyle);
  new NavPad({
    isInGame: () => current === 'screen-game',
    isBusy: () => input.capturing,
    onActivity: () => { if (!padActive) { padActive = true; applyView(); updateControlsHint(); } },
    onMenu: () => togglePause(),
    onBack: () => {
      if (!$('#settings').hidden) { closeSettings(); return; }
      if (game && !$('#pause').hidden) { togglePause(false); return; }
      const back = document.querySelector('.screen:not([hidden]) [data-back], .screen:not([hidden]) #online-back');
      if (back) back.click();
    },
  });
  addEventListener('touchstart', () => { if (padActive) { padActive = false; applyView(); } }, { passive: true, capture: true });
  applyView();
  matchMedia('(pointer: coarse)').addEventListener?.('change', applyView);
  fetch('core/turbo-core.wasm').then(r => r.arrayBuffer()).then(b => (wasmBytes = b)).catch(() => {});
  const saved = await recallRom();
  if (saved) { try { await acceptRom(await inspectRom(new Uint8Array(saved)), false, false); return; } catch {} }
  show('screen-rom');
}
main();

window.turbo = { get game() { return game; }, profile, CHARACTERS, input, settings };
