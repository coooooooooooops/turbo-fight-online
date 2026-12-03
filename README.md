<p align="center">
  <img src="brand/banner.png" alt="Turbo: hyper browser fighting" width="100%">
</p>

<p align="center">
  <b>Play your own copy of <i>Street Fighter II Turbo</i> (Super NES) in the browser.</b><br>
  Rollback online VS · a bot you can fight in V.S. mode · controllers, touch and keyboard · phones, tablets and computers
</p>

<p align="center">
  <a href="https://coooooooooooops.github.io/turbo-fight-online/"><img alt="Play in your browser" src="https://img.shields.io/badge/%E2%96%B6%20play-in%20your%20browser-f88818?style=for-the-badge&labelColor=101060"></a>
</p>

<p align="center">
  <img alt="Public beta" src="https://img.shields.io/badge/status-public%20beta-f8d830?style=flat-square&labelColor=101060">
  <img alt="Version" src="https://img.shields.io/badge/version-0.9.0--beta.1-e02818?style=flat-square&labelColor=101060">
  <img alt="Licence" src="https://img.shields.io/badge/licence-MIT%20%2B%20non--commercial%20core-3870f8?style=flat-square&labelColor=101060">
  <img alt="No ROMs included" src="https://img.shields.io/badge/ROMs-not%20included-48c838?style=flat-square&labelColor=101060">
</p>

> [!IMPORTANT]
> Turbo is an **unofficial fan project**. It is not affiliated with, endorsed by or sponsored by
> Capcom or Nintendo, and it contains **no game data**. You need a dump of a *Street Fighter II
> Turbo* cartridge that you own. Please don't ask for ROMs or post links to them. See [LEGAL.md](LEGAL.md).

<p align="center">
  <img src="docs/demo.gif" alt="Turbo's menus in action" width="80%">
</p>

<p align="center">
  <img src="docs/screenshots/menu.png" alt="Main menu" width="72%">
  <img src="docs/screenshots/menu-phone.png" alt="Main menu on a phone" width="22%">
</p>

## Features

| | |
|---|---|
| 🌐 **VS Online** | Create a room, send your friend the **5-digit code** or invite link, and fight anywhere. No server to run: players find each other through free public PeerJS matchmaking, then play peer-to-peer over WebRTC with GGPO-style **rollback netcode** and automatic input delay from ping. ROMs are checked (SHA-1) before the match. |
| 🤖 **VS Bot** | Fight a bot inside the game's own **V.S. Battle** mode, with five difficulties from Easy to Turbo. It reads the fight from game memory and plays like a person: walking in, poking, blocking, anti-airing and punishing, with reaction times set by the difficulty. |
| 🕹️ **Arcade & VS Local** | The original single-player road to the championship, or two players on one device. |
| 👀 **Exhibition** | Spectate a full bot-versus-bot fight with separate difficulties. |
| ⭐ **Normal or Turbo** | Pick classic speed or Turbo with 0–4 stars. It applies to every mode; online, the host's choice is used. |
| 🎮 **Controllers** | Xbox, PlayStation, Switch Pro and most USB/Bluetooth pads, including menu navigation. Arcade or retro console layouts, full remapping, P1/P2 assignment, rumble on hits. |
| 📱 **Touch** | Clear glass buttons, or the same pad in two retro colourways: North America (purple and grey) or Japan & Europe (green, blue, yellow, red). Turn a phone or tablet sideways during a match to go fullscreen. Every screen fits on one page, from small phones to big monitors. |
| 🏆 **Profile** | Wins, losses, streaks, records against each bot level and your fighters, all stored on your device. Export any time. |

<p align="center">
  <img src="docs/screenshots/vs-bot.png" alt="VS Bot setup" width="49%">
  <img src="docs/screenshots/online.png" alt="Online room" width="49%">
  <img src="docs/screenshots/settings-pad.png" alt="Controller settings" width="49%">
  <img src="docs/screenshots/rom.png" alt="Insert your cartridge" width="49%">
  <img src="docs/screenshots/menu-landscape.png" alt="Menu on a sideways phone" width="60%">
  <img src="docs/screenshots/settings-touch.png" alt="Touch settings on a phone" width="20%">
</p>

## Play

