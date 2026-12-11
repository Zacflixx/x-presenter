# Competitor features X-Presenter does not have yet

Researched 2 December 2026 from vendor pages, release notes and review sites (Capterra, G2, app stores). Most claims are the vendors' own or from reviews, so check a feature before promising it. Where a point is my own knowledge and not from those pages, it says so.

Compared: ProPresenter 7 (Renewed Vision), EasyWorship 7/8, FreeShow (free, open source), OpenLP (free, open source), Proclaim (Faithlife).

## What we already match or beat
Songs and ChordPro, OpenLP and FreeShow importers, Bible reading (World English Bible), services, stage display with chords, props (name bars, logos), quick messages, countdowns and service clock, picture and looping-video backgrounds, Share a window with sound, background music, phone remote, web display by link, Xalt setlist import, Follow along by microphone, undo and redo, offline-first, free to start.

## Gaps, grouped

### Streaming and broadcast
- **NDI output and input, alpha channel / transparent video** (EasyWorship, FreeShow, ProPresenter). Lets lyrics and lower thirds go to OBS, vMix or Wirecast.
- **Lower thirds** over live video (EasyWorship sells packs).
- **Camera or live video as a slide source** (ProPresenter, EasyWorship).
- **Recording** (listed for FreeShow).

### Outputs and layers
- **Audience "Looks"**: choose which layers show on which output, with a dissolve time (ProPresenter).
- **Announcements layer**: a second presentation on another output at the same time (ProPresenter).
- **More than one stage display**, with its own layout editor (ProPresenter, FreeShow).
- **Slide transitions** between slides and backgrounds.

### Content
- **More Bible translations and Bible import** (EasyWorship quick access to several; OpenLP imports CSV and Zefania). We only have the World English Bible.
- **PowerPoint, Keynote and PDF slides** (OpenLP, EasyWorship). **Partly built:** .pptx import of words and pictures (so Google Slides, Keynote and Canva exports work), pictures as full-screen slides, and Share for a live slideshow window. PDF import (each page as a picture, so designs stay exact) added too. Still missing from .pptx: the design itself (fonts, shapes, animation, embedded video).
- **Slide editor and themes**: text boxes, shapes, images, templates, per-song themes (ProPresenter, FreeShow, EasyWorship).
- **Song licence reporting** and **SongSelect import**: OpenLP downloads from SongSelect; the full CCLI reporting detail was not confirmed in these results.
- **Multiple languages or translations on one slide** (my own knowledge, not from the pages above).

### Automation and control
- **Macros**: one action that changes a stage layout, starts audio and starts a timer together; fired from a slide, MIDI or DMX (ProPresenter 7.6).
- **MIDI, OSC and DMX in and out** (FreeShow, ProPresenter). Lets a backing track or lighting desk move slides.
- **A documented API**: REST and WebSocket, Bitfocus Companion, Stream Deck (FreeShow).
- **Timers**: linked text to show a countdown inside a slide, and playback markers on a video that fire actions (ProPresenter).
- **Native phone apps** for remote control (Proclaim Remote, OpenLP Remote). Ours is a web page, which needs no install. Proclaim's app reviews are poor (2.8 of 5), so a web page is a fair trade.

### Planning and sync
- **Planning Center integration** (FreeShow). Our equivalent is Xalt.
- **Cloud sync** so the same service opens on several computers (Proclaim is cloud-based).
- **Planning inside the app** (EasyWorship Planning beta).

## What reviewers complain about (where we can win)
From ProPresenter reviews on Capterra and G2:
- Too much to learn for new volunteers, though day-to-day operation is easy.
- Small churches paying for features they do not use, and add-on modules that cost extra.
- Occasional crashes (one reviewer mentions Undo) and a remote app that is not kept up to date.
- Wanting alpha keying and transparency for hardware switchers.

So the opening is: simple by default, nothing locked behind add-ons, and reliable on the day.

## Suggested order to build
1. **Song licence details (CCLI)**: writer and number per song, a licence report, a credit line. **Built** (File, Licence report). Not built: SongSelect import.
2. **Use the web display as an OBS "browser source"**. It already works in any browser, so OBS can load it. Add a transparent-background option and a lower-third mode, and we cover most streaming needs without the NDI licence and native code. Needs a short check with OBS.
3. **A small, documented HTTP and OSC control API**. We already have an HTTP command endpoint behind a secret. Documenting it and adding Stream Deck and Companion examples covers most of FreeShow's automation.
4. **More Bible translations** that are public domain or properly licensed (for example KJV, ASV), plus import from a file.
5. **PDF and image slides**: drop a PDF and each page becomes a slide. This covers most of what churches use PowerPoint for, without a PowerPoint dependency.
6. **Slide themes and templates**: a few ready-made looks plus a simple designer.
7. **Slide transitions** (fade).
8. **Macros and "Looks"**: later, and only if real churches ask.
9. **NDI**: last. It needs the vendor's licensed SDK and native code, so it is the biggest cost and risk.

## Where we can be better, not just equal
- Setup that works in minutes with a printed guide and home checklist.
- A projector that never goes dark: auto-recovery, reopening, and a safe fallback already in place.
- Large text, high contrast, full keyboard control and no flashing, as a stated rule.
- Follow along by microphone for small churches with no operator.
- The same Xalt login and setlist for the band and the screens.
