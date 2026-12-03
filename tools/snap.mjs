// Dev tool: run the ROM headless with a scripted input list and dump PNG screenshots.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { TurboCore } from '../public/js/core.js';

export async function boot(romPath) {
  const core = await TurboCore.create(fs.readFileSync(new URL('../public/core/turbo-core.wasm', import.meta.url)));
  let rom = new Uint8Array(fs.readFileSync(romPath));
  if (rom.length % 1024 === 512) rom = rom.subarray(512);
  core.loadRom(rom);
  return core;
}

export function png(core, file) {
  const fb = core.framebuffer(); const w = 256, h = 224;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = y * (w * 3 + 1) + 1 + x * 3; raw[d] = fb[s]; raw[d + 1] = fb[s + 1]; raw[d + 2] = fb[s + 2]; } }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
