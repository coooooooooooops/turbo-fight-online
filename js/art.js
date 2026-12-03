// Turbo menu art: a pixel world map with a plane flying between fight locations
// (an homage to 16-bit fighting game map screens; all drawing is original), mode sprites,
// and the VS splash.
import { px, SPRITES, PAL } from './pixel.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('calm');

// Rough continent outlines as [lon, lat] polygons, rasterised to a dot grid at runtime.
const LAND = [
  [[-168, 66], [-140, 70], [-95, 72], [-80, 68], [-62, 60], [-55, 50], [-66, 44], [-75, 35], [-81, 25], [-97, 26], [-97, 20], [-87, 21], [-83, 10], [-78, 8], [-90, 14], [-105, 20], [-115, 30], [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-165, 60]],
  [[-55, 82], [-22, 82], [-18, 72], [-42, 60], [-55, 70]],
  [[-80, 10], [-62, 11], [-50, 0], [-35, -6], [-40, -22], [-58, -38], [-66, -55], [-73, -50], [-71, -20], [-81, -5]],
  [[-10, 36], [-9, 44], [-2, 48], [5, 54], [10, 58], [5, 62], [14, 68], [24, 71], [32, 70], [42, 67], [42, 45], [28, 41], [20, 40], [14, 44], [3, 43]],
  [[-6, 50], [2, 51], [-2, 58], [-6, 58]],
  [[-17, 21], [-17, 14], [-8, 5], [9, 4], [10, -2], [13, -12], [12, -17], [18, -34], [26, -34], [35, -24], [40, -15], [40, -4], [51, 12], [43, 12], [33, 30], [20, 32], [10, 37], [-5, 36]],
  [[44, -13], [50, -15], [47, -25], [44, -22]],
  [[42, 67], [70, 73], [100, 78], [140, 72], [180, 68], [170, 60], [157, 58], [142, 52], [140, 40], [122, 30], [120, 22], [108, 20], [106, 10], [100, 13], [99, 7], [92, 22], [80, 15], [77, 8], [72, 20], [60, 25], [57, 22], [52, 17], [44, 13], [36, 32], [30, 40], [42, 45]],
  [[95, 5], [118, 6], [140, -4], [132, -9], [105, -7]],
  [[130, 31], [141, 36], [142, 45], [139, 41], [132, 34]],
  [[113, -22], [122, -17], [131, -11], [137, -12], [142, -11], [146, -19], [153, -26], [150, -37], [141, -38], [131, -31], [115, -34]],
];
// Fight locations (lon, lat)
const SPOTS = [[139, 36], [-98, 39], [-50, -10], [114, 32], [40, 56], [78, 22], [-4, 40], [101, 14], [-115, 36]];

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export class Backdrop {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.t = 0; this.leg = 0; this.legT = 0; this.running = false;
    this.cols = 120; this.rows = 52;
    this.grid = [];
    for (let r = 0; r < this.rows; r++) for (let q = 0; q < this.cols; q++) {
      const lon = -180 + (q + 0.5) * 360 / this.cols, lat = 82 - (r + 0.5) * 140 / this.rows;
      if (LAND.some(p => inPoly(lon, lat, p))) this.grid.push([q, r]);
    }
    this.plane = new Image();
    this.plane.src = 'data:image/svg+xml,' + encodeURIComponent(px('plane').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" '));
    this.order = [0, 1, 2, 6, 4, 3, 7, 5, 8];
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth; this.h = innerHeight;
    this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ar = this.cols / this.rows;
    let mw = this.w * 1.04, mh = mw / ar;
    if (mh < this.h * 0.9) { mh = this.h * 0.9; mw = mh * ar; }
    this.cell = mw / this.cols;
    this.ox = (this.w - mw) / 2; this.oy = (this.h - mh) / 2 + this.h * 0.04;
    this.draw();
  }
  toXY([lon, lat]) {
    return [this.ox + (lon + 180) / 360 * this.cols * this.cell, this.oy + (82 - lat) / 140 * this.rows * this.cell];
  }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); const loop = n => { if (!this.running) return; this.raf = requestAnimationFrame(loop); this.tick(n); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  pause() { this.stop(); }
  tick(now) {
    const dt = Math.min(50, now - this.last); this.last = now;
    if (!reduced()) { this.t += dt; this.legT += dt / 2600; if (this.legT >= 1) { this.legT = 0; this.leg = (this.leg + 1) % this.order.length; } }
    this.draw();
  }
  draw() {
    const g = this.ctx, w = this.w, h = this.h, s = this.cell;
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#000018'); bg.addColorStop(0.45, '#00104a'); bg.addColorStop(1, '#000010');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(60, 90, 200, .10)';
    const d = Math.max(1, Math.floor(s * 0.22));
    for (let y = this.oy % s; y < h; y += s) for (let x = this.ox % s; x < w; x += s) g.fillRect(x + s / 2 - d / 2, y + s / 2 - d / 2, d, d);
    const ls = Math.max(1, s - Math.max(1, Math.round(s * 0.18)));
    g.fillStyle = '#1b3f8f';
    for (const [q, r] of this.grid) g.fillRect(Math.round(this.ox + q * s), Math.round(this.oy + r * s), ls, ls);
    g.fillStyle = 'rgba(120, 170, 255, .10)';
    for (const [q, r] of this.grid) g.fillRect(Math.round(this.ox + q * s), Math.round(this.oy + r * s), ls, Math.max(1, ls * 0.3));
    const a = this.toXY(SPOTS[this.order[this.leg]]), b = this.toXY(SPOTS[this.order[(this.leg + 1) % this.order.length]]);
    const mid = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25];
    const at = t => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1]];
    const e = this.legT < 0.5 ? 2 * this.legT ** 2 : 1 - (-2 * this.legT + 2) ** 2 / 2;
    g.fillStyle = '#f8d830';
    const dot = Math.max(2, Math.round(s * 0.35));
    for (let t = 0; t < e; t += 0.035) { const [x, y] = at(t); g.fillRect(Math.round(x - dot / 2), Math.round(y - dot / 2), dot, dot); }
    const blink = Math.floor(this.t / 400) % 2;
    SPOTS.forEach((p, i) => {
      const [x, y] = this.toXY(p); const z = Math.max(4, Math.round(s * 0.9));
      g.fillStyle = '#000'; g.fillRect(Math.round(x - z / 2) - 1, Math.round(y - z / 2) - 1, z + 2, z + 2);
      g.fillStyle = (i === this.order[(this.leg + 1) % this.order.length] && blink) ? '#f8f8f8' : '#e02818';
      g.fillRect(Math.round(x - z / 2), Math.round(y - z / 2), z, z);
    });
    if (this.plane.complete && this.plane.naturalWidth) {
      const [x, y] = at(e), [x2, y2] = at(Math.min(1, e + 0.01));
      const ang = Math.atan2(y2 - y, x2 - x) + Math.PI / 2;
      const ps = Math.max(18, Math.round(s * 4.5));
      g.save(); g.imageSmoothingEnabled = false; g.translate(x, y); g.rotate(ang);
      g.drawImage(this.plane, -ps / 2, -ps / 2, ps, ps); g.restore();
    }
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.7)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  }
}

export const ART = {
  bot: px('bot'), online: px('online'), arcade: px('arcade'), local: px('local'), watch: px('watch'), cart: px('cart'),
  gear: px('gear'), pause: px('pause'), full: px('full'), cursor: px('cursor'),
};

export function vsSplash(left, right, sub = '') {
  const el = document.getElementById('vs-splash');
  el.querySelector('.vs-left .vs-name').textContent = left;
  el.querySelector('.vs-right .vs-name').textContent = right;
  el.querySelector('.vs-sub').textContent = sub;
  el.hidden = false;
  el.classList.remove('play', 'out'); void el.offsetWidth; el.classList.add('play');
  return new Promise(res => setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out', 'play'); res(); }, 320); }, reduced() ? 500 : 1700));
}
export { SPRITES, PAL };
