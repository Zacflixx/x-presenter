# X-Presenter plan

Standalone Windows desktop app for church lyric and slide projection. Not part of Xalt; a bridge to pull a Xalt setlist comes later.

Stack: Electron + React + TypeScript (strict, no `any`) + Vite. Vitest for tests. ESLint for lint. The phone remote uses Node's built-in `http` module. Extra build-time libraries: `qrcode-generator` (zero dependencies, MIT, bundled into the app) for the phone QR code, and `electron-builder` for the installer. Everything else, including the importers and the icon generator, is our own code.

## Layout

- `src/core/` pure TypeScript, no Electron or React: song parsing (plain and ChordPro, with chord positions), slide splitting (Reflow), Bible references and lookup (`bible.ts`), prose splitting, setlist items and slide order (`decks.ts`, `setlist.ts`), timers (`timers.ts`), backgrounds and contrast maths (`style.ts`), saved services (`services.ts`), OpenLP and FreeShow importers (`importers.ts`), presenter state machine, views for the operator, projector and stage display, remote command validation, shared types. Unit-tested.
- `src/main/` Electron main process: `model.ts` (single source of truth, undo and redo, timers; no Electron imports, tested), `persistence.ts` (atomic JSON save with backup, upgrades old save files), `outputWindow.ts` (projector and stage display windows), `menu.ts` (native menu bar), `media.ts` (picture, video and audio import), `audioHost.ts` (the hidden background-music player window), `share.ts` (screen capture), `bible.ts` (loads the bundled Bible file), `remoteServer.ts` and `remotePage.ts` (phone remote), `main.ts`, `preload.ts`.
- `src/renderer/` React. `operator/` is the operator window, `projector/` the projector, `stage/` the stage display, `shared/` the stage drawing, auto-fit text and QR code.
- `scripts/make-icon.js` draws the app icon from SVG (run by `npm run dist`); `build/` holds the generated icon files.
- `scripts/build-bible.js` converts the World English Bible USFM files into `resources/bible/web.json` (bundled, 3.9 MB). `scripts/seed-sample.js` fills a sample service for demos.

Commands: `npm run dev` (build then run), `npm run check` (lint, typecheck, tests), `npm run build`, `npm run dist` (icon, build, installer).

## Design decisions

