# X-Presenter plan

Standalone Windows desktop app for church lyric and slide projection. Not part of Xalt; a bridge to pull a Xalt setlist comes later.

Stack: Electron + React + TypeScript (strict) + Vite. Vitest for tests. Small local web server for the phone remote. No new libraries without asking.

## Phases
0. Throwaway prototype (plain JS in `prototype/`): one hard-coded song, operator window, projector window on another display.
1. Project structure, pure logic (song split, ChordPro, setlist, remote messages) with unit tests.
2. Operator window and projector window in React.
3. Phone remote on the same Wi-Fi.
4. Screen choice remembered, logo/welcome slide, packaging.
Later: Xalt bridge, backgrounds, announcements, timers, public-domain scripture, importers, stage view.

## Status
- Prototype built and launches. Not yet tested on a real second screen.

## Tracker
Built
- Prototype: operator window, projector window, next/previous/blank, screen picker, auto-fit text

Planned
- Everything in phases 1 to 4

Small follow-ups
- Check what happens when the projector is unplugged mid-song
