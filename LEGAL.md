# Legal notes

**Short version:** Turbo is a free, unofficial, non-commercial fan project. It ships no game data.
You bring a dump of a cartridge you own. Nobody may sell it or make money from it.

## Not affiliated

Turbo is not affiliated with, endorsed by, sponsored by or approved by Capcom Co., Ltd., Nintendo Co.,
Ltd., or any of their affiliates.

*Street Fighter*, *Street Fighter II* and *Street Fighter II Turbo* are trademarks and/or
copyrights of Capcom. *Super Nintendo Entertainment System*, *Super NES* and *Super Famicom* are
trademarks of Nintendo. Turbo uses these names only to describe what it is compatible with
(nominative use). Turbo's name, logo, icons and all of its artwork are original and are not
derived from any Capcom or Nintendo artwork.

## No game data

This repository and every release of Turbo contain **no** ROM images, BIOS files, game graphics,
music, sound effects, text or other content from *Street Fighter II Turbo* or any other game.

- Turbo only runs a ROM file that **you** choose on **your** device.
- The file is read in your browser. It is never uploaded to a Turbo server or anyone else.
- Online matches exchange controller inputs and a checksum of each player's ROM (so both players
  know they have the same version), never the ROM itself.
- The Turbo server refuses to serve files that look like ROMs.

Laws about making and using backup copies of games differ between countries. It is your
responsibility to make sure that you have the right to use the ROM you load, for example a dump
you made yourself from a cartridge you own. **Do not ask for ROMs, and do not share ROMs or links
to them in issues, pull requests, discussions or anywhere else associated with this project.**
Such content will be removed.

## Licences

| Part | Licence |
|---|---|
| Turbo's own code (`public/`, `server/`, `tools/`, `tests/`, `core/glue/`, `core/build.sh`) and artwork (`brand/`, pixel art in `public/js/`) | [MIT](LICENSE) |
| Emulator core `public/core/turbo-core.wasm`, built from Snes9x 2005 (libretro) | Snes9x licence: free for **non-commercial** use and distribution only. See [core/SNES9X-COPYRIGHT.txt](core/SNES9X-COPYRIGHT.txt) and [NOTICE.md](NOTICE.md) |
| Fonts (Press Start 2P, Pixelify Sans), loaded from Google Fonts | SIL Open Font License 1.1 |

Because the emulator core may not be used commercially, **Turbo as a whole is for personal,
non-commercial use**. Don't sell Turbo or access to it, don't put it behind a paywall, don't run
ads on it, and don't run paid-entry or prize tournaments with it.

## No warranty

Turbo is provided "as is", without warranty of any kind, as described in [LICENSE](LICENSE). It
is beta software: things may break, and saved profiles may be lost.

## Takedown requests and other legal contact

If you are a rights holder and believe something in this repository infringes your rights, please
contact the repository owner through their GitHub profile, or open an issue titled
**"Legal: takedown request"** (without including private details). We will respond promptly and
remove material where appropriate. You can also use
[GitHub's DMCA process](https://docs.github.com/en/site-policy/content-removal-policies/dmca-takedown-policy).
