// Loading and remembering the player's own ROM. The ROM never leaves the browser.
import { sha1Hex } from './core.js';
import { KNOWN_SHA1 } from './sf2t.js';

// Minimal .zip reader (stored or deflate) using the browser's DecompressionStream.
async function unzipFirstRom(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This zip file looks damaged.');
  let p = dv.getUint32(eocd + 16, true);
  const count = dv.getUint16(eocd + 10, true);
  for (let n = 0; n < count; n++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comment = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    if (!/\.(smc|sfc|swc|fig)$/i.test(name)) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = u8.subarray(start, start + csize);
    if (method === 0) return data.slice();
    if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    throw new Error('Unsupported zip compression.');
  }
  throw new Error('No SNES ROM (.smc/.sfc) found inside the zip.');
}

export async function readRomFile(file) {
  let data = new Uint8Array(await file.arrayBuffer());
  if (data[0] === 0x50 && data[1] === 0x4b) data = await unzipFirstRom(data.buffer);
  return inspectRom(data);
}

export async function inspectRom(data) {
  if (data.length % 1024 === 512) data = data.subarray(512); // strip copier header
  if (data.length < 0x10000) throw new Error('That file is too small to be a SNES ROM.');
  const sha1 = await sha1Hex(data);
  const titleAt = off => new TextDecoder('latin1').decode(data.subarray(off, off + 21)).replace(/[^\x20-\x7e]/g, '').trim();
  const titles = [titleAt(0xffc0), titleAt(0x7fc0)];
  const title = titles.find(t => /street fighter/i.test(t)) || titles[0];
  return { data, sha1, title, known: KNOWN_SHA1[sha1] || null, looksLikeSF2T: /street fighter ?(2|ii) ?turbo/i.test(title) };
}

// ---- optional "remember on this device" (IndexedDB, local only)
const DB = 'turbo', STORE = 'rom';
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function rememberRom(data) {
  try { const d = await db(); await new Promise((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(data, 'rom'); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { console.warn(e); }
}
export async function recallRom() {
  try { const d = await db(); return await new Promise(res => { const r = d.transaction(STORE).objectStore(STORE).get('rom'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch { return null; }
}
export async function forgetRom() {
  try { const d = await db(); await new Promise(res => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete('rom'); t.oncomplete = res; t.onerror = res; }); } catch {}
}
