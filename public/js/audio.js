// Streams the emulator's 32040 Hz stereo output to an AudioWorklet, resampled to the device rate.
const SRC_RATE = 32040;

const WORKLET = `
class TurboOut extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(48000 * 2); this.r = 0; this.w = 0; this.n = 0; this.started = false;
    this.port.onmessage = e => {
      const d = e.data; if (d === 'clear') { this.r = this.w = this.n = 0; this.started = false; return; }
      const cap = this.buf.length;
      for (let i = 0; i < d.length; i++) {
        if (this.n === cap) { this.r = (this.r + 1) % cap; this.n--; }
        this.buf[this.w] = d[i]; this.w = (this.w + 1) % cap; this.n++;
      }
    };
  }
  process(_, outputs) {
    const L = outputs[0][0], R = outputs[0][1] || outputs[0][0];
    // Wait for a small cushion before starting; drop excess latency if we fall far behind.
    if (!this.started && this.n < L.length * 2 * 6) { L.fill(0); R.fill(0); return true; }
    this.started = true;
    const max = sampleRate * 2 * 0.15;
    while (this.n > max) { this.r = (this.r + 2) % this.buf.length; this.n -= 2; }
    for (let i = 0; i < L.length; i++) {
      if (this.n >= 2) { L[i] = this.buf[this.r]; R[i] = this.buf[this.r + 1]; this.r = (this.r + 2) % this.buf.length; this.n -= 2; }
      else { L[i] = R[i] = 0; this.started = false; }
    }
    return true;
  }
}
registerProcessor('turbo-out', TurboOut);
`;

export class AudioOut {
  constructor() { this.ctx = null; this.volume = 0.7; this.pos = 0; this.lastL = 0; this.lastR = 0; }

  async start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      await this.ctx.audioWorklet.addModule(url);
      this.node = new AudioWorkletNode(this.ctx, 'turbo-out', { outputChannelCount: [2] });
    } catch {
      this.node = this.scriptProcessorFallback(); // sandboxed pages may block worklet modules
    }
    this.gain = this.ctx.createGain();
    this.gain.gain.value = this.volume;
    this.node.connect(this.gain).connect(this.ctx.destination);
    this.step = SRC_RATE / this.ctx.sampleRate;
  }

  scriptProcessorFallback() {
    const sp = this.ctx.createScriptProcessor(1024, 0, 2);
    const buf = new Float32Array(this.ctx.sampleRate * 2); let r = 0, w = 0, n = 0;
    sp.port = { postMessage: d => {
      if (d === 'clear') { r = w = n = 0; return; }
      for (let i = 0; i < d.length; i++) { if (n === buf.length) { r = (r + 1) % buf.length; n--; } buf[w] = d[i]; w = (w + 1) % buf.length; n++; }
    } };
    sp.onaudioprocess = e => {
      const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1);
      while (n > this.ctx.sampleRate * 2 * 0.2) { r = (r + 2) % buf.length; n -= 2; }
      for (let i = 0; i < L.length; i++) {
        if (n >= 2) { L[i] = buf[r]; R[i] = buf[r + 1]; r = (r + 2) % buf.length; n -= 2; } else L[i] = R[i] = 0;
      }
    };
    return sp;
  }

  setVolume(v) { this.volume = v; if (this.gain) this.gain.gain.value = v; }
  clear() { if (this.node) this.node.port.postMessage('clear'); }

  // samples: interleaved Int16 stereo at 32040 Hz
  push(samples) {
    if (!this.node || this.ctx.state !== 'running') return;
    const frames = samples.length >> 1; if (!frames) return;
    const outLen = Math.floor((frames - this.pos) / this.step) + 1;
    const out = new Float32Array(Math.max(0, outLen) * 2);
    let o = 0, p = this.pos;
    while (p < frames && o < out.length) {
      const i = Math.floor(p), f = p - i;
      const l0 = i === 0 ? this.lastL : samples[(i - 1) * 2], r0 = i === 0 ? this.lastR : samples[(i - 1) * 2 + 1];
      const l1 = samples[i * 2], r1 = samples[i * 2 + 1];
      out[o++] = (l0 + (l1 - l0) * f) / 32768; out[o++] = (r0 + (r1 - r0) * f) / 32768;
      p += this.step;
    }
    this.pos = p - frames;
    this.lastL = samples[(frames - 1) * 2]; this.lastR = samples[(frames - 1) * 2 + 1];
    this.node.port.postMessage(o === out.length ? out : out.subarray(0, o));
  }
}
