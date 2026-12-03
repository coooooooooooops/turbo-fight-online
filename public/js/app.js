// Turbo app: screens, game loop, modes (Arcade, VS Local, VS Bot, VS Online, Bot vs Bot).
import { TurboCore } from './core.js';
import { BOOT, CHARACTERS } from './sf2t.js';
import { Bot, DIFFICULTY } from './bot.js';
import { RollbackSession } from './netplay.js';
import { OnlineLink } from './transport.js';
import { Input, DEFAULT_KEYS, ACTIONS, ACTION_LABEL, keyLabel } from './input.js';
import { AudioOut } from './audio.js';
import { readRomFile, inspectRom, rememberRom, recallRom, forgetRom } from './romfile.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const FRAME_MS = 1000 / 60.0988;
const PROTOCOL = 1;

// ---------------------------------------------------------------- settings
const settings = (() => {
  const defaults = { volume: 0.7, scanlines: false, aspect: true, stats: true, touch: matchMedia('(pointer: coarse)').matches, keys: structuredClone(DEFAULT_KEYS), server: '', botLevel: 1, botLevel2: 2, botSide: 0 };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('turbo.settings') || '{}'); } catch {}
  return { ...defaults, ...saved };
})();
function saveSettings() { try { localStorage.setItem('turbo.settings', JSON.stringify(settings)); } catch {} }

const input = new Input(settings.keys);
const audio = new AudioOut();
audio.setVolume(settings.volume);
let rom = null;
let wasmBytes = null;
let game = null;
let link = null;

// ---------------------------------------------------------------- screens
function show(id) {
  for (const s of $$('.screen')) s.hidden = s.id !== id;
  input.enabled = id === 'screen-game';
}
function setStatus(text, kind = '') { const el = $('#online-status'); el.textContent = text; el.className = 'status ' + kind; }
function toast(text, ms = 2500) { const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms); }

// ---------------------------------------------------------------- ROM
async function acceptRom(info, remember) {
  rom = info;
  if (remember) rememberRom(info.data);
  const chip = $('#rom-chip');
  chip.textContent = info.known || info.title || 'Unknown ROM';
  chip.classList.toggle('warn', !info.known);
  chip.title = info.known ? 'Verified: ' + info.known : 'This ROM is not the verified Street Fighter II Turbo (USA) dump. The game may run, but the bot and online play are built for that version.';
  const join = new URLSearchParams(location.search).get('join');
  if (join) { history.replaceState(null, '', location.pathname); openOnline(join); }
  else show('screen-menu');
}

async function handleRomFile(file) {
  const err = $('#rom-error'); err.hidden = true;
  try {
    const info = await readRomFile(file);
    if (!info.looksLikeSF2T && !info.known) throw new Error(`This doesn't look like Street Fighter II Turbo (internal title: "${info.title || 'none'}").`);
    await acceptRom(info, $('#rom-remember').checked);
  } catch (e) { err.textContent = e.message; err.hidden = false; }
}

function setupRomScreen() {
  const drop = $('#rom-drop');
  $('#rom-input').addEventListener('change', e => e.target.files[0] && handleRomFile(e.target.files[0]));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) handleRomFile(e.dataTransfer.files[0]); });
}

// ---------------------------------------------------------------- game runner
class Game {
  constructor(o) {
    this.mode = o.mode;            // arcade | local | bot | watch | online
    this.bots = o.bots || [null, null];
    this.sessionOpts = o.session || null;
    this.session = null;
    this.boot = o.boot || 'none';
    this.localSides = o.localSides || [0];
    this.running = false;
    this.paused = false;
    this.stalled = 0;
    this.saved = null;
  }

