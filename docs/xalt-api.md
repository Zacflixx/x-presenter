# Xalt API for X-Presenter (version 1)

Sign in with a pairing code, then read services and songs. Read-only: nothing here can change anything in Xalt.
This is in addition to the private link feed (`docs/xalt-bridge.md` in the X-Presenter repo), which stays.

Base: `https://xaltteams.com`. All answers are JSON with `Cache-Control: private, no-store`.

## 1. Connect (once per computer)

1. `POST /api/presenter/connect/start` with `{ "deviceName": "Front desk laptop" }` (max 60 chars, shown to the person).
   Answer: `{ "version": 1, "code": "ABCD-EFGH", "secret": "<64 hex>", "expiresAt": "...", "verifyUrl": "https://xaltteams.com/app/connect?code=ABCD-EFGH" }`.
   The code lasts 10 minutes. Keep the `secret` in memory only while connecting.
2. Show the code and open `verifyUrl` in the browser. The person signs in to Xalt if needed, checks the code matches, and presses Allow.
3. Poll `POST /api/presenter/connect/claim` with `{ "secret": "<secret>" }` every 2 to 3 seconds. Answer `{ "status": ... }`:
   - `pending`: not allowed yet, keep polling
   - `approved`: also `"token": "<64 hex>"`. This is the app's key, **shown once**. Store it (the OS credential store or the library file, not logs).
   - `expired`: the code ran out, start again
   - `unknown`: the secret is wrong or already used
4. Stop polling after `expiresAt`.

The person sees the connected computer on Your profile, Connected apps, and can Disconnect it: the key then stops working at once.

## 2. Read (every call: `Authorization: Bearer <token>`)

| Call | Answer |
|---|---|
| `GET /api/presenter/v1/services` | `{ "services": [{ "id", "title", "date": "YYYY-MM-DD" (church timezone), "startsAt", "teamName", "songCount" }] }`, the person's services from 60 days back to 120 ahead, soonest first, at most 100, not samples |
| `GET /api/presenter/v1/services/<id>` | `{ "service": { id, title, date, teamName, entries: [...] } }`, exactly a service of the link feed: entries are `header`, `item` or `song` (with `song: { title, writer, ccli, key, chart }`, `key` = the key used that service, `chart` already in that key). Team notes only, never private notes |
| `GET /api/presenter/v1/songs` | `{ "songs": [{ "id", "title", "writer", "ccli", "defaultKey", "hasChart" }] }`, the song library of the person's churches, up to 3000, A to Z, no charts |
| `GET /api/presenter/v1/songs/<id>?key=G` | `{ "song": { id, title, writer, ccli, defaultKey, tempo, timeSignature, chart, key } }`; `key` is optional and moves the chart into that key (a key in the other mode, major vs minor, is ignored) |

Errors: `401 { "error": "unauthorized" }` (no, wrong or disconnected key: clear the saved key and offer Sign in again), `404 { "error": "not_found" }` (not yours or no such id), `503 { "error": "unavailable" }` (try later).

Songs are the church's own charts (Xalt ships none): X-Presenter should keep them only for that person's use, as the link feed already does.

## Xalt side

- Migration `20261202130000_connected_apps.sql`: `app_pairings`, `app_connections`, `start_app_pairing`, `app_pairing_device`, `approve_app_pairing`, `claim_app_pairing`, `app_services`, `app_service`, `app_songs`, `app_song` (security definer, key is a SHA-256 hash).
- Routes in `src/app/api/presenter/`, helpers in `src/lib/presenter-api.ts`, approval page `/app/connect`, list on Your profile.
- RLS tests: `tests/rls/connected-apps.test.ts`.
