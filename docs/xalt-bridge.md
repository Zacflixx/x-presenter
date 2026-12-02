# Xalt bridge

X-Presenter pulls a setlist from Xalt so the songs for Sunday arrive without retyping.

## How it works

1. In Xalt, the user makes an **X-Presenter link** (a private link, like the calendar link).
2. In X-Presenter: File, Xalt setlist (or Browser, Xalt setlist). Paste the link, press Save and fetch.
3. The services in the next two weeks are listed. Open in X-Presenter builds a service with the songs, a cue note for each, and a Welcome or notice slide for the non-song items.
4. After that everything is saved on the computer and works offline. Fetching again for the same title and date rebuilds that service's setlist, so changes made in Xalt arrive without making copies. Songs already in the X-Presenter library are matched by title and never overwritten.

Read-only: X-Presenter never writes to Xalt. The link is stored in the X-Presenter library file and is hidden in the window (`https://xaltteams.com/presenter/abcd...`). Redirects are refused so the link is never passed to another site.

## Contract (version 1)

`GET https://<xalt-site>/presenter/<token>.json`

No sign-in. The token is the only key (same model as `/calendar/<token>.ics`). Unknown or replaced tokens return **404**. Response headers: `Content-Type: application/json; charset=utf-8`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`.

```json
{
  "version": 1,
  "generatedAt": "2026-12-02T10:00:00Z",
  "services": [
    {
      "id": "uuid",
      "title": "Sunday Service",
      "date": "2026-12-06",
      "teamName": "Worship Team",
      "entries": [
        { "kind": "header", "title": "Opening" },
        { "kind": "item", "title": "Welcome", "notes": "Pastor leads", "durationMinutes": 3 },
        {
          "kind": "song",
          "title": "Song title",
          "notes": "Hold the last chorus",
          "durationMinutes": 5,
          "song": { "title": "Song title", "writer": "A. Writer", "key": "G", "ccli": "1234567", "chart": "{title: Song title}\n[G]Words with [C]chords" }
        }
      ]
    }
  ]
}
```

Rules:

- `date` is `YYYY-MM-DD` in the church's own time zone (not UTC).
- Services: those on any of the user's teams from 12 hours ago to 14 days ahead, not samples, at most 20, soonest first. The same range as the offline pack.
- `entries` are in setlist order. `kind` is `song`, `item` (welcome, sermon, offering...) or `header` (section heading). `notes` are the team notes only. Never include a person's private note.
- `song.key` is the key actually used in this service (chosen, then worship leader's key, then the song's own key). `song.chart` is ChordPro **already moved into that key**, so the chords on the stage display match what the band plays. Xalt has this transposing code in `src/lib/music/`.
- Limits: titles 200 characters, a chart 64 KB, 80 entries per service. X-Presenter drops anything longer or malformed.
- A feed with a different `version` is refused with a message asking the user to update.

## Xalt side (to build in the Xalt repo)

Follows Xalt's own rules: branch and pull request, migration with RLS tests applied from the owner's PC, no secrets in chat.

1. Migration: `presenter_feeds` table (same shape as `calendar_feeds`: `user_id` primary key, `token_hash` unique, `created_at`; RLS as for `calendar_feeds`), `create_presenter_feed()` returning the raw token once, and `presenter_feed(p_token text)` (security definer, `search_path = ''`, executable by anon) returning the services and setlist rows above for the token's owner. Unknown token returns nothing.
2. Route `src/app/presenter/[file]/route.ts`, modelled on `src/app/calendar/[file]/route.ts` (404 for unknown tokens, headers above).
3. Profile page: make, replace and turn off the link, like the calendar link.
4. RLS isolation test: a token can only ever read its owner's own teams' services.
5. Docs: `docs/how-it-works.md`, `docs/features.md`, `docs/plan.md` status.

## Not yet done

- The Xalt side above.
- A real end-to-end test against Xalt (X-Presenter is tested with an invented feed).

## One-click connect (xpresenter://)

Xalt's "Open in X-Presenter" and "Send to X-Presenter" buttons open `xpresenter://xalt?link=<url-encoded feed link>[&service=<Xalt service id>]`.

X-Presenter:
1. Accepts only that exact shape. The feed link must be https on `xaltteams.com` or `www.xaltteams.com` (or the host of the link already saved), no port, no credentials, no query or fragment, path `/presenter/<64 lower-case hex>.json`. Anything else is refused with a message and nothing is saved. The service id may only contain letters, digits, `_` and `-`.
2. Asks "Connect Xalt and fetch?" before saving a new or changed link. The default button is Cancel. Nothing is asked when the link is the one already saved.
3. Fetches the feed (no redirects, as before).
4. With `service`, builds that service by its feed `id` (the same service and date is rebuilt, not copied). Without it, or if it is not in the list, the Xalt setlist window opens as before.
5. If X-Presenter is already running, the window is brought forward and no second copy opens.

Only the installed app registers the protocol (the installer does it, and the app also asserts it for the current user when packaged). A development run (`npm run dev`) does not, so it never takes the link from the installed copy. To test in development, start it with the URL as an argument: `npx electron . "xpresenter://xalt?link=..."`.

## Sign in with Xalt (API)

A second way in, in addition to the private link. Contract: `docs/xalt-api.md`.

- X-Presenter asks Xalt for a pairing code (`/api/presenter/connect/start`), shows it big, and opens the Xalt approval page in the default browser. The page address is checked first: https, `xaltteams.com` or `www.xaltteams.com`, path `/app/connect`, nothing else.
- It polls `/connect/claim` every 2.5 seconds until the code expires. The secret stays in memory only. On approval the key is stored in `xalt-connection.json` in the app folder, encrypted with Electron safeStorage (the Windows account) when available, otherwise as plain text in that folder. It is never in `library.json`, the snapshot, the screens or any log.
- All calls are made by the main process with `Authorization: Bearer`, no redirects, 15 second timeout, 4 MB cap. A 401 forgets the key at once and asks to sign in again. A 503 or an outage does not sign you out.
- The screens only ever see whether it is connected, the computer name, and the code.
- Services: list, then one service in the link-feed shape, built by the same builder as the link import. Songs: the library list, then each ticked song fetched with its chart (optionally in a chosen key) and added by title, never overwriting an existing song.
