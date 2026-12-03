# Profiles and cloud sync

Turbo keeps one player profile per browser. It lives in `localStorage` under `turbo.profile`, and everything works offline. Cloud sync is a **placeholder**: the UI is built (the "Cloud sync" card on the profile screen, with a disabled sign-in button), but there is no backend yet.

Code: `public/js/profile.js`.

## Profile shape (version 1)

```jsonc
{
  "version": 1,
  "id": "uuid",                       // stable per device until sync merges identities
  "name": "Player",                   // max 16 chars
  "avatar": { "glyph": "bolt", "color": "#ff4d3d" },  // from AVATAR_GLYPHS / AVATAR_COLORS
  "createdAt": 0, "updatedAt": 0,     // ms epoch
  "stats": {
    "playMs": 0,
    "rounds":  { "w": 0, "l": 0 },
    "matches": { "w": 0, "l": 0 },
    "byMode": { "arcade": {"w":0,"l":0}, "bot": {"w":0,"l":0}, "online": {"w":0,"l":0}, "local": {"played":0} },
    "byLevel": [ {"w":0,"l":0}, ... ],            // 5 bot levels, Easy → Turbo
    "chars": { "0": { "picked": 0, "w": 0, "l": 0 } }, // SF2T character id → record
    "streak": 0, "bestStreak": 0
  },
  "history": [ { "at": 0, "mode": "bot", "me": 0, "opp": 4, "won": true, "score": "2-1", "level": 2 } ], // newest first, max 30
  "sync": { "provider": null, "lastSyncedAt": null }
}
```

Rank is computed from `stats.matches.w` with `RANKS` (Rookie 0, Street Fighter 5, Warrior 15, Champion 35, Grand Master 75, Turbo Legend 150).

## Where stats come from

`MatchTracker` reads game RAM every frame (`$00C6` screen state, player health at `+0x136`, char id at `+0xD1`). When a fight ends it waits 20 frames, so an online rollback can't flip the result, then records the round. The first to two rounds wins the match. VS Local records "played" only. Bot vs Bot records nothing. Online stats come from each player's own view of the match, which stays identical because of the deterministic rollback.

## Wiring up a backend

Fill in the `CloudSync` object in `profile.js`. The UI only uses these members:

| member | what to do |
| --- | --- |
| `provider` | a name such as `'supabase'` |
| `isConfigured()` | return true once keys/URL are set; this enables the sign-in button |
| `isSignedIn()` | current auth state; the profile card shows "Synced" when true |
| `signIn()` / `signOut()` | your auth flow |
| `pull()` | return the remote profile JSON or `null` |
| `push(profile)` | upsert the profile JSON |
| `schedulePush(profile)` | already debounced (2 s) and called on every `ProfileStore.save()` |

Suggested merge on sign-in: take the remote profile if `remote.updatedAt > local.updatedAt`, otherwise push local. For true multi-device sync, sum the counters per device instead (store `stats` keyed by device id and add them up on read).

A minimal table: `profiles(id uuid primary key, owner uuid references auth.users, data jsonb, updated_at timestamptz)`, with row-level security set to `owner = auth.uid()`.

Then enable the button in `app.js` → `renderProfile()`: `$('#pf-signin').disabled = !CloudSync.isConfigured()` and add an `onclick` that calls `CloudSync.signIn()` and then `pull()`.
