// On-screen controls. Two looks: 'glass' (transparent, SF labels) and 'retro' (SNES pad).
// Fingers can slide between buttons; landing between two buttons presses both.
import { BTN, SF } from './core.js';

const MASK = { UP: BTN.UP, DOWN: BTN.DOWN, LEFT: BTN.LEFT, RIGHT: BTN.RIGHT, LP: SF.LP, MP: SF.MP, HP: SF.HP, LK: SF.LK, MK: SF.MK, HK: SF.HK, START: BTN.START, SELECT: BTN.SELECT };

// SNES letters for the SF actions (the game's default layout)
const RETRO = { LP: 'Y', MP: 'X', HP: 'L', LK: 'B', MK: 'A', HK: 'R' };

function template(style) {
  if (style === 'retro') return `
    <div class="snes">
      <i class="snes-bridge"></i>
      <div class="grp grp-l">
        <button class="shoulder sh-l" data-act="HP"><span>L</span><small>HP</small></button>
        <i class="lobe"></i>
        <div class="dpad-zone"><i class="dpad-well"></i><div class="dpad cross" data-dpad>
          <i class="arm up"></i><i class="arm down"></i><i class="arm left"></i><i class="arm right"></i><i class="hub"></i>
        </div></div>
      </div>
      <div class="bridge-ui">
        <span class="brand">TURBO</span>
        <div class="pills"><button class="pill" data-act="SELECT"><span>SELECT</span></button><button class="pill" data-act="START"><span>START</span></button></div>
        <button class="mini-menu" data-menu aria-label="Menu"><i></i><i></i><i></i></button>
      </div>
      <div class="grp grp-r">
        <button class="shoulder sh-r" data-act="HK"><span>R</span><small>HK</small></button>
        <i class="lobe"></i>
        <div class="face-zone">
          <i class="groove g-xa"></i><i class="groove g-yb"></i>
          <button class="face fx" data-act="MP"><span>X</span></button><b class="flab lx">MP</b>
          <button class="face fy" data-act="LP"><span>Y</span></button><b class="flab ly">LP</b>
          <button class="face fa" data-act="MK"><span>A</span></button><b class="flab la">MK</b>
          <button class="face fb" data-act="LK"><span>B</span></button><b class="flab lb">LK</b>
        </div>
      </div>
    </div>`;
  return `
    <div class="pad-half pad-left">
      <div class="dpad ring" data-dpad><i class="notch up"></i><i class="notch down"></i><i class="notch left"></i><i class="notch right"></i><i class="thumb"></i></div>
    </div>
    <div class="pad-mid">
      <div class="pills"><button class="pill" data-act="SELECT"><span>SELECT</span></button><button class="pill" data-act="START"><span>START</span></button></div>
      <button class="mini-menu" data-menu aria-label="Menu"><i></i><i></i><i></i></button>
    </div>
    <div class="pad-half pad-right">
      <div class="glass-grid">
        <button class="gb p" data-act="LP"><span>LP</span></button><button class="gb p" data-act="MP"><span>MP</span></button><button class="gb p" data-act="HP"><span>HP</span></button>
        <button class="gb k" data-act="LK"><span>LK</span></button><button class="gb k" data-act="MK"><span>MK</span></button><button class="gb k" data-act="HK"><span>HK</span></button>
      </div>
    </div>`;
}

export class TouchPad {
  constructor(root, input, { onMenu } = {}) {
    this.root = root; this.input = input; this.onMenu = onMenu;
    this.pointers = new Map(); // id -> { kind:'dpad'|'btn', mask }
    this.haptics = true;
    const opts = { passive: false };
    root.addEventListener('pointerdown', e => this.down(e), opts);
    root.addEventListener('pointermove', e => this.move(e), opts);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(t, e => this.up(e), opts);
    root.addEventListener('contextmenu', e => e.preventDefault());
  }

