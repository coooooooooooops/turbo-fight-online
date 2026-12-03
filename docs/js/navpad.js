// Gamepad navigation for menus: D-pad/stick moves focus, A selects, B goes back.
// In game, the View/Select or Home button opens the pause menu.
export class NavPad {
  constructor({ isInGame, onBack, onMenu, onActivity, isBusy }) {
    this.isInGame = isInGame; this.onBack = onBack; this.onMenu = onMenu;
    this.onActivity = onActivity || (() => {}); this.isBusy = isBusy || (() => false);
    this.prev = {}; this.repeatAt = 0;
    const loop = () => { this.poll(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  scope() {
    const overlays = [...document.querySelectorAll('.overlay:not([hidden])')];
    if (overlays.length) return overlays[overlays.length - 1];
    return document.querySelector('.screen:not([hidden])');
  }
  focusables(root) {
    return [...root.querySelectorAll('button:not([disabled]), input:not([type=hidden]):not([disabled]), [tabindex="0"]')]
      .filter(el => el.offsetParent !== null && !el.closest('[hidden]') && !el.closest('.touch'));
  }
  poll() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (!pads.length) return;
    const now = performance.now();
    const btn = i => pads.some(p => p.buttons[i] && p.buttons[i].pressed);
    const ax = (i, s) => pads.some(p => (p.axes[i] || 0) * s > 0.6);
    const state = {
      up: btn(12) || ax(1, -1), down: btn(13) || ax(1, 1), left: btn(14) || ax(0, -1), right: btn(15) || ax(0, 1),
      a: btn(0), b: btn(1), menu: btn(8) || btn(16), start: btn(9),
    };
    const any = pads.some(p => p.buttons.some(b => b.pressed) || Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > 0.6);
    if (any && !this.prev.any) this.onActivity();
    state.any = any;
    if (this.isBusy()) { this.prev = state; return; }
    const edge = k => state[k] && !this.prev[k];
    const inGame = this.isInGame();
    if (edge('menu') && inGame) this.onMenu();
    const overlayOpen = !!document.querySelector('.overlay:not([hidden])');
    if (!inGame || overlayOpen) {
      for (const dir of ['up', 'down', 'left', 'right']) {
        if (state[dir] && (!this.prev[dir] || now > this.repeatAt)) { this.move(dir); this.repeatAt = now + (this.prev[dir] ? 120 : 380); }
      }
      if (edge('a')) { const el = document.activeElement; if (el && el !== document.body) el.click(); else this.move('down'); }
      if (edge('b')) this.onBack();
      // Start presses the screen's main button (Done, Fight, Resume...).
      if (edge('start') && !inGame) { const root = this.scope(); const p = root && [...root.querySelectorAll('.primary')].find(el => el.offsetParent && !el.disabled); if (p) p.click(); }
    }
    this.prev = state;
  }
  move(dir) {
    const root = this.scope(); if (!root) return;
    const list = this.focusables(root); if (!list.length) return;
    const cur = document.activeElement;
    if (!list.includes(cur)) { this.focus(list[0]); return; }
    const a = cur.getBoundingClientRect(), ac = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      const dx = c.x - ac.x, dy = c.y - ac.y;
      const primary = { up: -dy, down: dy, left: -dx, right: dx }[dir];
      if (primary <= 4) continue;
      const ortho = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      const score = primary + ortho * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) this.focus(best);
  }
  focus(el) {
    document.querySelectorAll('.navfocus').forEach(x => x.classList.remove('navfocus'));
    el.classList.add('navfocus'); el.focus({ preventScroll: false });
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}