- The projector and stage display windows only ever receive "what to show". They hold no state, so they cannot drift from the operator.
- State lives in the main process. The operator window, projector, stage display and phone are all views of it.
- Everything in a service is a "deck" of slides: a song, or a notice, reading, welcome, closing or countdown item built from its own settings. Navigation, jump chips, cue notes and backgrounds work the same on all of them.
- Screen modes: Live (lyrics), Blank (black), Logo (welcome slide), Clear (background only, no text). Keys: B, L, C (also F1, F2 and Esc for Clear).
- Operator layout is the r2 design: native menu bar, 42 px toolbar, Browser tree on the left, slide thumbnails in the centre, Output / Stage display / Timers & messages / Layers on the right, media bin and status bar along the bottom. Desktop pointer sizes (24 to 28 px); the phone remote keeps big touch targets. Tokens live in `src/renderer/styles.css`.
- After launch the screen starts on the welcome slide. The place in each service is remembered.
- Backgrounds: item, then song, then the default. Text is white unless the background is light enough for dark text. If neither passes WCAG AA (4.5:1), a black overlay is added automatically; for pictures its strength comes from the brightest area of the picture, measured when it is imported (capped at 85%).
- Pictures are copied into `userData/media` (shrunk to 1920 x 1080; PNG keeps transparency) and shown through our own `xp-media://` address. No photos are bundled with the app: churches import their own. Built-in backgrounds are gradients and colours only.
- Timers are kept with each service. The service clock starts by itself on the first live slide. A countdown item shows the time left on the screen; the main process ticks once a second only while a countdown is running.
- Quick messages show along the bottom of the projector over any slide (not over blank).
- Undo and redo (Ctrl+Z, Ctrl+Y) cover song edits and setlist edits (adding, removing, moving, notes, items, slide order). They are cleared when you switch service.
- Slide order: a song's slides can be dragged (or Alt + arrow keys) into a different order for one service; the library song is untouched. Restoring the original order clears it.
- Reflow: each song can set its own most-lines-per-slide (1 to 8, default 4). It changes the song everywhere; slide order for a service is kept only while it still fits.
- Chords: ChordPro chords are kept as positions over the lyrics. The Chords toggle shows them above the words on the stage display only. The main screen and the phone never show chords.
- Scripture: the World English Bible (public domain worldwide; the KJV is Crown copyright in the UK, so it is not used). A passage is added as a Reading item, so it behaves like any other reading. The classic WEB edition uses "Yahweh" where other translations say "LORD".
- Video loops: MP4 (H.264) or WebM, copied into the media folder, checked by playing five frames in a hidden page, which also gives a poster frame and the brightest area. The dark layer is worked out from that brightest frame, so text stays AA. Only the real projector plays the video; thumbnails and previews use the poster frame. If a video cannot play, the poster stays.
- Share: the operator can show a whole screen or one window (for example a Chrome window playing a video) on the projector, with or without the computer's sound. The capture runs inside the projector page, using Electron's own screen capture and Windows system-audio loopback. Only the projector page may capture, and only the source the operator chose. The sound is captured and muted on the computer itself, then played back by the projector page at the chosen volume, so there is no echo. Blank, Logo and Clear always cover a share (and silence it) while the capture keeps running underneath, so showing it again is instant. If the shared window closes or cannot be captured, the share stops, the slides come back and a message says why. The projector's own screen and X-Presenter's windows cannot be chosen. A share is never saved: it does not survive a restart. A browser tab can only be shared as its whole Chrome window (drag the tab out into its own window); copy-protected (DRM) video captures as black.
- Stability: the model has randomised stress tests (thousands of random actions, checking every view and that the saved file loads back the same), the parsers have fuzz tests, and every window has a safety net. A page error shows black and retries by itself on the projector and stage display, and offers Reload in the operator window.
- Phone remote needs a secret token in the address (and QR code).
- Projector and stage display reliability (same code for both): reload on crash or hang, reopen if closed by accident (max 3 times a minute), block display sleep while open, remember their screen, and drop into a normal window if the screen is unplugged, going back to full-screen when it returns.

## Phases

0. Throwaway prototype. Done.
1. Pure logic with tests. Done.
2. Operator and projector windows. Done; restyled to r2.
3. Phone remote with QR code. Done.
4. Packaging with electron-builder, with the app icon. Done (unsigned).
5. Welcome slide, other item types, backgrounds, saved services, stage display. Done.
6. r2 re-skin, countdown and messages, drag reorder, undo and redo, importers. Done.
7. Reflow, chords on the stage display, Scripture, video loop backgrounds, stability tests and safety nets. Done.
8. Share a screen or window, with computer sound, onto the projector. Done.
9. Background music (Audio) and Props (name bars and logos over the slides). Done (this session).
10. Xalt bridge: X-Presenter side built (see docs/xalt-bridge.md); Xalt side requested.
11. Follow along (mic): listens on this computer with an offline speech engine (Vosk, small English model) and moves the slides forward as the words are sung. Built and tested with spoken audio; needs a real band test.
Later: ProPresenter importer, chord transposing.

## Status

Last updated: 2 Dec 2026.

- Lint, typecheck and 215 tests pass, including randomised stress tests of the model (7,500 random actions across 5 seeds) and of the parsers, which found and fixed three real bugs (a malformed background reset the default; reading text lost leading punctuation; abbreviations like "e.g." gained a space). Production build and installer build work, and the packaged app starts.
- Checked by script against the running app (no real screens used): the r2 layout at 1440 x 900 with a mixed service, thumbnails over backgrounds, countdown running, quick message on the projector view, Alt + arrow reordering of slides and playlist items, undo, the Messages dialog, and the stage display and projector pages in hidden windows. The exe icon was extracted and checked.
- Also checked by script this session: Bible lookups in the real and the packaged app, the Scripture dialog, a generated WebM imported and played through the app's media address with seeking, bad video files refused and cleaned up, the chords view on the stage display, and the projector recovering by itself from a deliberately broken slide.
- NOT yet checked on real hardware: the projector on a second screen, the stage display on a third screen, unplug and replug, a real phone and the QR scan, drag with a real mouse, picture backgrounds through a real projector, importing real OpenLP and FreeShow files, the Windows firewall prompt. Zac tests these at home (list below).

