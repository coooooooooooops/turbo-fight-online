// Turn a phone or tablet sideways during a match and the game goes fullscreen.
//
// Browsers only allow fullscreen from a tap or key press, not from a rotation. So we try right
// away (some browsers allow it), and if that is refused we go fullscreen on the very next tap,
// which is usually the player's first touch on the controls. iPhone Safari has no fullscreen
// for web pages at all: there the page already fills the screen, and we suggest Add to Home Screen.

const doc = document;
const fsElement = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
const root = doc.documentElement;
export const fullscreenSupported = () => !!(root.requestFullscreen || root.webkitRequestFullscreen);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;

export async function enterFullscreen({ lock = false } = {}) {
  if (fsElement()) return true;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
    else return false;
  } catch { return false; }
  if (lock) { try { await screen.orientation.lock('landscape'); } catch {} }
  return !!fsElement() || !!root.webkitRequestFullscreen;
}
export async function exitFullscreen() {
  if (!fsElement()) return;
  try { if (doc.exitFullscreen) await doc.exitFullscreen(); else doc.webkitExitFullscreen?.(); } catch {}
}
export const isFullscreen = () => !!fsElement();

export class AutoFullscreen {
  /**
   * @param {object} o
   * @param {() => boolean} o.active   true while a match is on screen and the option is on
   * @param {(text: string, ms?: number) => void} o.notify
   * @param {() => void} [o.entered]  fullscreen began after we asked for a tap
   */
  constructor({ active, notify, entered }) {
    this.active = active; this.notify = notify; this.entered = entered || (() => {});
    this.landscape = matchMedia('(orientation: landscape)');
    this.armed = false; this.tipShown = false;
    this.onGesture = async () => { this.disarm(); if (this.wanted() && await enterFullscreen()) this.entered(); };
    const changed = () => this.check();
    this.landscape.addEventListener?.('change', changed);
    addEventListener('orientationchange', () => setTimeout(changed, 50));
    addEventListener('resize', () => { if (this.armed && !this.wanted()) this.disarm(); });
    const fsChange = () => { if (fsElement() && this.armed) { this.disarm(); this.entered(); } };
    doc.addEventListener('fullscreenchange', fsChange); doc.addEventListener('webkitfullscreenchange', fsChange);
  }
  touchDevice() { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1; }
  wanted() { return this.active() && this.touchDevice() && this.landscape.matches && !fsElement(); }

  /** Call when a match starts (ideally inside the tap that started it) and on every rotation. */
  async check() {
    if (!this.wanted()) return;
    // Hide any leftover browser chrome on browsers that collapse it on scroll.
    window.scrollTo(0, 1);
    if (!fullscreenSupported()) {
      if (!standalone() && !this.tipShown) { this.tipShown = true; this.notify('For true fullscreen: Share, then Add to Home Screen', 4000); }
      return;
    }
    if (await enterFullscreen()) return;
    this.arm();
  }
  arm() {
    if (this.armed) return;
    this.armed = true;
    // touchend/pointerup/keydown count as a user gesture; pointerdown on touch does not.
    for (const ev of ['touchend', 'pointerup', 'keydown', 'click']) addEventListener(ev, this.onGesture, { capture: true, passive: true });
    this.notify('Tap to go fullscreen', 2500);
  }
  disarm() {
    if (!this.armed) return;
    this.armed = false;
    for (const ev of ['touchend', 'pointerup', 'keydown', 'click']) removeEventListener(ev, this.onGesture, { capture: true });
  }
}
