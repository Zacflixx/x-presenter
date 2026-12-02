# X-Presenter plan

Standalone Windows desktop app for church lyric and slide projection. Not part of Xalt; a bridge to pull a Xalt setlist comes later.

Stack: Electron + React + TypeScript (strict, no `any`) + Vite. Vitest for tests. ESLint for lint. The phone remote uses Node's built-in `http` module. Extra build-time libraries: `qrcode-generator` (zero dependencies, MIT, bundled into the app) for the phone QR code, and `electron-builder` for the installer.

## Layout

- `src/core/` pure TypeScript, no Electron or React: song parsing (plain and ChordPro), slide splitting, prose splitting for readings and notices, setlist items (`decks.ts`), backgrounds and contrast maths (`style.ts`), saved services (`services.ts`), presenter state machine, views for the operator, projector and stage display, remote command validation, shared types. Unit-tested.
- `src/main/` Electron main process: `model.ts` (single source of truth, no Electron imports, tested), `persistence.ts` (atomic JSON save with backup, upgrades old save files), `outputWindow.ts` (the projector and stage display windows), `media.ts` (picture import), `remoteServer.ts` and `remotePage.ts` (phone remote), `main.ts` (windows, displays, IPC, the `xp-media://` picture address), `preload.ts`.
- `src/renderer/` React. `operator/` is the operator window, `projector/` the projector window, `stage/` the stage display, `shared/` holds the stage (the picture the projector shows), auto-fit text and the QR code.

Commands: `npm run dev` (build then run), `npm run check` (lint, typecheck, tests), `npm run build`, `npm run dist` (installer).

## Design decisions

- The projector and stage display windows only ever receive "what to show". They hold no state, so they cannot drift from the operator.
- State lives in the main process. The operator window, projector, stage display and phone are all views of it.
- Everything in a service is a "deck" of slides: a song from the library, or a notice, reading, welcome or closing item built from its own text. That is why navigation, jump chips, cue notes and backgrounds work the same on all of them.
- Screen modes: Live (lyrics), Blank (black), Logo (welcome slide), Clear (background only, no text). Keys: F1 to F4, or B, L, C. Esc clears.
- After launch the screen starts on the welcome slide. The place in each service is remembered, so a restart mid-service resumes where you were.
- Next from the welcome slide reveals the selected slide. From blank or clear, Next moves on one slide. Live (F1) brings back the selected slide without moving.
- Backgrounds: item, then song, then the default. Text is white unless the background is light enough for dark text. If neither passes WCAG AA (4.5:1), a black overlay is added automatically; for pictures its strength comes from the brightest area of the picture, measured when it is imported (capped at 85%).
- Pictures are copied into `userData/media` (shrunk to 1920 x 1080; PNG keeps transparency) and shown through our own `xp-media://` address, so pages never read the file system. Unused pictures are not deleted yet.
- Readings and notices are split into slides at blank lines and sentence ends (about 170 characters per slide). Paste only text you are licensed to use.
- Services: any number, each with a name, a date, its own items, cue notes and place. Songs are shared. Duplicate to reuse last week's order. At least one service always exists.
- Phone remote needs a secret token in the address (and QR code), so other devices on the Wi-Fi cannot take over the screen.
- The operator previews draw the real projector stage at 1920 x 1080 and scale it down, so the auto-fit meter reports what the real screen will do.
- Auto-fit: largest size that fits, between 40 pt and 104 pt (measured as pixels at 1080p), weight 600.
- Projector and stage display reliability (same code for both):
  - Reload on a renderer crash or hang.
  - Reopen if closed by accident (max 3 times a minute).
  - Block display sleep while open.
  - Remember their screen, matching by id and then by position and size.
  - If the chosen screen is unplugged, drop into a normal window on the main screen instead of vanishing, and go back to full-screen on the chosen screen when it returns.
- Visual design follows the designer's mockup: tokens in `src/renderer/styles.css`, teal means "now", gold is brand and chorus, no red.

## Phases

0. Throwaway prototype. Done (removed; see git history).
1. Pure logic with tests. Done.
2. Operator and projector windows, restyled to the mockup. Built; not yet tried on a real second screen.
3. Phone remote with QR code. Built and checked against the running app; not yet tried on a real phone.
4. Packaging: Windows installer with electron-builder (done, unsigned).
5. Editable welcome slide, other item types, backgrounds, saved services, stage display. Built (see Status).
Later: Xalt bridge, countdown timers, public-domain scripture, importers (ProPresenter, OpenLP, FreeShow), drag to reorder, an app icon.