## Zac's home test list

1. Run `npm run dev`. Click the Display chip, pick the projector screen, Open. Check it fills the right screen and the text is readable from the back of the room.
2. With the projector open, unplug its cable. A normal window should appear on the main screen. Plug it back in; it should jump back to full-screen on its own.
3. Click the Stage chip, pick another screen, Open. It should show the current slide very large, the next slide below, the time of day and the service clock.
3b. Web display: the Phone remote chip lists a Projector picture link and a Stage screen link. Open one on a TV or tablet on the Wi-Fi; it copies the projector (slides, picture and video backgrounds, props, messages). Not included: shared screens, music.
4. Phone: click the Phone remote chip, scan the QR code on the same Wi-Fi. Allow the Windows firewall prompt on private networks. Try Next, Previous, Blank, Logo, Clear and tapping a section.
5. Add a Countdown (Edit menu, Add item), jump to it, press Start in Timers & messages. Check the time counts down on the projector.
6. Press Show on a quick message: it should appear along the bottom of the projector. Hide it again. Edit the messages from Edit messages.
7. Drag a slide in the grid to a new place with the mouse, then try Alt + arrow keys on a focused slide. Drag playlist items too. Press Ctrl+Z and Ctrl+Y.
8. Appearance (File menu): add your church logo (PNG) and welcome text. Import a photo in the media bin and click it to use it as a background. Check the words are easy to read on the projector and the dark layer is not too heavy.
9. Import a real song file from OpenLP (.xml) and from FreeShow (.show) with File, Import songs. Check the sections and order look right.
10. Services (File menu): make a new one, duplicate it, switch back and forth. Close and reopen the app: it should keep everything and resume where you were.
11. Open a song, press Reflow in the toolbar, try 2 lines and 6 lines per slide, and check the slide count and preview change.
12. Chords: import or paste a ChordPro song, switch on Chords in the toolbar, open the stage display, and check the chords sit above the right words. Check the main projector never shows chords.
13. Scripture: Browser, Scripture. Try John 3:16, Psalm 46:1-3, 10-11 and 1 Cor 13. Add one to the service and step through the slides.
14. Loops: in the media bin choose Import loop and pick a short MP4 or WebM (a phone video or a stock loop). Click it, then check on the projector that it plays, repeats without a gap, and the words are easy to read. Try a very bright clip and a very long one.
15. Share: open YouTube or a hymn video in Chrome, drag that tab out into its own window, then in the bin choose Share, pick that window, leave Computer sound ticked and press Start sharing. Check the picture fills the projector, the sound comes from the projector PC at the Volume you set, and there is no echo. Press B (blank): picture and sound should stop at once. Press S: it should come straight back. Close the Chrome window: the slides should return with a message. Check you cannot pick the projector's own screen.
16. Audio: in the bin choose Audio, Import track, pick an MP3, and click it. Check it fades in, the Pause and Stop buttons fade it out, Repeat loops it, and the Volume slider works. Choose your PA or HDMI output in the Output list and check the music comes from there. Then share a video (item 15) and check its sound comes out of the same device.
17. Props: open the Props tab, edit the sample name bar, press it, and check it appears bottom-left on the projector over the slide, and hides with F4. Make a logo prop from a PNG and place it in a corner. Check Blank hides both.
18. Xalt bridge: once the Xalt link exists, make one in Xalt, paste it in File, Xalt setlist, fetch, open a service, check the songs, keys and cue notes match what Xalt shows, then fetch again and check no copy is made.
19. Follow along: click Follow (allow the microphone if Windows asks). With a song live, sing or play it and watch the slides move on at the end of each slide. Try a band at full volume, talking, and a song repeated. Press Blank: the slides must stop moving. Press an arrow key to take over. Turn Follow off: the microphone should stop at once.
20. Run `npm run dist` and install `release\X-Presenter-Setup-0.0.1.exe`. Check the icon on the installer, the Start menu, the taskbar and the desktop shortcut.

## Tracker