  setStyle(style) {
    this.style = style;
    this.root.dataset.style = style;
    this.root.innerHTML = template(style);
    this.dpad = this.root.querySelector('[data-dpad]');
    this.buttons = [...this.root.querySelectorAll('[data-act]')];
    this.root.querySelector('[data-menu]').addEventListener('click', () => this.onMenu && this.onMenu());
    this.pointers.clear(); this.sync();
  }

  dpadMask(x, y) {
    const r = this.dpad.getBoundingClientRect();
    const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist < r.width * 0.12) return 0;
    // 8-way with generous diagonals (each diagonal covers 50°)
    const a = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    let m = 0;
    if (a > 290 || a < 70) m |= BTN.RIGHT;
    if (a > 110 && a < 250) m |= BTN.LEFT;
    if (a > 20 && a < 160) m |= BTN.DOWN;
    if (a > 200 && a < 340) m |= BTN.UP;
    const th = this.dpad.querySelector('.thumb');
    if (th) { const k = Math.min(1, dist / (r.width * .4)); th.style.transform = `translate(${dx / dist * k * r.width * .22}px, ${dy / dist * k * r.width * .22}px)`; }
    return m;
  }

  buttonsAt(x, y) {
    const hits = [];
    for (const b of this.buttons) {
      const r = b.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // elliptical hit area matching each button's box (circles stay circles)
      const d = Math.hypot((x - cx) / (r.width / 2), (y - cy) / (r.height / 2));
      if (d < 1.12) hits.push({ b, d });
    }
    hits.sort((p, q) => p.d - q.d);
    // Between two buttons (both close): press both — handy for multi-button inputs.
    const out = hits.slice(0, 1);
    if (hits[1] && hits[1].d < 1.05 && hits[0].d > 0.55 && ['pill'].every(c => !hits[1].b.classList.contains(c))) out.push(hits[1]);
    return out.map(h => h.b);
  }

  down(e) {
    if (e.target.closest('[data-menu]')) return;
    e.preventDefault();
    const onDpad = this.dpad && e.target.closest('[data-dpad], .dpad-zone, .grp-l .lobe');
    try { this.root.setPointerCapture(e.pointerId); } catch {}
    if (onDpad) this.pointers.set(e.pointerId, { kind: 'dpad', mask: this.dpadMask(e.clientX, e.clientY) });
    else this.pointers.set(e.pointerId, { kind: 'btn', els: this.buttonsAt(e.clientX, e.clientY) });
    this.sync(true);
  }
  move(e) {
    const p = this.pointers.get(e.pointerId); if (!p) return;
    e.preventDefault();
    if (p.kind === 'dpad') p.mask = this.dpadMask(e.clientX, e.clientY);
    else p.els = this.buttonsAt(e.clientX, e.clientY);
    this.sync(true);
  }
  up(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.pointers.get(e.pointerId);
    if (p.kind === 'dpad') { const th = this.dpad.querySelector('.thumb'); if (th) th.style.transform = ''; }
    this.pointers.delete(e.pointerId); this.sync();
  }

  sync(feedback) {
    let mask = 0; const on = new Set(); let dmask = 0;
    for (const p of this.pointers.values()) {
      if (p.kind === 'dpad') { mask |= p.mask; dmask |= p.mask; }
      else for (const b of p.els) { mask |= MASK[b.dataset.act]; on.add(b); }
    }
    if (feedback && this.haptics && navigator.vibrate && (mask & ~this.lastMask)) { try { navigator.vibrate(8); } catch {} }
    this.lastMask = mask;
    for (const b of this.buttons || []) b.classList.toggle('on', on.has(b));
    if (this.dpad) for (const [dir, bit] of [['up', BTN.UP], ['down', BTN.DOWN], ['left', BTN.LEFT], ['right', BTN.RIGHT]]) this.dpad.classList.toggle('d-' + dir, !!(dmask & bit));
    this.input.touchMask = mask;
  }
  release() { this.pointers.clear(); this.sync(); }
}
export { RETRO };
