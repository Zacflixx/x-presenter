# X-Presenter setup guide

For the computer that runs the projector. No admin rights needed.

## 1. Install

1. Run `X-Presenter-Setup-0.0.1.exe` (from `release\` in the project folder, or the copy you were sent).
2. Windows SmartScreen will warn because the app is not signed yet. Choose **More info**, then **Run anyway**.
3. Choose the install folder if you want, then Install. It installs for your user only.
4. Start it from the Start menu or the desktop icon.

To run from the project folder instead: open PowerShell there, run `npm install` once, then `npm run dev`.

## 2. Connect the screens

1. Plug in the projector and set Windows to **Extend** these displays (Windows key + P).
2. In X-Presenter click the **Projector** chip at the top, choose the projector screen, then **Open projector**. It should fill that screen.
3. Optional: the **Stage** chip does the same for a band or singers' screen (current slide large, next slide, clocks).
4. If a cable is unplugged, a normal window appears on the main screen and jumps back to full-screen when you plug it in again.

## 3. Make it look like your church

1. File, **Appearance**: set the welcome text, add your logo (PNG) and choose the default background.
2. The media bin (bottom): import pictures or short MP4 or WebM loops for backgrounds. Text colour and a dark layer are chosen automatically so words stay readable.
3. Edit, **Messages**: set your quick messages, such as "Please silence your phones".

## 4. Add songs

- **Type or paste:** File, Song library, then paste words or ChordPro.
- **Import:** File, **Import songs** takes plain text, ChordPro, OpenLP (.xml) and FreeShow (.show).
- **From Xalt:** see step 6.
- No lyrics are bundled. Use songs you are licensed to show.
- **Writer, CCLI number and copyright:** in the song editor (Edit song) fill in the three boxes above the lyrics. Songs from Xalt arrive with the writer and CCLI number already filled in.

### Licence report and credit line
- **No CCLI?** Untick **My church uses CCLI** in File, Appearance. The Licence report, the CCLI number and copyright boxes in the song editor, and the credit line are then hidden, and songs shown are no longer noted. Writers can still be added. Earlier notes and your songs are kept, and ticking it again brings everything back.
- **File, Licence report** lists the songs shown in a period (this month, last 3 months, this year, or your own dates), with the writer, CCLI number, days shown and last shown. **Copy list** pastes into a spreadsheet or the CCLI form. **Save as CSV** makes a file. Songs with no CCLI number are marked so you can fill them in.
- A song is noted the first time it goes live on a day. Blank, Logo, Clear and Share do not count. It cannot send anything to CCLI for you, and only songs shown since this version was installed are listed.
- In the same window, tick **Show the writer, copyright and CCLI number in small print on the first slide of each song** to put a credit line on the screen.

### Custom slide order
Dragging, duplicating or removing slides in a service gives that song its own order for that service. If you later change the song so it has a different number of slides (new words, or Reflow), that order no longer fits, so X-Presenter resets it to the song's own order and tells you. **Restore song order** (above the slides) does it by hand.

### Changing key (transposing)
For a song with chords, the song editor shows its key with **Down** and **Up** buttons: each click moves every chord and the {key} line by a semitone (D/F# becomes E/G#, and so on), spelled the usual way for the new key. The words never change. Save to keep it. During a service, right-click a slide of the song and choose **Transpose up** or **down** a semitone. The change is made to the song in the library, and Ctrl+Z undoes it. The band sees the new chords on the stage display (with Chords on); the congregation sees only the words.

### Fix a word without leaving the slides
**Double-click a slide** to edit its words right there. Press **Enter** or click away to save, **Shift + Enter** for a new line, **Esc** to cancel. The change is saved into the song in the library, so every service uses it (Ctrl+Z undoes it). Chords are shown as typed, for example [G]. Notices and readings open their own editor instead. Right-click a slide, Edit these words here, does the same.

## 5. Build a service

1. File, **Services**: make a service, set the date, duplicate last week's.
2. Double-click a song in the left list to add it. Use Add item for notices, readings, a welcome slide, a closing blessing or a countdown. Browser, **Scripture** adds a Bible passage. Choose the translation at the top: World English Bible (WEB, and a British Edition with UK spelling), Berean Standard Bible (BSB), King James Version (KJV) or American Standard Version (ASV). All are public domain; the KJV is the exception in the UK, where Crown letters patent apply, so check the guidance from Cambridge University Press if you rely on it. The last one you used is remembered.
3. Drag items to reorder, or Alt + arrow keys.
4. Everything is saved on the computer and works with no internet.

### Slides from PowerPoint, PDF, Canva and others
**File, Import slides (PowerPoint, PDF, pictures)** (or Browser, Announcements) adds a set of slides to the service:
- **A PowerPoint file (.pptx).** Google Slides (File, Download, PowerPoint), Keynote (File, Export To, PowerPoint) and Canva (Share, Download, PPTX) all make one. X-Presenter brings in the words and the pictures, slide by slide. A slide that is one big picture fills the screen. This is a text-and-pictures import, not a copy of the design: fonts, colours, shapes, animations and videos are not carried over.
- **A PDF.** Each page becomes a full-screen slide, exactly as it looks (up to 100 pages). Canva, PowerPoint, Keynote and Google Slides can all save as PDF, so this is the best way to keep a design as it is. A password-protected PDF cannot be read.
- **Pictures.** Choose several PNG or JPG files (Canva: Share, Download, PNG; Google Slides: Download as PNG or JPEG for each slide; or export PDF pages as pictures). Each becomes a full-screen slide, in file-name order.
- Move through them with Space or the arrow keys like anything else. Double-click a slide to rename the item. To change the slides, change them in PowerPoint or Canva and import again.
- **Showing the real thing instead:** Share (Share tab in the media bin) shows any open window on the projector, including a PowerPoint slideshow, Canva present mode or Google Slides in a browser, with animations and video, as long as it is open on this computer.
- **Not supported yet:** the older .ppt format (save as .pptx), and live links to Canva or Google Slides.

## 6. Bring the setlist in from Xalt

**Easiest: sign in once.** File, Xalt setlist, then **Sign in with Xalt**. A code appears and a Xalt page opens in your browser. Sign in there if asked, check the code matches, and press **Allow**. X-Presenter then lists all your services (60 days back to 120 ahead) and your church song library.
- **Services tab:** press **Import setlist**. Importing the same service again rebuilds it instead of copying it.
- **Songs tab:** search, tick songs (choose a key if you want), then **Add to library** or **Add to this service**. Songs you already have are never overwritten.
- **Sign out** forgets the key on this computer. You can also Disconnect it in Xalt under Your profile, Connected apps. X-Presenter only reads: it cannot change anything in Xalt. The key is kept encrypted with your Windows account where possible. The computer name sent to Xalt is "X-Presenter on <your computer name>".

**Or use a private link** (below, or the Or use a link tab).

1. In Xalt open **Your profile**, then **X-Presenter link**, then **Get my X-Presenter link**. It is shown once. Copy it. Do not share it: anyone with it can read your setlists.
2. In X-Presenter: File, **Xalt setlist**. Paste the link and press **Save and fetch**.
3. Easier: in Xalt press **Open in X-Presenter** (Your profile) or **Send to X-Presenter** (a service page). X-Presenter asks once to connect, then fetches. This needs the installed app. The first time, make a new link in Xalt.
4. Or press **Open in X-Presenter** next to the service you want in the list. Fetch again to pick up changes: the same service and date is rebuilt, not copied.
5. To stop using it, press **Forget link**. To replace it, make a new one in Xalt.

## 7. Running a service

- **Space** or the arrow keys move on and back. **B** blank, **L** logo, **C** clear. **F12** lists every shortcut.
- **Playlist headers:** in the Announcements folder, **Header...** adds a divider such as Sermon or Offertory. It has no slides, so Next goes straight past it.
- **Part letters:** on a song, press V (verse), H (chorus), P (pre-chorus), R (bridge), T (tag), I (intro) or O (outro) to go to the next part of that kind. The letter shows on each part chip. B, C, L and S stay with Blank, Clear, Logo and Share.
- **Free up space:** the Media tab has **Free up space...**. It finds pictures, loops and music that no song, slide, background, prop or track uses any more (files from the last day are always kept) and, when you say yes, moves them to the Recycle Bin.
- **Phone remote:** click the phone chip and scan the QR code on the same Wi-Fi. If Windows asks about the firewall, allow **private networks**. Besides Next and Previous, the phone has Blank, Logo, Clear slide, Clear all, Show or hide the shared screen, Play, Pause and Fade out for the music, and a button for each prop. Starting a new share or a new track is done on this PC.
- **Web display (another screen by link):** the Phone remote chip also shows a **Projector picture** link and a **Stage screen** link. Open one in any browser on the same Wi-Fi (a smart TV, tablet or laptop) and click once for full-screen. It copies the projector, so Blank, Logo and Clear apply. Shared screens and music stay on this PC. If the connection drops it goes black and says "Reconnecting". Keep the cable for the main projector.
- **Stage cues:** the Stage cues section on the right sends a note, with or without a countdown, to the **stage display only**. The congregation never sees it. Type one and press **Show on stage**, choose a **Bottom strip** or **Full screen**, and add minutes for a countdown (for example a break, or time until the next song). **Save** keeps it for next time; **Show** and **Hide** start and stop a saved one. The web stage screen shows them too.
- **Countdown and clock:** Timers & messages on the right.
- **Share a screen or window** (a YouTube video, for example): the Share tab in the media bin. Drag a Chrome tab into its own window first.
- **Music:** the Audio tab in the media bin. Pick the output (speakers or HDMI) there. F5 fades it out.
- **Props:** the Props tab for name bars and logos over the slides. F4 hides them.
- **Follow along:** the **Follow** button listens through the microphone and moves the slides on as the words are sung. Allow the microphone if Windows asks. Blank, Logo and Clear always win, and any key takes over.

## 7b. Making the window fit you

- **Right-click** a slide, a playlist item, a song or another service for quick actions: go live, edit, duplicate, move, remove. (Shift + F10 does the same from the keyboard.)
- **Drag the thin bars** between the Browser, the slides, the right panel and the media bin to resize them. Double-click a bar to put it back. Sizes are remembered.
- **Slide size** (above the slides) makes the thumbnails bigger or smaller. Click a section title on the right (Output, Stage display, Timers, Layers) to fold it away.
- In a small window the right panel moves below the slides and the toolbar wraps. The media bin wraps onto more rows as you add pictures.
- **Getting out of full-screen:** on the projector or stage window press **F11**, press **Esc twice**, or right-click it. The Projector chip also has an Exit full-screen button. Go full-screen puts it back.

## 8. Before each service

1. Open the projector and stage screens first and check the logo slide shows.
2. Check the audio output and volume with a track.
3. Check the phone remote connects.
4. Press Blank once so nothing shows by surprise.

## If something goes wrong

- **Projector dark:** press **L** for the logo, or click Open projector again. The window reopens and recovers on its own if it crashes.
- **Wrong screen:** use the Projector chip to choose another, or the Screens menu.
- **No sound from Share:** tick **Computer sound** before pressing Start sharing, and check the Output device in the Audio tab.
- **Follow stops:** the button turns amber and says why (for example no microphone). Click it twice to try again.
- **Lost something:** Ctrl+Z undoes song and setlist edits. Your library is one file, with a backup copy beside it, in `%APPDATA%\x-presenter\`.