Built
- Song parsing: plain lyrics and ChordPro (chords stripped), headings, `{chorus}` repeat, slide splitting
- Song library saved offline as JSON in the user data folder: paste, edit, delete, search; import .txt, .cho, .crd, .chordpro, .chopro, .pro, OpenLP (.xml, OpenLyrics) and FreeShow (.show)
- Service items: songs, Notice, Reading, Welcome slide, Closing, Countdown; cue note per item
- Playlists (saved services): create, rename, change date, duplicate, open, delete; each keeps its own items, notes, place and timers
- Drag and drop (and Alt + arrows) to reorder playlist items, and a song's slides within one service
- Undo and redo for song and setlist edits
- Editable welcome / logo slide: text plus an optional picture
- Backgrounds: colour, gradient or picture; default, per song, per item; automatic text colour and dark layer for WCAG AA; built-in gradients and your imported pictures in the media bin
- Timers & messages: countdown items, service clock with planned length (kept with the service), quick on-screen messages
- Operator window (r2): native menu bar, toolbar, Browser tree, thumbnail grid with group bars, jump bar, pre-service row, cue bar, Output with auto-fit badge, Stage display card, Timers & messages, Layers, media bin, status bar, shortcuts panel (F12)
- Projector window: full-screen on chosen display, large auto-fit text, blank, logo, clear, quick message, windowed fallback when the screen is missing
- Stage display window (optional): current slide, next slide, time of day and service clock
- Phone remote: QR code and address; current and next slide, next, previous, blank, logo, clear, jump to section
- Saving: atomic with backup; old save files are upgraded
- App icon (original X mark, teal on charcoal) for the windows, taskbar, exe and installer
- Reflow: lines per slide for each song, with a live preview
- Chords toggle: chords above the words on the stage display (ChordPro songs)
- Scripture: World English Bible search by reference (book names, abbreviations, ranges, lists, cross-chapter), added as a Reading
- Video loops (MP4, WebM): import, poster frame, automatic contrast, plays on the projector, shown in the media bin and the background picker
- Share a screen or window onto the projector with computer sound (Share tab in the bin, S key, toolbar button); Blank, Logo and Clear always cover it; falls back to the slides if the source closes
- Background music: import MP3, WAV, OGG, M4A or FLAC (checked by decoding), play from the Audio tab with fade in and out, repeat, volume and a choice of output device; plays from a hidden player so it keeps going whatever the projector does; F5 fades it out
- Props: name bars (lower thirds) and logos over the slides, set up in the Props tab, shown one at a time, hidden with F4; Blank hides them with the slide
- Xalt bridge (X-Presenter side): paste a private link, fetch the setlists, Open in X-Presenter builds a service (songs matched by title, cue notes, welcome/notice items); contract and Xalt-side work in docs/xalt-bridge.md. Waiting on the Xalt endpoint; tested with an invented feed only
- Follow along: Follow button in the toolbar. A hidden window opens the microphone only while it is on, runs Vosk (small English model, offline, about 40 MB, fetched by `npm run model`) restricted to the words in the service, and the matcher in `src/core/follow.ts` moves the slide forward one or two at a time. Never moves while Blank, Logo, Clear or Share is covering the screen, never goes back, waits 1.8 s between moves. Checked with a spoken test recording through the real app (moved at the right lines, no false moves)
- Safety nets: error boundaries on every window, randomised stress tests, defensive loading of saved data
- Installer: `npm run dist` makes `release/X-Presenter-Setup-0.0.1.exe` (per-user, no admin, unsigned so SmartScreen warns: More info, then Run anyway)

Stubbed (shown in the design, switched off or explained in the app)
- The Media clear button and layer (F3)
- "Clear All" and "Clear Slide" currently do the same thing: hide the text and keep the background

Planned
- Code signing when it is worth paying for
- Follow along improvements after a real band test (tuning, other languages), chord transposing, other Bible translations that are public domain
- A tool to clean up pictures and videos that are no longer used

Small follow-ups
- Designer's stock photos are not bundled (they need photographer credits); credit them before any public use if they are ever added
- The mockup's "Public domain" and time-signature chips need song metadata we do not store yet
- Jump bar shows one chip per section in order (repeated choruses repeat)
- Pictures that are no longer used stay in the media folder
- Option to show song and section labels on the projector