## Status

Last updated: 2 Dec 2026.

- Lint, typecheck and 95 tests pass. Production build and installer build work.
- Checked by script against the running app (no real screens used): operator window with mixed services, notices on a light background (dark text), readings on a gradient, picture backgrounds with the automatic dark layer, welcome slide with a picture, the Services, Appearance and item dialogs, picture import (a 2400 x 1350 picture shrinks to 1920 x 1080), and the stage display and projector pages rendering in hidden windows.
- NOT yet checked on real hardware: the projector on a second screen, the stage display on a third screen, unplug and replug (including the windowed fallback), a real phone and the QR scan, the Windows firewall prompt, how pictures look through a real projector, text size from the back of a room. Zac tests these at home (list below).

## Zac's home test list

1. Run `npm run dev`. Click the Projector chip, pick the projector screen, Open. Check it fills the right screen and the text is readable from the back of the room.
2. With the projector open, unplug its cable. A normal window should appear on the main screen. Plug it back in; it should jump back to full-screen on its own.
3. Click the Stage display chip, pick another screen, Open. It should show the current slide very large with the next slide below. Press B: the stage still shows lyrics and says the main screen is blank.
4. Phone: click the phone chip, scan the QR code on the same Wi-Fi. Allow the Windows firewall prompt on private networks. Try Next, Previous, Blank, Logo, Clear and tapping a section.
5. Appearance: add your church logo (PNG) and welcome text. Press L on the projector; check the logo looks right.
6. Pick a photo as the default background. Check the words are easy to read on the projector and the dark layer is not too heavy. Try a very bright photo.
7. Add a Reading (paste a public-domain passage) and a Notice. Step through the slides.
8. Services: make a new one, duplicate it, switch back and forth. Close and reopen the app: it should keep everything and resume where you were.
9. Run `npm run dist` and install `release\X-Presenter-Setup-0.0.1.exe` on this or another PC.

## Tracker

Built
- Song parsing: plain lyrics and ChordPro (chords stripped), headings, `{chorus}` repeat, slide splitting
- Song library saved offline as JSON in the user data folder: paste, import files (.txt, .cho, .crd, .chordpro, .chopro, .pro), edit, delete, search
- Service items: songs, Notice, Reading, Welcome slide, Closing; add, edit, remove, reorder; cue note per item
- Editable welcome / logo slide: text plus an optional picture
- Backgrounds: solid colour, gradient or picture; global default, per song, per item; automatic text colour and dark overlay for WCAG AA; contrast shown in the editor
- Saved services: create, rename, change date, duplicate, open, delete; stored offline with the library
- Operator window (mockup): top bar with Live/Blank/Logo/Clear, projector, stage display and phone remote chips; service panel with search (Ctrl K) and service clock; slide grid with song ribbon, section jump bar (keys 1 to 9) and cue bar; output panel with live preview, auto-fit meter, next slide, stage next-line, Previous/Next; key strip and shortcuts panel (?)
- Projector window: full-screen on chosen display, large auto-fit text, blank, logo, clear, windowed fallback when the screen is missing
- Stage display window (optional, own screen): current slide very large, next slide below, note when the main screen is blank
- Phone remote: QR code and address in the operator window; phone shows current and next slide, next, previous, blank, logo, clear, jump to section
- Saving: library, services, cue notes, position, welcome slide, backgrounds and screen choices, atomic with backup; old save files are upgraded
- Installer: `npm run dist` makes `release/X-Presenter-Setup-0.0.1.exe` (per-user, no admin, unsigned so SmartScreen warns: More info, then Run anyway)
- Sample public-domain song on first run (Amazing Grace)

Planned
- App icon, and code signing when it is worth paying for
- Drag to reorder the setlist
- Countdown timers, public-domain scripture, importers, Xalt bridge

Small follow-ups
- The mockup's "Public domain" and time-signature chips need song metadata we do not store yet
- Jump bar shows one chip per section in order (repeated choruses repeat), not one fixed chip per section type
- Service clock lives in the operator window's local storage, not with the service
- Pictures that are no longer used stay in the media folder
- The stage display has no clock or chord view yet
- Option to show song and section labels on the projector
