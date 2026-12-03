// Keyboard, gamepad and touch input -> SNES pad masks.
import { BTN, SF } from './core.js';

export const ACTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'START', 'SELECT'];
export const PAD_ACTIONS = ['LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'START', 'SELECT'];
export const ACTION_LABEL = {
  UP: 'Up', DOWN: 'Down', LEFT: 'Left', RIGHT: 'Right', LP: 'Light punch', MP: 'Medium punch', HP: 'Heavy punch',
  LK: 'Light kick', MK: 'Medium kick', HK: 'Heavy kick', START: 'Start', SELECT: 'Select',
};
const ACTION_MASK = {
  UP: BTN.UP, DOWN: BTN.DOWN, LEFT: BTN.LEFT, RIGHT: BTN.RIGHT,
  LP: SF.LP, MP: SF.MP, HP: SF.HP, LK: SF.LK, MK: SF.MK, HK: SF.HK, START: BTN.START, SELECT: BTN.SELECT,
};

export const DEFAULT_KEYS = [
  { UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight', LP: 'KeyA', MP: 'KeyS', HP: 'KeyD', LK: 'KeyZ', MK: 'KeyX', HK: 'KeyC', START: 'Enter', SELECT: 'ShiftRight' },
  { UP: 'KeyI', DOWN: 'KeyK', LEFT: 'KeyJ', RIGHT: 'KeyL', LP: 'KeyR', MP: 'KeyT', HP: 'KeyY', LK: 'KeyF', MK: 'KeyG', HK: 'KeyH', START: 'Backspace', SELECT: 'Backslash' },
];

// Standard Gamepad API button indices:
// 0 bottom, 1 right, 2 left, 3 top, 4 LB, 5 RB, 6 LT, 7 RT, 8 back/select, 9 start, 10/11 sticks, 12-15 d-pad, 16 home
export const PAD_PRESETS = {
  // Six buttons like an arcade panel: punches on the top row (left, top, RB), kicks below (bottom, right, RT)
  arcade: { name: 'Arcade', note: 'Punches: left, top, RB. Kicks: bottom, right, RT.', map: { LP: 2, MP: 3, HP: 5, LK: 0, MK: 1, HK: 7, START: 9, SELECT: 8 } },
  // The Super NES game's own layout: Y X L punch, B A R kick
  snes: { name: 'Retro console', note: 'Like the original game: Y X L punch, B A R kick.', map: { LP: 2, MP: 3, HP: 4, LK: 0, MK: 1, HK: 5, START: 9, SELECT: 8 } },
};
export const DEFAULT_PAD = { preset: 'arcade', map: { ...PAD_PRESETS.arcade.map }, swap: false, rumble: true, hideTouch: true };

const NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right', 'Home'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'PS'],
  nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right', 'Home'],
};
export function padFamily(gp) {
  const id = (gp && gp.id || '').toLowerCase();
  if (/xbox|045e|xinput/.test(id)) return 'xbox';
  if (/054c|playstation|dualsense|dualshock/.test(id)) return 'ps';
  if (/057e|nintendo|pro controller|joy-con|8bitdo sn30|snes/.test(id)) return 'nin';
  return 'xbox';
}
export function buttonName(i, family = 'xbox') { return NAMES[family][i] ?? `Button ${i}`; }
export function padName(gp) {
  const raw = (gp.id || '').replace(/\(.*?\)/g, '').replace(/vendor:.*$/i, '').replace(/\s+/g, ' ').trim();
  if (raw && !/^[0-9a-f-]+$/i.test(raw)) return raw;
  return { ps: 'PlayStation controller', nin: 'Nintendo-style controller', xbox: 'Gamepad' }[padFamily(gp)];
}

const ARROWS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Bksp', Backslash: '\\', Escape: 'Esc', Space: 'Space', Slash: '/', Period: '.', Comma: ',', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' };
export function keyLabel(code) {
  if (!code) return '—';
  if (ARROWS[code]) return ARROWS[code];
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ')
    .replace(/^(Shift|Control|Alt|Meta)(Right|Left)$/, (_, k, s) => `${s === 'Right' ? 'R' : 'L'} ${k === 'Control' ? 'Ctrl' : k}`).trim();
}

