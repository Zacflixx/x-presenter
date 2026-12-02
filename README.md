# X-Presenter

A free-to-start church lyric and slide projector for Windows. Work in progress.

## Run it

1. Open PowerShell in the project folder.
2. Run `npm install` (first time only).
3. Run `npm run dev`. It builds the app and opens the operator window.

`npm run check` runs lint, typecheck and tests.

## Make the installer

Run `npm run dist`. The installer is `release\X-Presenter-Setup-0.0.1.exe`. It installs for the current user only (no admin rights). It is unsigned, so Windows SmartScreen will warn: choose More info, then Run anyway.

## Using it

1. Add a song: search at the top left, or open Song library to paste, import or edit songs.
2. Click the projector chip at the top, choose the projector screen, then Open projector.
3. Move on with Space or the arrow keys, or the Next button.
4. Blank (B), Logo (L) and Clear (C) change what the screen shows. Press ? for every shortcut.
5. Phone remote: click the phone chip, scan the QR code with a phone on the same Wi-Fi.

Windows may ask to allow network access the first time. Allow it on private networks if you want the phone remote; everything else works without it.

## Songs and licensing

No lyrics are bundled. Churches bring their own songs and hold their own CCLI licence. Test data in this repo is public domain or invented. Songs are saved on this computer only.

See `docs/plan.md` for the plan, design decisions and status.