  async start() {
    this.core = await TurboCore.create(wasmBytes);
    this.core.loadRom(rom.data);
    for (const [a, b] of BOOT[this.boot]) this.core.frame(a, b, false);
    if (this.sessionOpts) this.session = new RollbackSession({ ...this.sessionOpts, core: this.core });
    this.canvas = $('#screen');
    this.ctx2d = this.canvas.getContext('2d');
    this.img = this.ctx2d.createImageData(256, 224);
    show('screen-game');
    applyView();
    audio.clear();
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(t => this.loop(t));
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); audio.clear(); }

  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(t => this.loop(t));
    if (this.paused && !this.session) { this.last = now; return; }
    this.acc += Math.min(now - this.last, 250);
    this.last = now;
    let steps = 0;
    while (this.acc >= FRAME_MS && steps < 4) {
      const lastStep = this.acc < FRAME_MS * 2 || steps === 3;
      if (this.session ? this.netTick(lastStep) : this.tick(lastStep)) { this.acc -= FRAME_MS; steps++; }
      else break;
    }
    if (this.acc > FRAME_MS * 8) this.acc = FRAME_MS; // don't spiral after a hitch
    if (steps) this.draw();
    this.hud();
  }

  padFor(side) {
    if (this.bots[side]) return this.bots[side].step(this.core);
    if (!this.localSides.includes(side)) return 0;
    return input.read(side, this.localSides.length === 1);
  }

  tick(render) {
    const p0 = this.padFor(0), p1 = this.padFor(1);
    this.core.frame(p0, p1, render);
    audio.push(this.core.audio());
    return true;
  }

  netTick(render) {
    const s = this.session;
    if (s.shouldWait()) return true; // consume this tick without advancing: lets the peer catch up
    s.setLocalInput(this.paused ? 0 : input.read(0, true));
    if (!s.advance(render)) { this.stalled++; return false; }
    this.stalled = 0;
    audio.push(this.core.audio());
    return true;
  }

  draw() {
    this.img.data.set(this.core.framebuffer());
    this.ctx2d.putImageData(this.img, 0, 0);
  }

  hud() {
    const el = $('#hud');
    if (this.session && settings.stats) {
      const s = this.session;
      el.textContent = `${link?.mode === 'relay' ? 'relay' : 'p2p'}  ping ${Math.round(s.rtt)}ms  delay ${s.delay}  rollback ${s.stats.maxRoll}f` + (this.stalled > 20 ? '\nwaiting for opponent…' : '');
      if (this.stalled > 20) s.stats.maxRoll = 0;
    } else el.textContent = '';
  }

  saveState() { this.saved = this.core.saveState(); toast('State saved'); }
  loadState() { if (this.saved) { this.core.loadState(this.saved); toast('State loaded'); } else toast('No saved state yet'); }
  reset() { this.core.reset(); this.bots.forEach(b => b && b.reset()); toast('Reset'); }
}

async function startGame(opts) {
  if (game) game.stop();
  await audio.start().catch(() => {});
  if (!wasmBytes) wasmBytes = await (await fetch('core/turbo-core.wasm')).arrayBuffer();
  game = new Game(opts);
  await game.start();
  $('#pause-bot').hidden = !game.bots.some(Boolean);
  buildSeg($('#pause-bot-level'), DIFFICULTY.map((d, i) => [i, d.name]), (game.bots.find(Boolean) || { level: 0 }).level, v => { game.bots.forEach(b => b && b.setLevel(+v)); });
  for (const el of $$('.offline-only')) el.hidden = !!game.session;
  $('#pause-title').textContent = game.session ? 'Menu' : 'Paused';
}

function quitGame() {
  if (game) game.stop();
  game = null;
  $('#pause').hidden = true;
  if (link) { link.sendReliable({ t: 'bye' }); link.close(); link = null; }
  show('screen-menu');
}

function togglePause(force) {
  if (!game) return;
  const p = $('#pause');
  const open = force !== undefined ? force : p.hidden;
  p.hidden = !open;
  game.paused = open;
  input.enabled = !open;
}

function applyView() {
  $('#stage').classList.toggle('tv', settings.aspect);
  $('#scanlines').hidden = !settings.scanlines;
  $('#touch').hidden = !settings.touch;
  document.body.classList.toggle('touch-on', settings.touch);
}

