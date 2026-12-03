// Keep every screen and dialog on one page: if the layout still doesn't fit the viewport,
// shrink it just enough (CSS zoom) instead of letting it scroll. The layouts are built to fit
// on their own at common sizes; this is the safety net for very small or unusual screens.

const MIN = 0.55;

function overflows(el) {
  if (el.classList.contains('overlay')) {
    const panel = el.querySelector('.panel, .window');
    if (!panel) return false;
    if (panel.getBoundingClientRect().height > innerHeight - 8) return true;
    // Tabs stacked in one cell (.tab-stack) all count, so one zoom fits every tab and switching never resizes.
    return [...panel.querySelectorAll('.tab-stack > .tab-body, .tab-body:not([hidden]), .fit-body')].some(b => b.scrollHeight > b.clientHeight + 1);
  }
  if (document.documentElement.scrollHeight > innerHeight + 1 || el.scrollHeight > el.clientHeight + 1) return true;
  // Centred content can spill off the top, where it can't even be scrolled to: check real positions.
  return [...el.children].some(c => { if (!c.offsetParent) return false; const r = c.getBoundingClientRect(); return r.top < -1 || r.bottom > innerHeight + 1; });
}

/** Find the largest zoom (<= 1) at which `el` fits. `el` must use var(--z) in its CSS. */
export function fit(el) {
  if (!el || el.hidden) return 1;
  // Entrance animations slide things in with transforms, which would count as overflow.
  // Jump them to their end state while measuring, then put them back (no frame is drawn between).
  const anims = (document.getAnimations ? document.getAnimations() : []).filter(a => {
    const t = a.effect && a.effect.target, end = a.effect && a.effect.getComputedTiming().endTime;
    return t && el.contains(t) && Number.isFinite(end);
  }).map(a => [a, a.currentTime]);
  for (const [a] of anims) a.currentTime = a.effect.getComputedTiming().endTime;
  try { return search(el); } finally { for (const [a, t] of anims) a.currentTime = t; }
}
function search(el) {
  el.style.setProperty('--z', '1');
  if (!overflows(el)) return 1;
  let lo = MIN, hi = 1;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    el.style.setProperty('--z', mid.toFixed(3));
    if (overflows(el)) hi = mid; else lo = mid;
  }
  el.style.setProperty('--z', lo.toFixed(3));
  return lo;
}

export function fitVisible() {
  const scr = document.querySelector('.screen:not([hidden]):not(#screen-game)');
  if (scr) fit(scr);
  for (const o of document.querySelectorAll('.overlay:not([hidden])')) fit(o);
}

let queued = false;
export function refit() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; fitVisible(); });
}

export function watchFit() {
  addEventListener('resize', refit);
  addEventListener('orientationchange', () => setTimeout(refit, 60));
  document.fonts?.ready.then(refit);
  document.fonts?.addEventListener?.('loadingdone', refit);   // web fonts can arrive after the first fit
  addEventListener('load', refit);
  // Re-fit whenever a screen or overlay is shown/hidden or its content changes size.
  const mo = new MutationObserver(refit);
  mo.observe(document.getElementById('app'), { attributes: true, attributeFilter: ['hidden'], subtree: true, childList: true });
}