const allPads = () => (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(p => p && p.connected !== false);

export class Input {
  constructor(keys, pad) {
    this.keys = keys || structuredClone(DEFAULT_KEYS);
    this.pad = pad || structuredClone(DEFAULT_PAD);
    this.down = new Set();
    this.touchMask = 0;
    this.enabled = true;
    this.capturing = false;
    addEventListener('keydown', e => {
      if (!this.enabled || e.target.closest?.('input,select,textarea')) return;
      if (this.isBound(e.code)) { e.preventDefault(); this.down.add(e.code); }
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }
  isBound(code) { return this.keys.some(m => Object.values(m).includes(code)); }

  keyboard(player) {
    const map = this.keys[player]; let m = 0;
    for (const a of ACTIONS) if (map[a] && this.down.has(map[a])) m |= ACTION_MASK[a];
    return m;
  }

  /** Connected pads in player order (first connected = Player 1, unless swapped). */
  pads() {
    const list = allPads().sort((a, b) => a.index - b.index);
    if (this.pad.swap && list.length >= 2) [list[0], list[1]] = [list[1], list[0]];
    return list;
  }
  padMask(gp) {
    if (!gp) return 0;
    let m = 0;
    const map = this.pad.map;
    for (const a of PAD_ACTIONS) { const b = gp.buttons[map[a]]; if (b && (b.pressed || b.value > 0.5)) m |= ACTION_MASK[a]; }
    const btn = i => gp.buttons[i] && gp.buttons[i].pressed;
    if (btn(12)) m |= BTN.UP; if (btn(13)) m |= BTN.DOWN; if (btn(14)) m |= BTN.LEFT; if (btn(15)) m |= BTN.RIGHT;
    // Left stick, 8-way with a radial dead zone (diagonals need the stick roughly at 45 degrees).
    const x = gp.axes[0] || 0, y = gp.axes[1] || 0;
    if (Math.hypot(x, y) > 0.5) {
      if (Math.abs(x) > Math.abs(y) * 0.414) m |= x < 0 ? BTN.LEFT : BTN.RIGHT;
      if (Math.abs(y) > Math.abs(x) * 0.414) m |= y < 0 ? BTN.UP : BTN.DOWN;
    }
    // Some pads report the d-pad as a hat on axis 9 instead of buttons 12-15.
    if (gp.mapping !== 'standard' && gp.axes.length > 9) {
      const h = gp.axes[9];
      if (h >= -1.05 && h <= 1.05) {
        const pos = Math.round((h + 1) / (2 / 7)); // 0 up, clockwise, 8 = centred
        if ([7, 0, 1].includes(pos)) m |= BTN.UP; if ([1, 2, 3].includes(pos)) m |= BTN.RIGHT;
        if ([3, 4, 5].includes(pos)) m |= BTN.DOWN; if ([5, 6, 7].includes(pos)) m |= BTN.LEFT;
      }
    }
    return m;
  }
  gamepad(player) { return this.padMask(this.pads()[player]); }
  gamepadCount() { return allPads().length; }

  // Pad for a local player. `solo` = only one local human, so every device controls them.
  read(player, solo) {
    if (!this.enabled || this.capturing) return 0;
    if (solo) {
      let m = this.keyboard(0) | this.keyboard(1) | this.touchMask;
      for (const gp of this.pads()) m |= this.padMask(gp);
      return m;
    }
    return this.keyboard(player) | this.gamepad(player) | (player === 0 ? this.touchMask : 0);
  }

  /** Rumble a player's pad (all pads when solo). strength 0..1 */
  rumble(player, strength = 0.6, ms = 140, solo = false) {
    if (!this.pad.rumble) return;
    const targets = solo ? this.pads() : [this.pads()[player]];
    for (const gp of targets) {
      const act = gp && gp.vibrationActuator;
      if (!act) continue;
      try {
        if (act.playEffect) act.playEffect(act.type || 'dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.7) }).catch(() => {});
        else if (act.pulse) act.pulse(Math.min(1, strength), ms);
      } catch {}
    }
  }

  // Wait for the next key press (for rebinding).
  captureKey() {
    return new Promise(resolve => {
      const h = e => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', h, true); resolve(e.code === 'Escape' ? null : e.code); };
      addEventListener('keydown', h, true);
    });
  }

  // Wait for the next gamepad button (for rebinding). Resolves null on Esc or after 6 s.
  captureButton() {
    this.capturing = true;
    return new Promise(resolve => {
      const t0 = performance.now();
      let armed = false;
      const done = v => { this.capturing = false; removeEventListener('keydown', esc, true); resolve(v); };
      const esc = e => { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
      addEventListener('keydown', esc, true);
      const poll = () => {
        if (!this.capturing) return;
        if (performance.now() - t0 > 6000) return done(null);
        const pressed = [];
        for (const gp of allPads()) gp.buttons.forEach((b, i) => { if ((b.pressed || b.value > 0.5) && i < 12) pressed.push(i); });
        if (!armed) { if (!pressed.length) armed = true; }   // wait for the button that opened this to be released
        else if (pressed.length) return done(pressed[0]);
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    });
  }
}