// ---------------------------------------------------------------- menus
function buildSeg(el, items, current, onPick) {
  el.innerHTML = '';
  for (const [v, label] of items) {
    const b = document.createElement('button');
    b.textContent = label; b.dataset.v = v;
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
  $('#bot-title').textContent = watch ? 'Bot vs Bot' : 'VS Bot';
  $('#bot-side-field').hidden = watch;
  $('#bot-level2-field').hidden = !watch;
  $('#bot-level-label').textContent = watch ? 'Player 1 bot difficulty' : 'Bot difficulty';
  const levels = DIFFICULTY.map((d, i) => [i, d.name]);
  buildSeg($('#bot-level'), levels, settings.botLevel, v => { settings.botLevel = +v; saveSettings(); });
  buildSeg($('#bot-level2'), levels, settings.botLevel2, v => { settings.botLevel2 = +v; saveSettings(); });
  buildSeg($('#bot-side'), [[0, 'Player 1'], [1, 'Player 2']], settings.botSide, v => { settings.botSide = +v; saveSettings(); });
  show('screen-bot');
}

function setupMenu() {
  for (const b of $$('.mode')) b.onclick = () => {
    const m = b.dataset.mode;
    if (m === 'arcade') startGame({ mode: 'arcade', boot: 'none', localSides: [0] });
    if (m === 'local') startGame({ mode: 'local', boot: 'vs', localSides: [0, 1] });
    if (m === 'bot' || m === 'watch') openBotSetup(m);
    if (m === 'online') openOnline();
  };
  for (const b of $$('[data-back]')) b.onclick = () => show('screen-menu');
  $('#bot-go').onclick = () => {
    const seed = (Math.random() * 2 ** 32) >>> 0;
    if (botMode === 'watch') {
      startGame({ mode: 'watch', boot: 'vs', localSides: [], bots: [new Bot(0, settings.botLevel, seed), new Bot(1, settings.botLevel2, seed + 1)] });
    } else {
      const human = settings.botSide, botSide = 1 - human;
      const bots = [null, null]; bots[botSide] = new Bot(botSide, settings.botLevel, seed);
      startGame({ mode: 'bot', boot: 'vs', localSides: [human], bots });
    }
  };
  $('#btn-pause').onclick = () => togglePause();
  $('#p-resume').onclick = () => togglePause(false);
  $('#p-save').onclick = () => { game.saveState(); togglePause(false); };
  $('#p-load').onclick = () => { game.loadState(); togglePause(false); };
  $('#p-reset').onclick = () => { game.reset(); togglePause(false); };
  $('#p-quit').onclick = quitGame;
  $('#p-settings').onclick = openSettings;
  addEventListener('keydown', e => {
    if (e.code === 'Escape' && game && $('#settings').hidden) { e.preventDefault(); togglePause(); }
  });
  updateControlsHint();
}

function updateControlsHint() {
  const k = settings.keys[0];
  $('#controls-hint').textContent = `Player 1: ${['UP', 'LEFT', 'DOWN', 'RIGHT'].map(a => keyLabel(k[a])).join(' ')} to move · punches ${['LP', 'MP', 'HP'].map(a => keyLabel(k[a])).join(' ')} · kicks ${['LK', 'MK', 'HK'].map(a => keyLabel(k[a])).join(' ')} · Start ${keyLabel(k.START)} · Esc for the menu. Gamepads work too.`;
}

// ---------------------------------------------------------------- settings UI
function openSettings() {
  $('#set-volume').value = settings.volume;
  $('#set-scanlines').checked = settings.scanlines;
  $('#set-aspect').checked = settings.aspect;
  $('#set-stats').checked = settings.stats;
  $('#set-touch').checked = settings.touch;
  $('#set-server').value = settings.server;
  renderKeys();
  $('#settings').hidden = false;
}
function renderKeys() {
  const el = $('#set-keys'); el.innerHTML = '<span class="h">Action</span><span class="h">Player 1</span><span class="h">Player 2</span>';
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
  $('#set-volume').oninput = e => { settings.volume = +e.target.value; audio.setVolume(settings.volume); saveSettings(); };
  for (const [id, key] of [['#set-scanlines', 'scanlines'], ['#set-aspect', 'aspect'], ['#set-stats', 'stats'], ['#set-touch', 'touch']]) {
    $(id).onchange = e => { settings[key] = e.target.checked; saveSettings(); applyView(); };
  }
  $('#set-server').onchange = e => { settings.server = e.target.value.trim(); saveSettings(); };
  $('#set-forget').onclick = async () => { await forgetRom(); toastOrAlert('The remembered ROM was removed from this device.'); };
  $('#set-reset-keys').onclick = () => { settings.keys = structuredClone(DEFAULT_KEYS); input.keys = settings.keys; saveSettings(); renderKeys(); updateControlsHint(); };
  $('#set-close').onclick = () => { $('#settings').hidden = true; };
}
function toastOrAlert(msg) { if (game) toast(msg); else alert(msg); }

// ---------------------------------------------------------------- online
function serverUrl() {
  if (settings.server) return settings.server.replace(/^http/, 'ws').replace(/\/?$/, settings.server.endsWith('/ws') ? '' : '/ws');
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}

let lobby = null;
function resetOnlineUi() {
  $('#online-choose').hidden = false; $('#online-wait').hidden = true;
  $('#online-start').hidden = true; $('#online-start').disabled = true; $('#online-delay-field').hidden = true;
  setStatus('');
}

async function openOnline(joinCode) {
  show('screen-online');
  resetOnlineUi();
  if (link) { link.close(); link = null; }
  if (joinCode) { $('#online-code').value = joinCode; connectOnline('join', joinCode); }
}

async function connectOnline(role, code) {
  if (!settings.server && !(await fetch('healthz').then(r => r.ok).catch(() => false))) { setStatus('Online play needs the Turbo server. Run "npm start" from the project and open the page it prints, or set a server address in Settings.', 'err'); return; }
  if (location.protocol === 'file:' && !settings.server) { setStatus('Online play needs the Turbo server. Run "npm start" and open the page it prints, or set a server in Settings.', 'err'); return; }
  setStatus('Connecting to server…');
  link = new OnlineLink(serverUrl());
  lobby = { role, peerOk: false, rtts: [], delay: 'auto' };
  link.onmessage = onNetMessage;
  link.addEventListener('room', e => {
    $('#online-choose').hidden = true; $('#online-wait').hidden = false;
    $('#online-room-code').textContent = e.detail;
    setStatus(role === 'host' ? 'Waiting for your opponent to join…' : 'Connecting to host…');
  });
  link.addEventListener('error', e => setStatus(e.detail, 'err'));
  link.addEventListener('open', e => {
    setStatus(`Connected (${e.detail === 'p2p' ? 'direct' : 'via server relay'}). Checking ROMs…`);
    link.sendReliable({ t: 'hello', v: PROTOCOL, sha1: rom.sha1 });
  });
  link.addEventListener('peer-left', () => {
    if (game && game.session) { game.stop(); game = null; $('#pause').hidden = true; show('screen-online'); resetOnlineUi(); }
    setStatus('Your opponent left.', 'err');
    if (lobby) lobby.peerOk = false;
    $('#online-start').disabled = true;
  });
  link.addEventListener('closed', () => { if (!game) setStatus('Disconnected from server.', 'err'); });
  try { await link.connect(); } catch (e) { setStatus(e.message, 'err'); return; }
  if (role === 'host') link.host(); else link.join(code);
}

function onNetMessage(m) {
  if (game && game.session) {
    if (m.t === 'bye') { toast('Opponent left the match', 4000); setTimeout(quitGame, 1500); return; }
    game.session.receive(m);
    return;
  }
  switch (m.t) {
    case 'hello':
      if (m.v !== PROTOCOL) { setStatus('Your opponent is running a different version of Turbo.', 'err'); return; }
      if (m.sha1 !== rom.sha1) { setStatus('ROM mismatch: you and your opponent have different ROM files. Both need the same Street Fighter II Turbo (USA) dump.', 'err'); return; }
      lobby.peerOk = true;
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
      setStatus(`Opponent connected. ROMs match. Ping ${Math.round(rtt)} ms (auto delay ${lobby.autoDelay}).`, 'ok');
      $('#online-start').disabled = false;
      break;
    }
    case 'start': beginOnlineMatch(1, m.delay); break;
  }
}

