# Turbo

Play **your own copy** of *Street Fighter II Turbo* (Super Nintendo, USA) in the browser, with
**online VS** (rollback netcode) and a **bot you can fight in V.S. Battle mode**, not only
the CPU in the game's arcade mode.

Turbo ships **no game data**. Each player picks their own ROM file in the browser. The file is
read locally, is never uploaded, and can optionally be remembered on that device (IndexedDB).
The server refuses to serve ROM-like files.

## Modes

| Mode | What it is |
|---|---|
| **Arcade** | The original single-player game against the game's own CPU. |
| **VS Local** | Two players on one device (two keyboard layouts and/or two gamepads). |
| **VS Bot** | The game's V.S. BATTLE mode against the Turbo bot. Choose your side and one of five difficulties (Easy → Turbo). The bot picks its own fighter. |
| **VS Online** | Room code / invite link. Direct WebRTC connection with rollback netcode, falling back to a server relay if peer-to-peer can't connect. Both players need the same ROM (verified by SHA-1 before the match). |
| **Bot vs Bot** | Watch two bots fight, with separate difficulty settings. |

**Game speed:** pick **Normal** or **Turbo** (0–4 stars) on the main menu; it applies to every mode. Online, the host's speed is used.

Keyboard (rebindable in Settings): **P1** arrows to move, `A S D` punches, `Z X C` kicks, `Enter` start ·
**P2** `I J K L` to move, `R T Y` punches, `F G H` kicks, `Backspace` start · `Esc` opens the menu.
Controllers (Xbox, PlayStation, Switch Pro and most USB/Bluetooth pads) work everywhere, including menus:
- Two layouts: **Arcade** (X/Y/RB punch, A/B/RT kick) and **Super NES** (Y X L punch, B A R kick). You can also remap any button in Settings, Gamepad.
- The first controller connected is Player 1 and the second is Player 2, with a swap button.
- Buttons are named for your pad's brand.
- Rumble when you get hit.
- On phones and tablets, the touch controls hide while you use a controller and come back when you touch the screen.

Touch controls appear on phones and tablets. Turn the device sideways during a match and the game goes fullscreen: straight away where the browser allows it, otherwise on your next tap. iPhone Safari can't make web pages fullscreen, so on iPhone, add Turbo to the Home Screen (Share, then Add to Home Screen) and it opens fullscreen.

## Run it

```bash
npm install
```

```bash
npm start
```

Open http://localhost:8080 and choose your ROM. For online play, host it somewhere both players
can reach. Any Node host works (Render, Fly.io, Railway, a VPS); set `PORT` if needed. The
static files in `public/` can also go on any static host, with the server's URL entered under
**Settings → Online server**.

## How it works

- **Emulation:** `core/` builds the libretro **snes9x2005** core to WebAssembly with plain
  `clang` + `wasi-libc` (`npm run build:core`). `core/glue/turbo_glue.c` exposes exactly what
  Turbo needs: two controllers, single-frame stepping, video/audio buffers, work-RAM access and
  save states. The built `public/core/turbo-core.wasm` is committed, so no toolchain is needed to run.
- **Bot** (`public/js/bot.js`): reads the fighters' positions, states, health, character and
  fireballs straight from game RAM (map in `docs/RAM.md`) and drives a controller. It plays like a
  person: it commits to plans (walk in, back off, poke, special, jump in) and reacts once to each
  thing the opponent starts, after a reaction delay. Difficulty sets that delay, how often it blocks,
  anti-airs and punishes, and how quickly it decides. It handles the character
  select, records and handicap screens by itself, so it works anywhere in V.S. BATTLE.
- **Netplay** (`public/js/netplay.js`): GGPO-style rollback. Inputs go over an unreliable data
  channel with redundancy. Missing remote input is predicted, and a misprediction rewinds via
  save state and re-simulates silently (up to 10 frames). Includes time sync, configurable input
  delay (auto from ping), periodic RAM checksums, and host-authoritative resync if the peers
  ever diverge.
- **Server** (`server/server.js`): static files, room codes, WebRTC signaling and the relay
  fallback. It never sees ROM data.

## Tests

The tests need your ROM path. It is never copied into the repo.

```bash
TURBO_ROM=/path/to/sf2t.smc npm test
```

- `core.test` — the emulator is deterministic and save states round-trip.
- `bot.test` — bots play real matches through the menus, re-pick fighters, and difficulty matters.
- `netplay.test` — two emulators over a simulated 3–9 frame, 15 % packet-loss link stay in
  sync through about 600 rollbacks; an injected desync is detected and repaired.

`TURBO_ROM=... npm run e2e` drives two real Chromium pages through VS Bot and a full online match.

## About `nikodindon/ssf2t-decomp`

Turbo started as a request to port that repository. That repo targets the arcade CPS2
*Super* SF2 Turbo and contains extraction scripts plus a pygame demo with placeholder
graphics, so it has no game logic that could run the SNES game. Turbo instead runs your SNES ROM
in an emulator and adds its own systems on top (bot, netplay, front end).

## Licence

Turbo's own code (everything outside `core/snes9x2005`) is MIT. The emulator core is Snes9x 2005,
which allows **non-commercial use only** (see `core/SNES9X-COPYRIGHT.txt`), so Turbo as a whole is
for personal, non-commercial use. Street Fighter II is © Capcom. Turbo is not affiliated with
Capcom or Nintendo.
