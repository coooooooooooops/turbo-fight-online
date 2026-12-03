# Third-party notices

## Snes9x 2005 (libretro)

`docs/core/turbo-core.wasm` is compiled from **Snes9x 2005**
(<https://github.com/libretro/snes9x2005>), commit `a79dfe9047e7fec58808aefe48ad2bf499c7af11`,
together with Turbo's glue code in `core/glue/turbo_glue.c`.

- The complete copyright and licence text shipped with Snes9x 2005 is reproduced in
  [core/SNES9X-COPYRIGHT.txt](core/SNES9X-COPYRIGHT.txt). It must accompany every copy of the
  compiled core.
- Snes9x is copyright its many authors (Gary Henderson, Jerremy Koot and the Snes9x team), with
  portions from ndssfc / CATSFC (dking, BassAceGold, ShadauxCat, Nebuleon) and the RetroArch team,
  as listed in that file. Parts of that history are under the GNU GPL v2 or later, and Snes9x
  itself is licensed for **non-commercial use only**.
- **Corresponding source:** the exact source used to build the core is the upstream commit above
  plus `core/glue/` and the build recipe in `core/build.sh`. Run `npm run build:core` to rebuild it.
- No changes are made to the upstream Snes9x 2005 sources; Turbo only adds the glue file and
  compiles with the options shown in `core/build.sh`.

## Fonts

- **Press Start 2P** by CodeMan38, SIL Open Font License 1.1.
- **Pixelify Sans** by Stefie Justprince, SIL Open Font License 1.1.

Both are loaded from Google Fonts at runtime and are not stored in this repository.

## Node packages

- **PeerJS** 1.5.5 (`docs/js/vendor/peerjs.min.js`, online matchmaking), MIT licence, copyright
  Michelle Bu and Eric Zhang. Licence text: `docs/js/vendor/PEERJS-LICENSE.txt`.
- **ws** (WebSocket server), MIT licence.
- **Playwright** (development tests only, not shipped), Apache License 2.0.
