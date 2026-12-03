// Keyboard, gamepad and touch input -> SNES pad masks.
import { BTN, SF } from './core.js';

export const ACTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'START', 'SELECT'];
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

// Standard gamepad mapping, SF layout: X=LP Y=MP RB=HP / A=LK B=MK RT=HK
const PAD_BUTTONS = { 2: 'LP', 3: 'MP', 5: 'HP', 0: 'LK', 1: 'MK', 7: 'HK', 4: 'HP', 6: 'HK', 9: 'START', 8: 'SELECT', 12: 'UP', 13: 'DOWN', 14: 'LEFT', 15: 'RIGHT' };

export function keyLabel(code) {
  if (!code) return '—';
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '').replace(/^Numpad/, 'Num ').replace('Right', ' R').replace('Left', ' L').trim();
}

export class Input {
  constructor(keys) {
    this.keys = keys || structuredClone(DEFAULT_KEYS);
    this.down = new Set();
    this.touchMask = 0;
    this.enabled = true;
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
  gamepad(index) {
    const pads = (navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean);
    const gp = pads[index]; if (!gp) return 0;
    let m = 0;
    gp.buttons.forEach((b, i) => { if (b.pressed && PAD_BUTTONS[i]) m |= ACTION_MASK[PAD_BUTTONS[i]]; });
    const [x, y] = gp.axes;
    if (x < -0.5) m |= BTN.LEFT; if (x > 0.5) m |= BTN.RIGHT;
    if (y < -0.5) m |= BTN.UP; if (y > 0.5) m |= BTN.DOWN;
    return m;
  }
  gamepadCount() { return (navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean).length; }

  // Pad for a local player. `solo` = only one local human, so every device controls them.
  read(player, solo) {
    if (!this.enabled) return 0;
    if (solo) return this.keyboard(0) | this.keyboard(1) | this.gamepad(0) | this.gamepad(1) | this.touchMask;
    return this.keyboard(player) | this.gamepad(player) | (player === 0 ? this.touchMask : 0);
  }

  // Wait for the next key press (for rebinding).
  captureKey() {
    return new Promise(resolve => {
      const h = e => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', h, true); resolve(e.code === 'Escape' ? null : e.code); };
      addEventListener('keydown', h, true);
    });
  }

  // On-screen controls for touch devices.
  attachTouch(root) {
    const active = new Map(); // pointerId -> mask
    const update = () => { let m = 0; for (const v of active.values()) m |= v; this.touchMask = m; };
    const dpad = root.querySelector('[data-touch-dpad]');
    const dpadMask = e => {
      const r = dpad.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      let m = 0;
      if (dx < -0.35) m |= BTN.LEFT; if (dx > 0.35) m |= BTN.RIGHT;
      if (dy < -0.35) m |= BTN.UP; if (dy > 0.35) m |= BTN.DOWN;
      return m;
    };
    dpad.addEventListener('pointerdown', e => { dpad.setPointerCapture(e.pointerId); active.set(e.pointerId, dpadMask(e)); update(); e.preventDefault(); });
    dpad.addEventListener('pointermove', e => { if (active.has(e.pointerId)) { active.set(e.pointerId, dpadMask(e)); update(); } });
    for (const b of root.querySelectorAll('[data-touch-btn]')) {
      const mask = ACTION_MASK[b.dataset.touchBtn];
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); active.set(e.pointerId, mask); b.classList.add('on'); update(); e.preventDefault(); });
      const up = e => { active.delete(e.pointerId); b.classList.remove('on'); update(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
    const end = e => { active.delete(e.pointerId); update(); };
    dpad.addEventListener('pointerup', end); dpad.addEventListener('pointercancel', end);
  }
}
