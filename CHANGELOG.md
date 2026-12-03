# Changelog

## Unreleased

- VS Online works on the static site with no server to run: rooms use a 5-digit code through the
  free public PeerJS matchmaking service, then connect directly over WebRTC. A custom Turbo
  server (Settings → More) still works and adds a relay.
- Touch controls: the controller-shaped skin is replaced by two retro colourways of the fight pad,
  North America (purple and grey) and Japan & Europe (four colours). The controller layout preset is
  now called "Retro console".
- Settings keep one size on every tab, switch tabs with a quick fade, and open and close smoothly.
- The app now lives in `docs/`, so GitHub Pages serves it straight from `main`.

## 0.9.0-beta.1 · first public beta

- Runs your own *Street Fighter II Turbo* (SNES, USA) ROM in the browser through a Snes9x 2005
  WebAssembly core. No game data included.
- Modes: Arcade, VS Local, VS Bot (five difficulties, inside V.S. Battle), VS Online and Exhibition
  (spectate a full bot fight).
- Online: room codes and invite links, WebRTC peer-to-peer with rollback netcode, relay fallback,
  ROM checksum check, desync detection and repair.
- Normal or Turbo speed (0–4 stars) for every mode.
- Controllers: Arcade and Super NES layouts, remapping, P1/P2 slots and swap, rumble, menu
  navigation, brand-aware button names.
- Touch: transparent or retro Super NES pad; rotate a phone or tablet to go fullscreen.
- Every screen fits on one page, from small phones to large monitors.
- Profiles with stats and match history, stored on your device.
- Original pixel-art look: logo, icons, menus and backdrop.