1. Open the [live site](https://coooooooooooops.github.io/turbo-fight-online/), or run Turbo yourself (below).
2. Choose or drop your `.smc` / `.sfc` / `.zip` of *Street Fighter II Turbo (USA)*. The file is read
   on your device and is **never uploaded**. You can let the browser remember it.
3. Pick a mode.

**Keyboard** (rebindable): P1 arrows to move, `A S D` punches, `Z X C` kicks, `Enter` start.
P2 `I J K L`, `R T Y`, `F G H`, `Backspace`. `Esc` opens the menu.<br>
**Controller:** d-pad or stick to move. Arcade layout: X Y RB punch, A B RT kick. View/Share opens the menu.<br>
**Touch:** on screen. On iPhone, add Turbo to the Home Screen (Share → Add to Home Screen) to play fullscreen.

## Run it yourself

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/coooooooooooops/turbo-fight-online.git
```

```bash
cd turbo-fight-online
```

```bash
npm install
```

```bash
npm start
```

Open <http://localhost:8080>. Everything works, VS Online included.

### Hosting for free

- **The whole app, VS Online included:** the `docs/` folder is a static site. Players find each other
  with a 5-digit code through the free public [PeerJS](https://peerjs.com/) signaling service, then
  play over a direct WebRTC connection. **GitHub Pages** serves it for free: Settings → Pages →
  Deploy from a branch → `main` / `/docs`.
- **Your own lobby (optional):** `server/server.js` handles room codes and WebRTC signaling itself,
  and adds a relay for players whose networks block direct connections. Any Node host works; set
  `PORT` if the host asks. Enter its address under **Settings → More → Online server** to use it.

## How it works

- **Emulation:** `core/` builds the libretro **Snes9x 2005** core to WebAssembly with `clang` +
  `wasi-libc` (`npm run build:core`, pinned to a fixed upstream commit). `core/glue/turbo_glue.c`
  exposes what Turbo needs: two controllers, single-frame stepping, video/audio buffers, work-RAM
  access and save states. The built `docs/core/turbo-core.wasm` is committed, so you don't need
  the toolchain to run Turbo.
- **Bot** (`docs/js/bot.js`): reads positions, states, health, characters and projectiles from
  game RAM (map in [docs/RAM.md](docs/RAM.md)) and drives a controller. It commits to plans and
  reacts once to each thing the opponent starts, after a delay set by the difficulty. It handles
  the character select and results screens itself.
- **Netplay** (`docs/js/netplay.js`): rollback with input redundancy over an unreliable data
  channel, prediction, silent re-simulation (up to 10 frames), time sync, periodic RAM checksums
  and host-authoritative resync if the peers ever diverge.
- **Matchmaking** (`docs/js/peerlink.js`): a 5-digit room code through the free public PeerJS
  service, then a reliable WebRTC channel plus an unordered, no-retransmit one for inputs.
- **Server** (optional, `server/server.js`): static files, room codes, WebRTC signaling and the relay. It
  never receives ROM data and refuses to serve ROM-like files.
- **Front end** (`docs/`): plain ES modules, no build step. All art is original pixel art drawn
  in code (`docs/js/pixel.js`, `docs/js/art.js`).

## Tests

The tests need your ROM. They read it from the path you give and never copy it anywhere. Without
`TURBO_ROM` they are skipped (that's what CI does).

```bash
TURBO_ROM=/path/to/sf2t.smc npm test
```

```bash
TURBO_ROM=/path/to/sf2t.smc npm run e2e
```

```bash
TURBO_ROM=/path/to/sf2t.smc npm run e2e:gamepad
```

- `npm test`: the emulator is deterministic and boots into every game speed; bots play real
  matches and difficulty matters; two emulators stay in sync over a lossy, laggy simulated link
  and recover from an injected desync.
- `e2e`: two real browser pages play VS Bot and a full online match and compare checksums.
- `e2e:gamepad`: controller mapping, remapping, P1/P2 swap, rumble, touch hiding and
  rotate-to-fullscreen, with simulated controllers and devices.

`npm run brand` regenerates the logo, banner, icons and (with `TURBO_ROM`) the menu screenshots.

## Beta notes

This is a public beta. Known limits:

- Built and tested for the **USA** release of the SNES game. Other dumps may run, but the bot and
  online play rely on that version's memory layout.
- Profiles are stored per device. Cloud sync is a placeholder.
- iPhone Safari doesn't allow fullscreen for web pages; use Add to Home Screen.
- Online play needs both players on the same ROM. A few strict networks (some office, school or
  mobile networks) block direct connections; if a room never connects, try another network, or run
  your own Turbo server, which adds a relay.

Found a bug? [Open an issue](../../issues/new/choose). Please never attach ROMs or screenshots of
copyrighted game graphics to issues.

## Legal

- **Turbo's own code** is released under the [MIT licence](LICENSE).
- **The emulator core** (`docs/core/turbo-core.wasm`) is built from Snes9x 2005, which may be
  used and distributed **for non-commercial purposes only**. Its notice is in
  [core/SNES9X-COPYRIGHT.txt](core/SNES9X-COPYRIGHT.txt) and third-party details are in
  [NOTICE.md](NOTICE.md). Because of this, Turbo as a whole is for **personal, non-commercial use**:
  no selling it, no ads, no paid entry.
- **No game data.** Turbo contains no ROMs, BIOS files, game graphics, music or other content from
  the game. Street Fighter and Street Fighter II are trademarks of Capcom. Super Nintendo and
  Super NES are trademarks of Nintendo. They are named only to say what Turbo is compatible with.
- Read [LEGAL.md](LEGAL.md) for the full disclaimer and takedown contact, and
  [PRIVACY.md](PRIVACY.md) for what data Turbo handles (short version: almost none).

## Credits

- Emulation: [Snes9x 2005 (libretro)](https://github.com/libretro/snes9x2005) and the Snes9x team.
- Fonts: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) and
  [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans), SIL Open Font License.
- Turbo started from a request to port [nikodindon/ssf2t-decomp](https://github.com/nikodindon/ssf2t-decomp).
  That project targets the arcade *Super* SF2 Turbo and has no SNES game logic, so Turbo runs your
  SNES ROM in an emulator and builds its own systems on top.
