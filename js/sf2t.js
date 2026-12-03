// Street Fighter II Turbo (SNES, USA) knowledge: RAM map + boot macros.
// Addresses were located by RAM search on the user's own ROM (see tools/ and docs/RAM.md).
import { BTN } from './core.js';

export const KNOWN_SHA1 = {
  // SHA-1 of the headerless ROM image
  'bd88a3189a34f1e652fe03d8e11a0ae9c0dadfa6': 'Street Fighter II Turbo (USA)',
};

export const CHARACTERS = [
  'Ryu', 'E. Honda', 'Blanka', 'Guile', 'Ken', 'Chun-Li', 'Zangief', 'Dhalsim',
  'M. Bison', 'Sagat', 'Balrog', 'Vega',
];

export const RAM = {
  SCREEN: 0x00c6,          // 0x0A while a round is being fought
  SELECT_SIG: 0x0204,      // 0xFE 0x46 on character select / handicap screens
  PLAYER: [0x0500, 0x0700],
  P_STATE: 0x03,           // 0 stand/walk, 2 crouch, 4 jump, 0x0A attack, 0x0E hit/blockstun
  P_CONTROL: 0x04,         // 2 while the round is live
  P_X: 0x07,               // u16 world X
  P_Y: 0x11a,              // u8, 0xC0 = on the ground, smaller = higher
  P_ATTACK: 0x3e,          // attack id while attacking
  P_HEALTH: 0x136,         // u8, max 176
  P_CHAR: 0xd1,            // character id (CHARACTERS index)
  PROJ: [0x0900, 0x0950],  // projectile slot owned by P1 / P2 (+0 active, +7 x)
};

export const ST = { STAND: 0, CROUCH: 2, JUMP: 4, ATTACK: 0x0a, HIT: 0x0e };
export const MAX_HEALTH = 176;
export const GROUND_Y = 0xc0;

export function readPlayer(core, side) {
  const b = RAM.PLAYER[side];
  const p = RAM.PROJ[side];
  return {
    state: core.r8(b + RAM.P_STATE),
    control: core.r8(b + RAM.P_CONTROL),
    x: core.r16(b + RAM.P_X),
    y: core.r8(b + RAM.P_Y),
    attack: core.r8(b + RAM.P_ATTACK),
    health: core.r8(b + RAM.P_HEALTH),
    char: core.r8(b + RAM.P_CHAR),
    proj: core.r8(p) ? core.r16(p + 7) : -1,
  };
}

export function readGame(core) {
  return {
    fighting: core.r8(RAM.SCREEN) === 0x0a,
    select: core.r8(RAM.SELECT_SIG) === 0xfe && core.r8(RAM.SELECT_SIG + 1) === 0x46,
    p: [readPlayer(core, 0), readPlayer(core, 1)],
  };
}

// Boot macros: deterministic input scripts from power-on. Both netplay peers run the
// same script so they arrive at the same screen in lockstep without any state transfer.
function script(src) {
  const out = [];
  for (const step of src.split(',')) {
    let [btn, n] = step.split('*'); n = +(n || 1);
    const mask = btn === 'wait' ? 0 : btn.split('+').reduce((m, k) => m | BTN[k], 0);
    for (let i = 0; i < n; i++) out.push([mask, 0]);
    if (mask) for (let i = 0; i < 4; i++) out.push([0, 0]);
  }
  return out;
}
// Game speed, chosen on the title menu: TURBO with 0-4 stars (cursor starts on TURBO ***),
// or NORMAL. Right cycles the stars 3 -> 4 -> 0 -> 1 -> 2.
export const SPEEDS = [
  { id: 'normal', label: 'Normal', short: 'Normal' },
  { id: 't0', label: 'Turbo', stars: 0, short: 'Turbo 0' },
  { id: 't1', label: 'Turbo', stars: 1, short: 'Turbo 1' },
  { id: 't2', label: 'Turbo', stars: 2, short: 'Turbo 2' },
  { id: 't3', label: 'Turbo', stars: 3, short: 'Turbo 3' },
  { id: 't4', label: 'Turbo', stars: 4, short: 'Turbo 4' },
];
function speedSteps(speed) {
  if (speed === 'normal') return 'DOWN*3,wait*20,';
  const stars = +String(speed ?? 't3').replace('t', '');
  const rights = (stars - 3 + 5) % 5;
  return 'RIGHT*3,wait*16,'.repeat(rights);
}
// Title -> speed -> V.S. BATTLE character select, or -> GAME START (arcade)
export function bootScript(target, speed = 't3') {
  if (target === 'none') return [];
  const head = 'wait*400,START*3,wait*200,START*3,wait*90,' + speedSteps(speed) + 'START*3,wait*60,';
  return script(head + (target === 'vs' ? 'DOWN*3,wait*20,START*3,wait*120' : 'START*3,wait*60'));
}
export const BOOT = {
  none: [],
  vs: bootScript('vs', 't3'),
  arcade: bootScript('arcade', 't3'),
};
