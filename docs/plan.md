# X-Presenter plan

Standalone Windows desktop app for church lyric and slide projection. Not part of Xalt; a bridge to pull a Xalt setlist comes later.

Stack: Electron + React + TypeScript (strict, no `any`) + Vite. Vitest for tests. ESLint for lint. The phone remote uses Node's built-in `http` module. Extra build-time libraries: `qrcode-generator` (zero dependencies, MIT, bundled into the app) for the phone QR code, and `electron-builder` for the installer.

## Layout

- `src/core/` pure TypeScript, no Electron or React: song parsing (plain and ChordPro), slide splitting, setlist, presenter state machine, views for the operator and projector, remote command validation, shared types. Unit-tested.
- `src/main/` Electron main process: `model.ts` (single source of truth, no Electron imports, tested), `persistence.ts` (atomic JSON save with backup), `remoteServer.ts` and `remotePage.ts` (phone remote), `main.ts` (windows, displays, IPC), `preload.ts`.
- `src/renderer/` React. `operator/` is the operator window, `projector/` the projector window, `shared/` holds the stage (the picture the projector shows), auto-fit text and the QR code.

Commands: `npm run dev` (build then run), `npm run check` (lint, typecheck, tests), `npm run build`.

## Design decisions

- The projector window only ever receives "what to show" (logo, blank, clear, or the lines). It holds no state, so it cannot drift from the operator.
- State lives in the main process. The operator window, projector and phone are all views of it.
- Screen modes: Live (lyrics), Blank (black), Logo (welcome slide), Clear (background only, no text). Keys: F1 to F4, or B, L, C. Esc clears.
- After launch the screen starts on the welcome slide. The place in the setlist is remembered, so a restart mid-service resumes where you were.
- Next from the welcome slide reveals the selected slide. From blank or clear, Next moves on one slide. Live (F1) brings back the selected slide without moving.
- Phone remote needs a secret token in the address (and QR code), so other devices on the Wi-Fi cannot take over the screen.
- The operator previews draw the real projector stage at 1920 x 1080 and scale it down, so the auto-fit meter reports what the real screen will do.
- Auto-fit: largest size that fits, between 40 pt and 104 pt (measured as pixels at 1080p), white on a dark navy gradient, weight 600.
- Projector reliability:
  - Reloads on a renderer crash or hang.
  - Reopens if closed by accident (max 3 times a minute).
  - Blocks display sleep while open.
  - Remembers its screen, matching by id and then by position and size.
  - If the chosen screen is unplugged, it drops into a normal window on the main screen instead of vanishing, and goes back to full-screen on the chosen screen when it returns.
- Visual design follows the designer's mockup: tokens in `src/renderer/styles.css`, teal means "now", gold is brand and chorus, no red.

## Phases

0. Throwaway prototype. Done (removed; see git history).
1. Pure logic with tests. Done.
2. Operator and projector windows, restyled to the mockup. Built; not yet tried on a real second screen.
3. Phone remote with QR code. Built and checked against the running app; not yet tried on a real phone.
4. Packaging: Windows installer built with electron-builder (done, unsigned). Editable welcome slide still planned.
Later: Xalt bridge, backgrounds, announcements, timers, public-domain scripture, importers, stage monitor window for the band.

## Status

Last updated: 2 Dec 2026.

- Lint, typecheck and 65 tests pass. Production build works.
- Checked by script against the running app: operator window renders at about 1440 x 900 with no scrolling, the phone endpoints work, the auto-fit meter reads real results.
- NOT yet checked on real hardware: projector window on a second screen, unplug and replug (including the windowed fallback), a real phone and the QR scan, the Windows firewall prompt, text size from the back of a room. Zac tests these at home.

## Tracker

Built
- Song parsing: plain lyrics and ChordPro (chords stripped), headings, `{chorus}` repeat, slide splitting
- Song library saved offline as JSON in the user data folder: paste, import files (.txt, .cho, .crd, .chordpro, .chopro, .pro), edit, delete, search
- Setlist: add, remove, reorder, clear; service name; cue note per item
- Operator window (mockup): top bar with Live/Blank/Logo/Clear, projector chip, phone remote chip with QR; service panel with search (Ctrl K) and service clock; slide grid with song ribbon, section jump bar (keys 1 to 9) and cue bar; output panel with live preview, auto-fit meter, next slide, stage next-line, Previous/Next; key strip and shortcuts panel (?)
- Projector window: full-screen on chosen display, large auto-fit text, blank, logo, clear, windowed fallback when the screen is missing
- Phone remote: QR code and address in the operator window; phone shows current and next slide, next, previous, blank, logo, clear, jump to section
- Saving: library, setlist, cue notes, position and projector screen, atomic with backup
- Sample public-domain song on first run (Amazing Grace)

Built (packaging)
- `npm run dist` makes an NSIS installer at `release/X-Presenter-Setup-0.0.1.exe` (about 83 MB). Per-user install, no admin rights, you can choose the folder. Unsigned, so Windows SmartScreen will warn ("More info", then "Run anyway"). Uses the default Electron icon until we have a logo.

Planned
- App icon, and code signing when it is worth paying for
- Editable welcome slide text and logo image
- Non-song service items (welcome slide, reading, notices, closing blessing) as in the mockup
- Drag to reorder the setlist
- Stage monitor window for the band (the "stage view" card is a preview for now)
- Everything under "Later"

Small follow-ups
- The mockup's "Public domain" and time-signature chips need song metadata we do not store yet
- Jump bar shows one chip per section in order (repeated choruses repeat), not one fixed chip per section type
- Service clock lives in the operator window's local storage, not the song library
- Check unplug/replug of the projector on real hardware; check the Windows firewall prompt for the phone remote
- Option to show song and section labels on the projector
