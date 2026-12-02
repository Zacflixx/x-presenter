# X-Presenter plan

Standalone Windows desktop app for church lyric and slide projection. Not part of Xalt; a bridge to pull a Xalt setlist comes later.

Stack: Electron + React + TypeScript (strict, no `any`) + Vite. Vitest for tests. ESLint for lint. The phone remote uses Node's built-in `http` module, so no extra server library.

## Layout

- `src/core/` pure TypeScript, no Electron or React: song parsing (plain and ChordPro), slide splitting, setlist, presenter state machine, views, remote command validation, shared types. Unit-tested.
- `src/main/` Electron main process: `model.ts` (single source of truth, no Electron imports, tested), `persistence.ts` (atomic JSON save with backup), `remoteServer.ts` (phone remote), `main.ts` (windows, displays, IPC), `preload.ts`.
- `src/renderer/` React: operator window (`index.html`) and projector window (`projector.html`).

Commands: `npm run dev` (build then run), `npm run check` (lint, typecheck, tests), `npm run build`.

## Design decisions

- The projector window only ever receives "what to show" (logo, blank, or the lines). It holds no state of its own, so it cannot drift from the operator.
- State lives in the main process. The operator window, the projector and the phone are all views of it.
- Starting position: the screen always starts on the welcome slide after launch. The place in the setlist is remembered, so a restart mid-service resumes where you were.
- Next from the welcome slide reveals the selected slide. Next from blank moves on one slide. B and L toggle blank and welcome.
- Phone remote needs a secret token in the address, so other devices on the Wi-Fi cannot take over the screen.
- Projector reliability: reloads on renderer crash or hang, reopens if closed by accident (max 3 times a minute), blocks display sleep while open, remembers its screen, reopens by itself when an unplugged screen returns.

## Phases

0. Throwaway prototype. Done (removed; see git history).
1. Pure logic with tests. Done.
2. Operator and projector windows. Built, not yet tried on a real second screen.
3. Phone remote. Built and checked against the running app; not yet tried on a real phone.
4. Packaging (installer) and a proper welcome/logo slide. Planned.
Later: Xalt bridge, backgrounds, announcements, timers, public-domain scripture, importers, stage view for the band.

## Status

Last updated: 2 Dec 2026.

- Lint, typecheck and 55 tests pass. Production build works. App launches and the phone remote moves the operator view (checked by script).
- NOT yet checked on real hardware: projector window on a second screen, unplug/replug behaviour, a real phone, Windows firewall prompt, text size from the back of a room.

## Tracker

Built
- Song parsing: plain lyrics and ChordPro (chords stripped), headings, `{chorus}` repeat, slide splitting
- Song library with paste/edit/delete and file import (.txt, .cho, .crd, .chordpro, .chopro, .pro)
- Setlist: add, remove, reorder, clear
- Operator window: now/next previews, section jump, keyboard control, screen picker
- Projector window: full-screen on chosen display, auto-fit text, blank, welcome slide
- Phone remote: next, previous, blank, welcome, jump to section (address shown in the operator window)
- Saving: library, setlist, position and projector screen, atomic with backup
- Sample public-domain song on first run (Amazing Grace)

Planned
- Installer (needs a packaging tool, ask first)
- QR code for the phone address (needs a small library or our own code, ask first)
- Editable welcome slide text and logo image
- Drag to reorder the setlist
- Everything under "Later"

Small follow-ups
- Check unplug/replug of the projector on real hardware
- Check Windows firewall prompt for the phone remote
- Option to show song and section labels on the projector
- Transposing is not needed for projection; the Xalt key/transpose code is not copied in
