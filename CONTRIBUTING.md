# Contributing

Thanks for helping with the beta.

## Ground rules

- **Never commit or attach ROMs, BIOS files, or game graphics, music or screenshots of the game.**
  `.gitignore` blocks common ROM extensions and root screenshots. Menu screenshots of Turbo's own
  UI (no game frames) are fine; regenerate them with `npm run brand`.
- Keep Turbo non-commercial (see [LEGAL.md](LEGAL.md)).
- All artwork must be original. Draw pixel art in code like `public/js/pixel.js` does.
- Be kind. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Development

```bash
npm install
npm start
```

No build step: edit files in `public/` and reload. The emulator core only needs rebuilding if you
change `core/glue/` (`npm run build:core`, needs clang, lld and wasi-libc).

Before opening a pull request, run the tests with your own ROM:

```bash
TURBO_ROM=/path/to/sf2t.smc npm test
```

```bash
TURBO_ROM=/path/to/sf2t.smc npm run e2e
```

Online play must stay deterministic: anything that affects emulation has to happen identically on
both peers. If you change `netplay.js`, `bot.js` or the boot scripts in `sf2t.js`, the netplay
tests must still pass.
