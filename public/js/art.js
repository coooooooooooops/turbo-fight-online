// Turbo art: animated dusk-dojo backdrop (canvas), mode illustrations (SVG), VS splash.
// All original artwork drawn in code.

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ backdrop
export class Backdrop {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.mx = 0; this.my = 0; this.tx = 0; this.ty = 0; this.t = 0;
    this.running = false;
    let s = 1337; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    this.petals = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd(), z: 0.4 + rnd() * 0.9, r: rnd() * 6.28, vr: (rnd() - .5) * .04, sway: rnd() * 6.28 }));
    this.roofs = Array.from({ length: 9 }, (_, i) => ({ x: i / 8 + (rnd() - .5) * .06, w: .1 + rnd() * .08, h: .12 + rnd() * .14, tiers: 1 + Math.floor(rnd() * 3) }));
    this.stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd() * .45, a: rnd() }));
    addEventListener('pointermove', e => { this.tx = e.clientX / innerWidth - .5; this.ty = e.clientY / innerHeight - .5; }, { passive: true });
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wanted && this.start()));
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    this.W = this.c.clientWidth; this.H = this.c.clientHeight;
    this.c.width = Math.max(1, this.W * d); this.c.height = Math.max(1, this.H * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    this.draw();
  }
  start() { this.wanted = true; if (this.running) return; this.running = true; const loop = () => { if (!this.running) return; this.t += 1; this.draw(); this.raf = requestAnimationFrame(loop); }; if (reduced()) { this.running = false; this.draw(); } else loop(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  pause() { this.wanted = false; this.stop(); }

  draw() {
    const { ctx: g, W, H, t } = this; if (!W || !H) return;
    this.mx += (this.tx - this.mx) * .04; this.my += (this.ty - this.my) * .04;
    // sky
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1a0820'); sky.addColorStop(.38, '#5a1236'); sky.addColorStop(.62, '#c8323a'); sky.addColorStop(.78, '#ff8a3c'); sky.addColorStop(1, '#ffcf6a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // stars
    for (const s of this.stars) { g.globalAlpha = (.25 + .5 * Math.abs(Math.sin(t * .01 + s.a * 9))) * (1 - s.y * 1.6); g.fillStyle = '#ffe9d6'; g.fillRect(s.x * W, s.y * H, 1.5, 1.5); }
    g.globalAlpha = 1;
    // sun with horizontal cut stripes
    const horizon = H * .72, sr = Math.min(W, H) * .26, sx = W * .5 - this.mx * 20, sy = horizon - sr * .35;
    const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr);
    sun.addColorStop(0, '#fff3b0'); sun.addColorStop(.5, '#ffb347'); sun.addColorStop(1, '#ff4d3d');
    g.save(); g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.clip();
    g.fillStyle = sun; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) { const yy = sy + sr * .1 + i * sr * .14 + (t * .25 % (sr * .14)); g.fillRect(sx - sr, yy, sr * 2, 2 + i * 1.6); }
    g.restore();
    // glow
    const glow = g.createRadialGradient(sx, sy, sr * .6, sx, sy, sr * 2.4);
    glow.addColorStop(0, 'rgba(255,170,80,.35)'); glow.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // far mountains
    this.ridge(horizon, H * .16, '#7a1f3d', .3, 1.7, 0.6);
    this.ridge(horizon + 4, H * .1, '#5b1533', .55, 2.9, 2.1);
    // pagoda rooftops (mid layer)
    const px = -this.mx * 40;
    g.fillStyle = '#2d0b22';
    for (const r of this.roofs) this.pagoda(r.x * W * 1.1 - W * .05 + px, horizon + 8, r.w * W * .55, r.h * H, r.tiers);
    g.fillRect(0, horizon + 6, W, H);
    // dojo floor: perspective boards
    const fy = horizon + 6;
    const floor = g.createLinearGradient(0, fy, 0, H);
    floor.addColorStop(0, '#3a1024'); floor.addColorStop(1, '#16060f');
    g.fillStyle = floor; g.fillRect(0, fy, W, H - fy);
    g.strokeStyle = 'rgba(255,140,90,.22)'; g.lineWidth = 1;
    const vx = W * .5 - this.mx * 60;
    for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(vx + i * 6, fy); g.lineTo(vx + i * W * .14, H); g.stroke(); }
    for (let i = 0; i < 9; i++) { const k = ((i + (t * .012) % 1) / 9) ** 2.2; const y = fy + k * (H - fy); g.globalAlpha = .1 + k * .35; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.globalAlpha = 1;
    // petals
    for (const p of this.petals) {
      p.y += .0009 * p.z; p.x += .0006 * p.z + Math.sin(t * .02 + p.sway) * .0004; p.r += p.vr;
      if (p.y > 1.05) { p.y = -.05; p.x = Math.random(); } if (p.x > 1.05) p.x = -.05;
      const x = p.x * W - this.mx * 80 * p.z, y = p.y * H - this.my * 30 * p.z, s = 3.5 * p.z;
      g.save(); g.translate(x, y); g.rotate(p.r); g.scale(1, .55 + .45 * Math.sin(t * .05 + p.sway));
      g.fillStyle = `rgba(255,${170 + p.z * 40 | 0},${190 + p.z * 30 | 0},${.45 + p.z * .35})`;
      g.beginPath(); g.ellipse(0, 0, s * 1.4, s, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  ridge(base, amp, color, phase, freq, seed) {
    const { ctx: g, W, H } = this, off = -this.mx * 18 * (1 + seed * .2);
    g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) {
      const u = (x + off) / W;
      const y = base - amp * (.55 + .3 * Math.sin(u * freq * 3.1 + seed) + .15 * Math.sin(u * freq * 9.7 + seed * 3));
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.closePath(); g.fill();
  }
  pagoda(x, base, w, h, tiers) {
    const g = this.ctx; const th = h / (tiers + .6);
    g.fillRect(x - w * .28, base - h * .55, w * .56, h * .55);
    for (let i = 0; i < tiers; i++) {
      const y = base - th * (i + .9), ww = w * (1 - i * .18);
      g.beginPath(); g.moveTo(x - ww * .62, y + th * .1);
      g.quadraticCurveTo(x - ww * .35, y - th * .05, x - ww * .2, y - th * .38);
      g.lineTo(x + ww * .2, y - th * .38);
      g.quadraticCurveTo(x + ww * .35, y - th * .05, x + ww * .62, y + th * .1);
      g.lineTo(x + ww * .3, y + th * .05); g.lineTo(x - ww * .3, y + th * .05); g.closePath(); g.fill();
      g.fillRect(x - ww * .2, y, ww * .4, th * .6);
    }
    g.fillRect(x - 1.5, base - th * (tiers + .6) - 6, 3, th * .7);
  }
}

// ------------------------------------------------------------------ mode illustrations
export const ART = {
  arcade: `<svg viewBox="0 0 160 120" class="art-arcade" aria-hidden="true">
    <ellipse cx="80" cy="112" rx="46" ry="6" fill="#000" opacity=".35"/>
    <path d="M50 14h60l6 8v86H44V22z" fill="#2a1030"/><path d="M50 14h60l6 8H44z" fill="#ff4d3d"/>
    <path d="M44 22h72v6H44z" fill="#ffb02e"/>
    <rect x="54" y="34" width="52" height="38" rx="3" fill="#0e0712"/>
    <rect class="crt" x="57" y="37" width="46" height="32" rx="2" fill="#3db8ff"/>
    <path class="crt-fig" d="M66 62l5-12 5 4 6-8 6 16z" fill="#fff" opacity=".85"/>
    <path d="M48 76h64l4 12H44z" fill="#4a1c4f"/><circle cx="66" cy="82" r="3.5" fill="#ff4d3d"/><rect x="64.5" y="76" width="3" height="6" fill="#eee"/>
    <circle cx="84" cy="83" r="2.6" fill="#ffd25e"/><circle cx="92" cy="81" r="2.6" fill="#3ddc84"/><circle cx="100" cy="83" r="2.6" fill="#3db8ff"/>
    <path d="M52 92h56v12H52z" fill="#1a0a1d"/><rect x="74" y="95" width="12" height="6" rx="1" fill="#ffb02e" class="blink"/></svg>`,
  local: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <ellipse cx="80" cy="110" rx="60" ry="6" fill="#000" opacity=".3"/>
    <g class="bob-a"><path d="M18 56c0-10 8-16 18-16h22c10 0 16 6 16 16s-6 18-14 18c-6 0-8-6-14-6s-8 6-14 6c-8 0-14-8-14-18z" fill="#ff4d3d"/>
    <path d="M30 51h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#2a1030"/><circle cx="56" cy="52" r="3" fill="#ffd25e"/><circle cx="62" cy="58" r="3" fill="#2a1030"/></g>
    <g class="bob-b"><path d="M86 56c0-10 8-16 18-16h22c10 0 16 6 16 16s-6 18-14 18c-6 0-8-6-14-6s-8 6-14 6c-8 0-14-8-14-18z" fill="#3db8ff"/>
    <path d="M98 51h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#2a1030"/><circle cx="124" cy="52" r="3" fill="#ffd25e"/><circle cx="130" cy="58" r="3" fill="#2a1030"/></g>
    <text x="80" y="100" text-anchor="middle" font-family="Bungee, Impact, sans-serif" font-size="16" fill="#ffd25e">1P · 2P</text></svg>`,
  bot: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <ellipse cx="80" cy="112" rx="44" ry="6" fill="#000" opacity=".35"/>
    <path d="M80 10v12" stroke="#ffd25e" stroke-width="3"/><circle cx="80" cy="9" r="5" fill="#ff4d3d" class="blink"/>
    <rect x="42" y="22" width="76" height="62" rx="16" fill="#3a1a44"/><rect x="42" y="22" width="76" height="20" rx="10" fill="#4f2559"/>
    <rect x="50" y="40" width="60" height="24" rx="12" fill="#0e0712"/>
    <g class="scan"><rect x="56" y="46" width="18" height="12" rx="6" fill="#ff4d3d"/><rect x="86" y="46" width="18" height="12" rx="6" fill="#ff4d3d"/></g>
    <path d="M62 74h36" stroke="#ffb02e" stroke-width="4" stroke-linecap="round" stroke-dasharray="4 6"/>
    <rect x="34" y="44" width="8" height="20" rx="3" fill="#ffb02e"/><rect x="118" y="44" width="8" height="20" rx="3" fill="#ffb02e"/>
    <path d="M58 84h44l8 22H50z" fill="#2a1030"/></svg>`,
  online: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <ellipse cx="80" cy="112" rx="40" ry="6" fill="#000" opacity=".3"/>
    <circle cx="80" cy="60" r="40" fill="#1d3a6b"/>
    <path d="M52 36c10 4 12 14 6 20s2 14 10 12 8 10 2 16M96 26c-4 8 2 12 10 12s12 10 6 16-12 4-14 12 6 10 12 8" fill="none" stroke="#3db8ff" stroke-width="5" stroke-linecap="round" opacity=".7"/>
    <circle cx="80" cy="60" r="40" fill="none" stroke="#6ad8ff" stroke-width="2"/>
    <path class="arc" d="M44 52C60 10 104 10 118 58" fill="none" stroke="#ffd25e" stroke-width="3" stroke-dasharray="6 6"/>
    <circle cx="44" cy="52" r="6" fill="#ff4d3d"/><circle cx="118" cy="58" r="6" fill="#3ddc84"/>
    <circle class="ping" cx="118" cy="58" r="6" fill="none" stroke="#3ddc84" stroke-width="2"/></svg>`,
  watch: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <ellipse cx="80" cy="110" rx="62" ry="6" fill="#000" opacity=".3"/>
    <g class="bob-a"><rect x="14" y="40" width="48" height="40" rx="12" fill="#3a1a44"/><rect x="20" y="50" width="36" height="14" rx="7" fill="#0e0712"/><rect x="25" y="53" width="10" height="8" rx="4" fill="#ff4d3d"/><rect x="41" y="53" width="10" height="8" rx="4" fill="#ff4d3d"/></g>
    <g class="bob-b"><rect x="98" y="40" width="48" height="40" rx="12" fill="#1f3550"/><rect x="104" y="50" width="36" height="14" rx="7" fill="#0e0712"/><rect x="109" y="53" width="10" height="8" rx="4" fill="#3db8ff"/><rect x="125" y="53" width="10" height="8" rx="4" fill="#3db8ff"/></g>
    <path class="zap" d="M70 44l12 10-8 4 12 14" fill="none" stroke="#ffd25e" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  cart: `<svg viewBox="0 0 200 150" aria-hidden="true">
    <defs><linearGradient id="cartg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a9aa6"/><stop offset="1" stop-color="#6c6c78"/></linearGradient></defs>
    <g class="cart">
      <path d="M50 8h100v86H50z" fill="url(#cartg)"/><path d="M50 8h100v10H50z" fill="#b8b8c4"/>
      <path d="M60 22h80v52H60z" fill="#1d0f1f"/>
      <text x="100" y="47" text-anchor="middle" font-family="Bungee, Impact, sans-serif" font-size="15" fill="#ffd25e">YOUR</text>
      <text x="100" y="64" text-anchor="middle" font-family="Bungee, Impact, sans-serif" font-size="15" fill="#ff4d3d">ROM</text>
      <path d="M58 80h84v10H58z" fill="#55555f"/><path d="M64 84h6M76 84h6M88 84h6M100 84h6M112 84h6M124 84h6" stroke="#3a3a42" stroke-width="3"/>
    </g>
    <path d="M20 100h160l-8 40H28z" fill="#2a1030"/><path d="M20 100h160v8H20z" fill="#4a1c4f"/>
    <rect x="44" y="96" width="112" height="10" rx="3" fill="#0e0712"/>
    <circle cx="40" cy="124" r="5" fill="#ff4d3d" class="led"/></svg>`,
};

// ------------------------------------------------------------------ VS splash
export function vsSplash(left, right, sub = '') {
  const el = document.getElementById('vs-splash');
  el.querySelector('.vs-left .vs-name').textContent = left;
  el.querySelector('.vs-right .vs-name').textContent = right;
  el.querySelector('.vs-sub').textContent = sub;
  el.hidden = false;
  el.classList.remove('play'); void el.offsetWidth; el.classList.add('play');
  return new Promise(res => setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out', 'play'); res(); }, 380); }, reduced() ? 500 : 1500));
}
