import fs from 'node:fs';
import { TurboCore } from '../public/js/core.js';
export const ROM_PATH = process.env.TURBO_ROM;
export const hasRom = !!(ROM_PATH && fs.existsSync(ROM_PATH));
export async function makeCore() {
  const core = await TurboCore.create(fs.readFileSync(new URL('../public/core/turbo-core.wasm', import.meta.url)));
  let rom = new Uint8Array(fs.readFileSync(ROM_PATH));
  if (rom.length % 1024 === 512) rom = rom.subarray(512);
  core.loadRom(rom);
  return core;
}