function beginOnlineMatch(side, delay) {
  const session = {
    side, delay, maxRollback: 10,
    send: m => link.sendFast(m), sendReliable: m => link.sendReliable(m),
    onDesync: f => console.warn('desync at frame', f),
    onResynced: () => toast('Resynchronised with opponent'),
  };
  startGame({ mode: 'online', boot: 'vs', session, localSides: [side] });
}

function setupOnline() {
  $('#online-host').onclick = () => connectOnline('host');
  $('#online-join-form').onsubmit = e => { e.preventDefault(); const c = $('#online-code').value.trim().toUpperCase(); if (c.length === 5) connectOnline('join', c); else setStatus('Room codes are 5 characters.', 'err'); };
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
    link.sendReliable({ t: 'start', delay });
    beginOnlineMatch(0, delay);
  };
}

// ---------------------------------------------------------------- boot
async function main() {
  setupRomScreen(); setupMenu(); setupSettings(); setupOnline();
  input.attachTouch($('#touch'));
  // Online play needs the Turbo server; detect when the page is hosted without it.
  fetch('healthz').then(r => r.ok ? r.text() : '').catch(() => '').then(t => {
    if (t.trim() === 'ok' || settings.server) return;
    const card = document.querySelector('[data-mode=online] .mode-desc');
    if (card) card.textContent = 'Needs the Turbo server (npm start). Online play is not available on this copy of the page.';
  });
  // Pre-fetch the emulator core.
  fetch('core/turbo-core.wasm').then(r => r.arrayBuffer()).then(b => (wasmBytes = b)).catch(() => {});
  const saved = await recallRom();
  if (saved) {
    try { await acceptRom(await inspectRom(new Uint8Array(saved)), false); return; } catch {}
  }
  show('screen-rom');
}
main();

// exposed for debugging/tests
window.turbo = { get game() { return game; }, CHARACTERS };
