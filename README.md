# X-Presenter

A free-to-start church lyric and slide projector for Windows. Work in progress.

## Run it

1. Open PowerShell in the project folder.
2. Run `npm install` (first time only).
3. Run `npm run dev`. It builds the app and opens the operator window.

`npm run check` runs lint, typecheck and tests.

## Make the installer

Run `npm run dist`. The first time it downloads a 40 MB speech model for Follow along (`npm run model`). The installer is `release\X-Presenter-Setup-0.0.1.exe`. It installs for the current user only (no admin rights). It is unsigned, so Windows SmartScreen will warn: choose More info, then Run anyway.

## Using it

1. Add a song: search at the top left, or open Song library to paste, import or edit songs.
2. Click the projector chip at the top, choose the projector screen, then Open projector.
3. Move on with Space or the arrow keys, or the Next button.
4. Blank (B), Logo (L) and Clear (C) change what the screen shows. Press ? for every shortcut.
5. Phone remote: click the phone chip, scan the QR code with a phone on the same Wi-Fi.

Windows may ask to allow network access the first time. Allow it on private networks if you want the phone remote; everything else works without it.

## The window

- **Menu bar:** File (new song, import, services, appearance), Edit (undo, redo, add item, quick messages), View, Presentation, Screens (pick the projector and stage screens), Help.
- **Toolbar:** Blank (B), Logo (L), Clear (F1 or F2), undo and redo, and chips for the projector, the stage display and the phone remote.
- **Browser (left):** Library and Playlists. Double-click a song to add it. Drag playlist items, or focus one and press Alt + Up or Down.
- **Slides (centre):** thumbnails over the real backgrounds. Click one to take it live. Drag slides, or press Alt + arrow keys, to reorder them for this service.
- **Right:** Output preview with the auto-fit badge, the stage display card, Timers & messages (countdowns, service clock, quick messages), and Layers.
- **Bottom:** the media bin (built-in gradients and your own pictures) and the status bar. Press F12 for every shortcut.

## Also in the app

- **Other service items:** Add item gives you a Notice, a Reading (paste in a passage), a Welcome slide or a Closing blessing. Each splits into slides and works like a song, with cue notes.
- **Appearance:** set the welcome text and a logo picture, and the default background (colour, gradient or picture). Songs and items can have their own background. Text colour and a dark layer are chosen automatically so the words always meet WCAG AA contrast.
- **Services:** the Services button keeps any number of dated services. Create, rename, change the date, duplicate last week's, and switch between them. Songs are shared between services.
- **Stage display:** the Stage chip puts the current slide very large, with the next slide below and the clocks, on another screen for the band and singers. It is optional.
- **Countdowns and messages:** add a Countdown item for before the service and start it from Timers & messages. Quick messages such as "Please silence your phones" show along the bottom of the screen until you hide them.
- **Reflow:** the Reflow button (or Edit, Reflow song) sets how many lines go on one slide for a song, with a preview.
- **Chords:** turn on Chords in the toolbar to show ChordPro chords above the words on the stage display. The main screen never shows them.
- **Scripture:** Browser, Scripture finds a passage in the World English Bible (public domain), for example John 3:16 or Psalm 46:1-3, and adds it as a reading.
- **Loop backgrounds:** in the media bin, Import loop adds a short MP4 or WebM that plays behind the words on the projector. Text stays readable because a dark layer is added automatically.
- **Share a screen or window:** the Share tab in the bin shows what is on this computer's screens and windows. Pick one (for example a Chrome window playing a hymn video), leave Computer sound ticked if you want the sound, and press Start sharing. Press S to hide or show it. Blank, Logo and Clear always cover it. A Chrome tab shares as the whole Chrome window, so drag the tab out into its own window first. Copy-protected video such as Netflix shows black. Check that you have the right to show any video in a service.
- **Background music:** the Audio tab in the bin imports MP3, WAV, OGG, M4A and FLAC tracks and plays them on this computer with a fade in and out, Repeat, Volume and a choice of output (speakers, headphones, HDMI). F5 fades the music out. The same output is used for shared screen sound. Make sure you have the right to play any music in a service.
- **Props:** the Props tab holds name bars (a speaker's name and a second line) and logos. Click one to show it over the slides and again to hide it (F4 hides it). Blank hides it along with everything else.
- **Xalt setlist:** File, Xalt setlist. Paste the private link made in Xalt and fetch. Open in X-Presenter builds a service from your Xalt setlist, with cue notes. Needs the Xalt side to be ready; see `docs/xalt-bridge.md`.
- **Follow along:** the Follow button listens through the microphone and moves the slides on as the words are sung. Speech is recognised on this computer (nothing is sent anywhere) and the microphone is only open while Follow is on. It only goes forward, waits a moment between moves, and never moves while Blank, Logo or Clear is showing. Any key takes over. It follows a clear lead voice best; a loud band can confuse it.
- **Undo and redo:** Ctrl+Z and Ctrl+Y undo song and setlist edits.
- **Importing songs:** File, Import songs accepts plain text, ChordPro, OpenLP (.xml) and FreeShow (.show) files.

## Songs and licensing

No lyrics are bundled. Churches bring their own songs and hold their own CCLI licence. Test data in this repo is public domain or invented. Songs are saved on this computer only.

See `docs/plan.md` for the plan, design decisions and status.
