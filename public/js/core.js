// Turbo core: thin wrapper over the snes9x2005 WebAssembly build (core/glue/turbo_glue.c).
// Works in browsers and in Node (for tests/tools). The ROM is supplied by the user at runtime.

// Pad bits (libretro layout)
export const BTN = {
  B: 1 << 0, Y: 1 << 1, SELECT: 1 << 2, START: 1 << 3,
  UP: 1 << 4, DOWN: 1 << 5, LEFT: 1 << 6, RIGHT: 1 << 7,
  A: 1 << 8, X: 1 << 9, L: 1 << 10, R: 1 << 11,
};

// Street Fighter II Turbo default SNES layout: Y=LP X=MP L=HP  B=LK A=MK R=HK
export const SF = {
  LP: BTN.Y, MP: BTN.X, HP: BTN.L,
  LK: BTN.B, MK: BTN.A, HK: BTN.R,
};

export class TurboCore {
  static async create(wasmSource) {
    let bytes = wasmSource;
    if (typeof wasmSource === 'string') {
      const res = await fetch(wasmSource);
      bytes = await res.arrayBuffer();
    }
    let memory;
    const wasi = {
      // Deterministic clock: netplay requires both peers to see identical time.
      clock_time_get: (id, prec, out) => { new BigUint64Array(memory.buffer, out, 1)[0] = 0n; return 0; },
      fd_close: () => 0,
      fd_seek: () => 0,
      fd_write: (fd, iovs, n, nwritten) => {
        const dv = new DataView(memory.buffer); let total = 0;
        for (let i = 0; i < n; i++) total += dv.getUint32(iovs + i * 8 + 4, true);
        dv.setUint32(nwritten, total, true); return 0;
      },
    };
    const { instance } = await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: wasi });
    memory = instance.exports.memory;
    instance.exports._initialize();
    return new TurboCore(instance);
  }

  constructor(instance) {
    this.x = instance.exports;
    this.x.turbo_init();
    this.loaded = false;
    this.frameCount = 0;
  }

  get mem() { return this.x.memory.buffer; }

  loadRom(rom) {
    const ptr = this.x.turbo_alloc(rom.length);
    new Uint8Array(this.mem, ptr, rom.length).set(rom);
    const ok = this.x.turbo_load(ptr, rom.length);
    // The core keeps its own copy of the ROM.
    this.x.turbo_free(ptr);
    if (!ok) throw new Error('The emulator could not load this ROM.');
    this.loaded = true;
    this.wramPtr = this.x.turbo_wram();
    this.stateSize = this.x.turbo_state_size();
    this.statePtr = this.x.turbo_state_buf();
    this.fbPtr = this.x.turbo_fb();
    this.audioPtr = this.x.turbo_audio();
    this.frameCount = 0;
  }

  frame(p1, p2, video = true) {
    this.x.turbo_frame(p1 & 0xffff, p2 & 0xffff, video ? 1 : 0);
    this.frameCount++;
  }

  reset() { this.x.turbo_reset(); }

  // 256x(224|239) RGBA framebuffer view, 256 px stride
  framebuffer() { return new Uint8ClampedArray(this.mem, this.fbPtr, 256 * 224 * 4); }

  // Interleaved stereo int16 samples produced by the last frame (32040 Hz)
  audio() { return new Int16Array(this.mem, this.audioPtr, this.x.turbo_audio_frames() * 2); }

  // 128 KiB work RAM ($7E0000-$7FFFFF)
  wram() { return new Uint8Array(this.mem, this.wramPtr, 0x20000); }
  r8(addr) { return new Uint8Array(this.mem, this.wramPtr, 0x20000)[addr & 0x1ffff]; }
  r16(addr) { const w = this.wram(); addr &= 0x1ffff; return w[addr] | (w[addr + 1] << 8); }
  s16(addr) { const v = this.r16(addr); return v & 0x8000 ? v - 0x10000 : v; }

  saveState() {
    this.x.turbo_save();
    return new Uint8Array(this.mem, this.statePtr, this.stateSize).slice();
  }
  // Allocation-free variant used by rollback (copies into a caller-owned buffer).
  saveStateInto(buf) {
    this.x.turbo_save();
    buf.set(new Uint8Array(this.mem, this.statePtr, this.stateSize));
    return buf;
  }
  loadState(state) {
    if (state.length !== this.stateSize) throw new Error('State size mismatch');
    new Uint8Array(this.mem, this.statePtr, this.stateSize).set(state);
    this.x.turbo_restore();
  }

  // Offset of work RAM inside a serialized state (found once by matching bytes).
  stateRamOffset() {
    if (this._ramOff !== undefined) return this._ramOff;
    const st = this.saveState(), w = this.wram();
    outer: for (let o = 0; o + 0x20000 <= st.length; o++) {
      for (let k = 0; k < 0x20000; k += 97) if (st[o + k] !== w[k]) continue outer;
      return (this._ramOff = o);
    }
    throw new Error('work RAM not found in save state');
  }
  // Checksum of the first 8 KiB of work RAM inside a saved state buffer.
  stateHash(buf) {
    const o = this.stateRamOffset(); let h = 0x811c9dc5;
    for (let i = 0; i < 0x2000; i++) { h ^= buf[o + i]; h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  // Cheap 32-bit FNV-1a over work RAM, used for netplay desync detection.
  ramHash() {
    const w = this.wram(); let h = 0x811c9dc5;
    for (let i = 0; i < 0x2000; i++) { h ^= w[i]; h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
}

// SHA-1 via WebCrypto (browser) or node:crypto
export async function sha1Hex(bytes) {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  const buf = await subtle.digest('SHA-1', bytes);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
