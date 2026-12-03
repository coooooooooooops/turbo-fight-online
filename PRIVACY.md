# Privacy

Turbo has no accounts, no analytics, no tracking and no ads.

**Stays on your device (browser storage):** your ROM (only if you tick "Remember it on this
device"), settings, key and controller bindings, and your profile (name, emblem, stats and match
history). Clear it any time from Settings, or by clearing the site's data in your browser.
**Export data** on the profile page downloads your profile as a file.

**Sent over the network, only when you play online:**
- To the Turbo server you connect to: a room code, your display name and emblem, and WebRTC
  connection details (which include network addresses), so the other player can reach you. If a
  direct connection can't be made, match traffic (controller inputs and checksums) is relayed
  through that server. Turbo's server keeps nothing after the room closes and writes no logs of
  match contents.
- To your opponent: the same name, emblem, your controller inputs, a SHA-1 checksum of your ROM
  and, if a desync has to be repaired, emulator save states. Peer-to-peer connections can reveal
  your IP address to your opponent, as with any WebRTC game. Only play online with people you trust.
- WebRTC may contact a public STUN server (Google's) to discover your public address.

**Third parties:** the page loads its fonts from Google Fonts, which can see your IP address.
Whoever hosts the copy of Turbo you use can see normal web server request logs.

Cloud sync is not implemented yet. If it is added, this page will be updated first.
