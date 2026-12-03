# Street Fighter II Turbo (SNES, USA): RAM map used by Turbo

ROM: headerless SHA-1 `bd88a3189a34f1e652fe03d8e11a0ae9c0dadfa6`, internal title "Street Fighter2 Turbo".
Addresses are offsets into work RAM (`$7E0000`). Found by differential RAM search with the
headless core (`tools/`).

| Address | Meaning |
|---|---|
| `$00C6` | Screen phase. `$00` character select / handicap (or records when `$0204` matches), `$08` round intro / records screen, `$0A` round in progress, `$0C` round over |
| `$0204-05` | `FE 46` on V.S. select / records screens |
| `$0500` / `$0700` | Player 1 / Player 2 structure (0x200 bytes each) |
| `+$03` | Action state: `0` stand/walk, `2` crouch, `4` jump, `$0A` attacking, `$0E` hit or block stun |
| `+$04` | `2` while the player has control in a live round, `8` after it ends |
| `+$07` | X position (u16, world coordinates) |
| `+$11A` | Y position (u8, `$C0` = ground; smaller = higher) |
| `+$3E` | Attack id while attacking |
| `+$136` | Health (u8, max 176) |
| `+$D1` | Character (0 Ryu, 1 E. Honda, 2 Blanka, 3 Guile, 4 Ken, 5 Chun-Li, 6 Zangief, 7 Dhalsim, 8 M. Bison, 9 Sagat, 10 Balrog, 11 Vega) |
| `$0900` / `$0950` | Projectile owned by P1 / P2: `+0` active flag, `+7` X (u16) |

Screen flow notes: the win/loss records screen after a V.S. match waits for **Start**; the
handicap screen is accepted with **Start**; the character select confirms with any punch/kick.

## Title menu and game speed

After the intro, the title menu lists **TURBO** (with 0–4 speed stars, cursor starts on TURBO ★★★),
**NORMAL** and **OPTION**. Right cycles the stars 3 → 4 → 0 → 1 → 2. `bootScript(target, speed)` in
`public/js/sf2t.js` drives this menu deterministically, so both online peers boot into the same speed
(the host's choice is sent with the `start` message).
