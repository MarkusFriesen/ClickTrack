# ClickTrack: guide

Everything in detail: how the app behaves, how to use it on stage, and how it is built. For an overview, installation and releases see the [README](../README.md).

A **track is data, not audio**: tempo, time signature and the ordered sections with their length in bars. The app synthesizes the clicks and plays short recorded words on the beat, so no audio file per song is needed.

- Setlist from the ChurchTools agenda, in order; one tap to the next song; after a song ends the next one is ready
- Switching while playing: pressing next (or tapping a song) during a song queues it until the current bar ends; its row fills with a brass bar over that bar, then the new song takes over right on the bar line, with its count-in and no gap. Tap it again to cancel
- Web Audio look-ahead scheduler (audio clock, not timers), 8th-note grid, accent / beat / subdivision clicks
- Meters 2/4, 3/4, 4/4, 5/4, 6/8, 9/8, 12/8. In x/4 the BPM counts quarters, in x/8 it counts 8th notes, as in common metronome apps (190 BPM in 6/8 = 190 clicks a minute, a bar every 1.9 s)
- Count-in off / 1 bar / 2 bars; it starts with the last number so the band hears the bar length: "4 2 3 4", with 2 bars "4 2 3 4 | 1 2 3 4" (6/8: "6 2 3 4 5 6 | 1 2 3 4 5 6")
- Section cue on beat 1 of the bar before the section, verse number on beat 2; tap a section while playing to jump there (cued on the next bar, jump one bar later), or while stopped to start there
- An "Empty" section plays its bars without being announced: for bars that belong to the part before them, such as a single 2/4 bar at the end of a verse in 4/4 (track editor). On stage they are one plate with the part before them; a brass dot marks where the time or tempo changes inside a part
- 8th notes per song, saved with the song (stage button "Achtel" and the editor): in 4/4 quiet clicks between the beats; in 6/8, 9/8, 12/8 every 8th clicks evenly with the first accented, or, with 8ths off, only the dotted quarters (6/8: 1 and 4). A change made offline is sent the next time the service loads.
- Click pattern per song, saved for everyone: tap a beat number to step it through accent, normal and mute. The accent is on the beat's own click; a muted beat also silences its quiet 8th. In free play the pattern is kept on the device
- Count-in per song (Standard, off, 1 or 2 bars; menu and editor), saved with the song. In x/8 up to 120 BPM every 8th is counted. Faster 6/8 counts a pickup ("6 · · 4 5 6 | 1 · · 4 5 6"), and above about 214 BPM two bars are counted as one ("4 · · 2 · · | 3 · · 4 · ·", so a 1-bar count-in becomes 2 bars). Faster 9/8 and 12/8 count only the main beats
- Endless click: one tap and the song's click goes on at its tempo, with no cues and no end (for a prayer or a spontaneous repeat). It is a setting of the signed-in person on this device: it stays on for every song and after Stop until turned off. Tap a section to go on with the song (the next section is cued one bar ahead); the next song starts endless again
- Free play without a song: tempo (hold + or − to keep changing it, tap the number to type it), tap tempo, meter, cue sections by hand
- Track editor with automatic generation from the lyrics structure and a pasted YouTube transcript; every bar count is marked *measured*, *inferred* or *guessed*
- Count-in numbers and section names recorded by the team (a missing word falls back to the generated voice "Nova", Kokoro TTS `af_nova`, Apache 2.0); any word replaceable per device with your own recordings
- Turns the pages of the chord sheets in EventSong while a song plays (see [Turning pages in EventSong](#turning-pages-in-eventsong))
- A list of every song that has a clicktrack, and a backup of them all as one zip file, with restore (see [Backup and restore](#backup-and-restore))
- A short guided tour in English and German the first time a screen is opened (see [The guided tour](#the-guided-tour))
- Shows the words of the section that is being sung on a projector connected as a second screen (see [Beamer display](#beamer-display))
- Installable PWA, screen kept awake while playing, interface in English and German

## How it works

```text
 Phone (PWA)                       Next.js server (Node)                    ChurchTools
+---------------------------+     +----------------------------------+    +---------------+
| React UI, Web Audio engine| <-> | /api/* route handlers            | <->| /api/login    |
| IndexedDB: setlists,      |     | iron-session cookie (CT session) |    | /api/events   |
|   tracks, recordings      |     | SQLite track store (node:sqlite) |    | agenda, songs |
| Service worker: app shell,|     |                                  |    | .sng files    |
|   fonts, voice samples    |     +----------------------------------+    +---------------+
+---------------------------+
```

- **Sign-in** is the approach of EventSong: the browser only talks to this app; the server signs in to ChurchTools with the user's own credentials (2FA supported) and keeps only the ChurchTools session cookie inside an encrypted, httpOnly cookie. No password or token is stored or logged, nothing is in the repo.
- **Tracks** are stored in SQLite (`DATA_DIR/clicktrack.sqlite`), one row per ChurchTools song arrangement, with who saved it and when. A song without a saved track gets only what ChurchTools states: BPM and beat from the arrangement fields. It has no sections and plays as a plain click. Sections are never guessed automatically: they appear only when someone presses "Teile erzeugen" in the editor, records the song, or enters them by hand. If an arrangement has no track but another arrangement of the same song does, that one is used.
- **Offline**: opening a service saves its whole setlist with all tracks in IndexedDB. The service worker downloads the complete app when it installs (page, scripts, all font weights, icons, every voice file; see [Install on a phone / offline](#install-on-a-phone--offline)). Opening the app again without network shows the saved services and plays them. Editing and refreshing need the network.

### Track generation: what is automated, and what is not

The method is the one that produced the "Shepherd" track by hand:

1. **Section order and lines** come from the lyrics: the arrangement's `.sng` file in ChurchTools (with its `#VerseOrder`), or lyrics pasted with headings like `[Verse 1]`, `Chorus:`, `Strophe 2` (English and German labels; chord lines are ignored).
2. **Bar counts** come from a transcript pasted from YouTube ("… → Show transcript", select all, copy). Each section's first line is matched to a caption; its start time becomes a bar number at the song's tempo (rounded to the nearest bar, because singers start pickups just before the bar line). Repeated choruses are matched by balancing text similarity against the song's pace, so a chorus heard only once is assigned to the right repeat. When the captions are in another language than the lyrics (an English video for German lyrics), the sections are placed by timing alone: line counts against the sung time, `[Music]` breaks as boundaries, and choruses found as captions that repeat each other; a longer `[Music]` break becomes an interlude, a chorus the video repeats gets its own section, and nothing is marked measured. The transcript panel's copy with the spoken time glued on ("0:033 seconds[Music]") is read as well.
3. **Gaps** where the captions fail (the loud middle of a song) are filled from what is certain: the total bars between two found starts, a section's own captioned lines, and the line counts of the sections in between. These counts are marked *inferred*.

Limits: it needs a steady tempo; instrumental parts have no words; auto captions are unreliable in loud passages; section names the chart does not print (a pre-chorus inside a verse) must be added to the headings by hand. The app never downloads audio and does not fetch YouTube itself (reading captions needs YouTube's own player request; a server-side scraper would be fragile). Hand correction is always the last step, and the editor is built for it: +/- per bar, reorder, preview from any section.

### Your own voice

**The voice for everyone** comes from two recordings with pauses between the words: the numbers "1 … 8", and the ten section names in the order the app lists them (intro, verse, pre-chorus, chorus, bridge, instrumental, interlude, tag, outro, ending). Split each into one file per word with

```powershell
node scripts/split-countdown.mjs data/countdown.wav
```

```powershell
node scripts/split-countdown.mjs data/sampels.wav --sections
```

The script finds the words by loudness and writes `public/voices/count/1.wav … 8.wav` and `public/voices/sections/intro.wav … ending.wav`, each folder with a `manifest.json`. Every word gets the same treatment, measured from the audio: at most 100 ms of consonant is kept before the first vowel (a long "f" or "s" spoken alone would run across the previous count), the word ends once it has decayed 30 dB, a hard "t" or "k" is lowered by up to 3 dB, and all words are brought to one perceived loudness. The manifest records how long each word's start before the vowel is; the player starts the word that much before the click, so the vowel lands on the beat. The header of the script explains each step and has a small table for per-word exceptions chosen by ear. If a file is missing, Nova's word is used. Use `--dry` to only list what it finds.

`scripts/count-compare/index.html` (open it from disk after `node scripts/count-compare/build.mjs`) plays every word before and after, alone and in tempo against a click. It is not part of the app.

**On one device**: Menu → Voice → Load recordings. Name each file after its word: `1.wav` … `8.wav` (or `one.wav`, `eins.wav`), `intro`, `verse`, `pre-chorus`, `chorus`, `bridge`, `instrumental`, `interlude`, `tag`, `outro`, `ending` (any audio format the browser decodes). Leading silence is skipped so the word lands on the beat. Recordings are stored on the device (IndexedDB) and work offline; missing words fall back to the team's voice.

## Who may change tracks

Everyone who signs in can play and see the tracks of the services they see in ChurchTools. Creating, recording, changing, deleting and restoring a track needs the right to upload files for the song: *edit songcategory* for the song's category in ChurchTools (`GET /api/permissions/global`), the same right EventSong asks for. The server checks it on every change (`src/lib/server/access.ts`); without it the app hides the editor and the recorder. 8th notes, click pattern and count-in of a song stay open to everyone, because they are set while playing.

A deleted track is kept for 14 days (`server.trackStore.deletedKeptDays` in `app-config.ts`), then its backup is removed. Right after deleting, a notice offers "Undo" for 15 seconds. Later, `POST /api/songs/<song>/<arrangement>/restore` still brings it back, unless a new track was saved. Versions overwritten by saving stay in the table `tracks_history`.

## Backup and restore

Services → "Clicktracks and backup" (`#/backup`) lists every song that has a saved clicktrack, with its title and arrangement from ChurchTools, and downloads or restores the backup. Choosing a song opens its track editor, as from a service; "Back" returns to the list. Songs that ChurchTools no longer has, or that you may not edit there, cannot be opened.

- **Who**: ChurchTools administrators (`churchcore` → *administer settings*) and people who have *edit songcategory* for every song category they see. ChurchTools has no single right for managing songs. The server checks this on every request (`requireBackupRight` in `src/lib/server/access.ts`); everyone else does not see the link.
- **What is in it**: `clicktrack-backup-<date>.zip` holds one readable JSON file per clicktrack (tempo, meter, sections with their lyrics, who saved it and when), the 8th notes, click pattern and count-in of the songs (`song-options.json`), and `backup.json` with the date and the counts. Not in it: overwritten and deleted versions, and what is kept on the phones (settings, own voice recordings). It contains names and lyrics, so keep it private, and not on the ClickTrack server.
- **Restore**: pick the zip. The page first compares it with what is saved and shows how many clicktracks are missing, different and the same; nothing is changed yet. Then bring back only the missing ones, or also replace the different ones. Clicktracks that are not in the backup are never touched. A replaced clicktrack is kept in `tracks_history`, replaced playback settings are not. A restore is written completely or not at all; damaged files in the zip are counted and left out.
- **After losing the server**: set ClickTrack up again with the same ChurchTools, sign in, open the page and restore. Clicktracks belong to ChurchTools song and arrangement ids, so a backup only fits the ChurchTools it was made with. Phones get the restored clicktracks the next time they open a service online.

The backup is made by hand; nothing is saved automatically. For a full copy of the database including the history, back up the data volume (see [Deploy](#deploy)).

In [hub mode](#the-music-directors-phone-without-internet) there is no ChurchTools and so no backup: the link is not shown, `#/backup` opens the services, and the server answers `/api/backup` with 404.

## The guided tour

The screens carry no explanations; the tour gives them. The first time someone opens a screen, its features are pointed out one by one (two to eight steps). "Skip tour" ends it on all screens. The sign-in screen, joining a hub and the beamer window have no tour. The question mark on the services screen and "Tour" (German: "Rundgang") in the menus of the stage and of free play start it again.

- What someone has seen is kept per person and device (`src/lib/client/tour.ts`). Raise the number in its `KEY` to show the tour to everyone again.
- The steps are in `src/lib/tour-steps.ts`, the texts in `src/lib/messages/{en,de}/tour.ts`. A step points at a `data-tour="…"` mark; one whose mark is not on screen is left out, and `instead` holds what a step says where something else is there (the beamer button, hub mode, a song that may be edited). A test checks that every mark exists.
- Play can be pressed during any step; that ends the tour.
- [driver.js](https://driverjs.com) (MIT, no dependencies) draws it. It is loaded when a tour starts and saved with the app, so it works offline.

## Turning pages in EventSong

EventSong shows the chord sheets of the same ChurchTools event. While a song with sections plays here, the devices that have the event open there with "Sync pages" on scroll so that the section about to start is on screen, one second before its first click. A section that is visible already does not move the sheet.

- **Set up**: `EVENTSONG_URL` and `EVENTSONG_CUE_SECRET` here, `CLICKTRACK_CUE_SECRET` with the same value there. Both apps must use the same ChurchTools. The secret goes along with every cue: use `https://`, or the internal Docker network when both run on one server; plain `http://` is only accepted for localhost, a private address or a name without a dot.
- **Switch on**: stage menu → "Turn pages in EventSong" (German: "Seiten in EventSong blättern"). It is off by default, kept per person and device, and only shown when the server is set up. Switch it on for one device only. If two people have it on, the one who pressed Play first leads until their click stops or is silent for 12 s; of one person's devices, the last one that pressed Play leads.
- **How**: the stage works out from the frames it has heard which section comes next and in how many milliseconds (`src/lib/page-cue.ts`), and when to say so (`page-cue-tracker.ts`): at the start, when a section begins, one bar before the next one, after a tap on a section, when the endless click is switched on or off, and when the tempo changes. It goes to `POST /api/eventsong/cue/<event>` on this server, which checks the person and the event, adds who it is (`sender`), and passes it on to EventSong. The format is described in EventSong's `DOCUMENTATION.md` ("Format of a cue"). Nothing waits for it, and the audio does not know about it.
- **The whole plan in every cue**: besides `now` and `next`, a cue carries `ahead`: the sections after `next` in the order they will sound, each with the milliseconds until its first click (`{ kind, n?, index, inMs }`, at most 64, later and later). A device that loses the connection can turn the pages by it until it is back. It is the plan if nobody touches anything, at the tempo of this moment: after a tapped section the song goes on from there; a new tempo moves the times (when that shows only after `next`, a cue says so at most once a second). It is missing in the last sections, in the endless click and when the click stops. An older EventSong ignores it. The largest cue stays below 8 KB.
- **Names of the sections**: the first cue of a song names its sections (`start`, `sections`), each name once, and the first cue after 10 seconds names them again. So EventSong opens the song also when it missed the start, was restarted, or let somebody else lead until then.
- **Heartbeat and stop**: while the click runs, a cue goes out at least every 4 seconds and says so (`aliveMs`), so that a receiver that hears nothing for three times as long can count the song as stopped, for example after a crash of this page. A stop that did not arrive is sent again for 30 seconds or until the next song starts (`src/lib/page-cue-queue.ts`), and closing the page sends one, too.
- **Protection**: this server takes 10 cues a second per person (20 at once, then `429`) and has at most 8 on their way to EventSong (then `503`); the app itself sends about four a second at most, and a stop that was turned away is sent again. EventSong lets one person lead per event, limits how often songs are opened, and drops the rest without saying so. Everybody who can open the event in ChurchTools may lead, though; EventSong does not know who is meant to.
- **Limits**: both servers must be reachable; when this device has no network the click plays on, but EventSong hears nothing new. A song without sections (only tempo and meter) is cued with an empty `sections`: it opens in EventSong at its top, and in FreeShow at its first slide, and is turned by hand from there; EventSong's hub page says so on the computer. A song without any track has nothing to play and sends nothing. In the endless click nothing is known to come next. Free play sends nothing. When the section names do not match the chord sheet, EventSong says so on its devices; this app does not hear of it.

### With EventSong on the same computer (no internet)

When EventSong runs as an offline hub on the computer that plays the click, enter its address under stage menu → "Local EventSong hub", for example `http://localhost:3000`. Page cues then go from the browser straight to it, with or without network and without this app's server; the switch above is not needed. Empty means off. The setting belongs to the device.

- Only `http://localhost`, `http://127.0.0.1` and `http://[::1]` with a port are accepted. The hub must allow this app's origin (CORS). Chrome and Edge ask once whether the app may reach other apps on the device (local network access): allow it, best at home.
- The top bar and the menu show how the hub is. It is checked every 30 seconds and when a cue does not arrive.
  - "Hub connected": it has this service. "Hub and click tracks ready": the click tracks are on this computer, too, for [the Music Director's phone](#the-music-directors-phone-without-internet).
  - "Click tracks not on hub": the ClickTrack in hub mode did not take them from this page. Is it running?
  - "Service not on the hub": prepare it in EventSong.
  - "Hub not reachable": is EventSong running on this computer, at this address?
  - "Hub blocked": the permission was refused. Allow local network access in the browser's site settings.
  - "Reopen service online": the copy of the service on this device is from an old version and cannot turn pages for every song. Open it once while online.
- Cues go out one at a time and in order (`src/lib/page-cue-queue.ts`). While the hub does not answer, only the latest one waits.

## The Music Director's phone without internet

In a church with Wi-Fi but no internet, the phone of the Music Director plays the click and has full control (play, stop, songs, sections, tempo), and the iPads and the projector follow. The installed ClickTrack comes over https, and a browser does not let such a page call a computer on the Wi-Fi. So the computer that runs the EventSong hub also runs this app, in **hub mode**, and the phone opens it there over plain http.

*Songs Hub*, the installer of EventSong, brings both apps with all settings (its `DOCUMENTATION.md`, "Installing the hub on the church computer").

1. **Download the service** while the computer has internet: "Download for offline" on EventSong's hub page saves the chord sheets and [brings the click tracks along](#eventsong-fetches-the-click-tracks).
2. **Join with the phone**: `http://<address of the computer>:<port>/join?code=<code>`, best as the QR code on EventSong's hub page. The code is in the server's log, too. Turning the pages in EventSong is on for a phone that has joined (stage menu). Each phone counts as a person of its own: while one leads, the cues of another do not count.

- **Who may do what**: a browser on the computer itself needs no code. Any other device must have joined (20 wrong codes in ten minutes block it for a while). Services are only taken from this computer: from EventSong's server with the secret (`EVENTSONG_CUE_SECRET`), or from a page of `HUB_HANDOVER_ORIGINS`. The connection itself tells who asks, so do not put a reverse proxy in front.
- **Nothing is saved for the song**: there is no editor and no recorder. Tempo, 8th notes, accents and count-in changed on the phone stay on that phone.
- **What a phone loses over plain http**: the app is not stored on the phone (the page needs the computer when it opens or reloads; what is open plays on), it cannot be installed, and the screen is not kept awake. Set the phone's automatic lock to "never" for the service.

### EventSong fetches the click tracks

When somebody downloads a service for offline in EventSong on the computer at church, EventSong's server asks the online ClickTrack for the setlist and gives it to the ClickTrack in hub mode. Nothing has to be set up on the online server; it only has to be newer than version 1.1.0.

- **Online**: `POST /api/eventsong/setlist/<event>` with `{ "cookies": "<ChurchTools session cookies>" }` (at most 16 KB) answers what `GET /api/events/<event>/setlist` answers that person: `401` when ChurchTools does not know the session, `403` without access to the event, `429` after 30 refused sessions from one address in ten minutes, `502` when ChurchTools does not answer, `404` in hub mode. The cookies are sent to `CHURCHTOOLS_URL` and nowhere else, whatever host the sender names; they are not stored, logged or sent back, and the request makes no session here. Requests from a browser (with `Origin` or `Sec-Fetch-Site`) are refused. No password and no login token is involved (`src/lib/server/handed-login.ts`).
- **In hub mode**: `PUT /api/hub/setlist/<event>` takes the service with `Authorization: Bearer <EVENTSONG_CUE_SECRET>`, from this computer only and not from a browser; `401` with a wrong secret. The setlist is checked like one from a page. A song text that could not be loaded this time stays as it was. `GET /api/hub/info` tells EventSong which services are here (`events`) and when each was written (`savedAt`).

### By hand in the browser

The fallback when EventSong cannot fetch the click tracks: open the online ClickTrack in Chrome or Edge on this computer, with the ["Local EventSong hub"](#with-eventsong-on-the-same-computer-no-internet) set, and open the service. The page gives its songs, tracks and texts to the ClickTrack in hub mode, whose address the EventSong hub names (`clickTrack` in `GET /api/hub/status`; only an address of this computer counts). The top bar then says "Hub and click tracks ready". Every new copy of the service is handed over again; one that did not arrive is tried again every 30 seconds.

### Hub mode without Songs Hub

Start this app on the computer with `HUB_MODE=offline`, its own `PORT` (EventSong has 3000), `HOSTNAME=0.0.0.0`, `SESSION_SECRET`, and `EVENTSONG_URL=http://localhost:3000` with `EVENTSONG_CUE_SECRET`; for the way by hand also `HUB_HANDOVER_ORIGINS=<origin of the online ClickTrack>`. The firewall must let the port in. There is no ChurchTools and no signing in.

## Beamer display

On a computer with a projector as a second, *extended* screen (Chrome or Edge), the congregation sees the words of the current verse or chorus, and the stage stays on the main screen. It works without network once the service was opened online.

- **Start**: the screen button in the top bar, or stage menu → "Start beamer". The first time, the browser asks whether the app may manage windows on all screens: allow it, and the window opens on the projector. Without it (or in another browser) drag the window to the projector. If it does not fill the screen, click it once or press F11.
- **Timing**: a section's words appear one second before it starts (menu → "Change the words early by", 0 to 3 s). The slides of a section share its length evenly. In the endless click the slide stays; sections without words, the count-in's first bars and a stopped click are black.
- **By hand**: "Slide back" and "Slide on" (Page Up / Page Down) hold until the next section starts; they also work while nothing plays. "Black" (B) hides the words until it is pressed again. The bar above the transport shows what the beamer shows.
- **Where the words come from**: the text saved with each section of the track. The song's `.sng` file, which is stored with the service, adds its page breaks (`--`), its copyright line (`#(c)`, `#CCLI`) and the words of sections that have none, matched by name ("Chorus 2"). Texts without page breaks are cut after at most four lines. Of a file in several languages the first is shown.
- **Limits**: a song without sections shows nothing. Words corrected in ChurchTools after the track was generated appear only when the sections are generated and saved again. A service saved by an earlier version has only the texts in its tracks until it is opened online again.
- **How**: `src/lib/beamer/` works out the slides from here to the end of the song with the time of each; the stage sends that over a `BroadcastChannel` to the page `/display`, which changes them by its own clock. The audio does not know about it.

## Configuration

Environment variables; [.env.example](../.env.example) explains each one.

| Variable | Required | Default | Description |
|---|---|---|---|
| `CHURCHTOOLS_URL` | yes, except in hub mode | – | Base URL of the ChurchTools instance, no trailing slash |
| `SESSION_SECRET` | yes | – | At least 32 characters; encrypts the session cookie |
| `COOKIE_SECURE` | no | `true` | Set `false` only for plain-http local testing |
| `SESSION_TTL_DAYS` | no | `30` | Sign-in lifetime with "Stay signed in" |
| `SESSION_TTL_HOURS_SHORT` | no | `12` | Sign-in lifetime without it |
| `CHURCH_NAME` | no | from ChurchTools | Church name next to the ChurchTools mark on the sign-in screen (same variable as EventSong). Default: `siteName` from `<CHURCHTOOLS_URL>/api/info` |
| `CHURCH_BRANDING` | no | `on` | `off` hides the church name and its ChurchTools mark on the sign-in screen; ChurchTools is then not asked for the name |
| `EVENTSONG_URL` | no | – | Address of EventSong as this server reaches it, for [turning its pages](#turning-pages-in-eventsong): `https://…`, or `http://` for localhost, a private address or a name in the Docker network. Only together with the next one |
| `EVENTSONG_CUE_SECRET` | no | – | At least 32 characters, the same value as `CLICKTRACK_CUE_SECRET` in EventSong. In hub mode, EventSong's server also hands services over with it |
| `HUB_MODE` | no | – | `offline`: [hub mode](#the-music-directors-phone-without-internet), without ChurchTools and over plain http. `CHURCHTOOLS_URL` is then not needed |
| `HUB_HANDOVER_ORIGINS` | no | – | Hub mode: origins of the online ClickTrack whose pages may [hand services over in the browser](#by-hand-in-the-browser), separated by commas |
| `HUB_PAIRING_CODE` | no | random | Hub mode: fixed code with which phones join, 6 to 32 letters and digits |
| `HUB_DATA_DIR` | no | `<DATA_DIR>/hub` | Hub mode: folder of the services handed over, one file per event |
| `DATA_DIR` | no | `./data` (Docker: `/data`) | Folder of the SQLite track store |
| `PORT` | no | `3000` | Port inside the container; docker compose publishes the same port and the health check uses it |

## Settings

Settings live in two places:

- **Environment variables** (the table in the [README](../README.md#configuration), read in `src/lib/server/config.ts`): everything that differs per deployment, such as the ChurchTools address, secrets, ports and folders. Change them without rebuilding.
- **`src/lib/app-config.ts`**: product settings that are the same for every deployment of a build, each with a comment saying what it controls and its unit: how long saved services stay on a phone, the default services filter, click sound and defaults, tempo and track limits, request timeouts, download limits. Change one and rebuild; there are no secrets and no environment variables in this file.

A value that must differ between deployments belongs in the environment, not in `app-config.ts`. Timing of the audio scheduler (`src/lib/audio/`), storage keys and the service worker (`scripts/`) are deliberately not settings.

## Run locally (with the fake ChurchTools)

Requires Node 24 (for `node:sqlite`).

```powershell
npm install
node scripts/mock-churchtools.mjs      # terminal 1: fake ChurchTools on http://localhost:4000
```

```powershell
# terminal 2: create .env.local once, then start the app on http://localhost:3000
"CHURCHTOOLS_URL=http://localhost:4000`nSESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")`nCOOKIE_SECURE=false" | Set-Content -Encoding ascii .env.local
npm run dev
```

Sign in with `demo` / `demo` (or `totp` / `totp`, code `123456`; `viewer` / `viewer` may play but not change tracks; `editor` / `editor` may change tracks but not use the backup; `admin` / `admin` the other way round). The mock serves a Sunday service and a Thursday rehearsal every week with five songs; their lyrics are placeholder text. One song has no BPM in ChurchTools and one has no `.sng` file, to show those states.

The service worker only runs in a production build (`npm run build` and `npm start`). Service workers and the screen wake lock need a secure context: `localhost` works, a phone on your Wi-Fi needs HTTPS (deploy behind the reverse proxy, or use a tunnel).

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run mock` | Fake ChurchTools for local development (see above) |
| `npm test` | Unit tests: the click engine's scheduler, the track generator and parsers, track validation |
| `npm run lint`, `npm run typecheck` | ESLint, TypeScript |
| `node scripts/make-icons.mjs` | Redraws the app icons and the iOS launch images (`public/splash/`, sizes in `src/lib/startup-images.json`) |

## Deploy

One Docker container:

```powershell
Copy-Item .env.example .env   # set CHURCHTOOLS_URL and SESSION_SECRET
docker compose up -d --build
```

For a server behind Traefik use the compose file in `deploy/docker-compose.yml`; it reads the app's public name from `APP_DOMAIN` in `.env`. The step-by-step guide for a particular server (build and copy the image, DNS, `.env`, backups, redeploying and troubleshooting) names that server's address and login, so it is kept out of the repository: `README.Production.md` is git-ignored.

Anywhere else, run it behind a reverse proxy with HTTPS (required for the service worker and wake lock on phones). The track store lives in the named volume `data`; back it up like any database file. `docker compose -f docker-compose.mock.yml up --build` runs the whole thing against the fake ChurchTools.

## Releases

Every push runs the checks (`.github/workflows/ci.yml`: types, lint, tests, build). A tag `v<version>` makes a release (`release.yml`): the same checks, then the Docker image, then the release page.

- **Docker image** (linux/amd64): `ghcr.io/markusfriesen/clicktrack` with the tags `1.0.0`, `1.0` and `latest`, under *Packages* of the GitHub account.
- **The same image as a file**: `clicktrack-1.0.0-linux-amd64.tar.gz` for `docker load`, and `SHA256SUMS.txt`, under *Releases*.

**Publish a version.** The tag must name the version in `package.json`:

```bash
npm version 1.1.0 --no-git-tag-version      # package.json and package-lock.json
git commit -am "Version 1.1.0" && git push  # wait for the green check under "Actions"
git tag -a v1.1.0 -m "Version 1.1.0" && git push origin v1.1.0
```

A version such as `1.1.0-rc.1` becomes a pre-release and does not move `latest`.

**On the server** (in the folder with `docker-compose.yml`; the compose file expects the name `clicktrack:latest`):

```bash
docker login ghcr.io -u <GitHub user>       # once, while the package is private; token (classic) with read:packages
docker pull ghcr.io/markusfriesen/clicktrack:1.0.0
docker tag ghcr.io/markusfriesen/clicktrack:1.0.0 clicktrack:latest
docker-compose rm -sf && docker-compose up -d
```

GitHub makes a new package private. *Packages* → `clicktrack` → *Package settings* → *Change visibility* makes it public, which cannot be undone. Without access to ghcr.io, copy the `.tar.gz` to the server and use `docker load -i`.

**Songs Hub**, the program for the computer at church, contains this app in hub mode. Its installers come from EventSong's repository, which takes the tag of this one that is named in its `hub/clicktrack.version`. So publish here first, then there.

## On stage

- Open the service once at home (or in the church Wi-Fi) so it is saved on the phone. "On device" marks saved services; at the end of the setlist, "Ready for flight mode" confirms that the app, its voices and this service are all stored.
- Add the app to the home screen (see below); it then opens full-screen and works in flight mode.
- The screen stays on while a song plays. On iPhone the click plays even with the silent switch on (Safari 16.4+).
- If the phone takes the sound away while a song plays (another app plays audio, a call, switching apps on an iPhone), the click stops and a notice says "Ton unterbrochen"; Play starts it again with a fresh audio output. If the phone will not start the sound at all, the notice says "Kein Ton": tap Play again, and if that does not help, close the app completely and reopen it. Best avoided on stage: flight mode and Do Not Disturb, and no other app playing sound.
- Plug in USB-C audio (an interface or the in-ear transmitter) before pressing Play. On iPhone every Play sets the sound up anew for the output in use; if the click turns scratchy because something was plugged in while it was running, Stop and Play clears it.
- Keyboard (laptop or a Bluetooth page turner that sends keys): Space play/stop, ← → previous/next song, 1–9 jump to a part on the strip, E or 0 endless click on/off. With the beamer: Page Up / Page Down slide back/on, B black.

## Install on a phone / offline

The app must be served over **HTTPS** for this (a service worker only runs in a secure context; `localhost` is the one exception, for development). A phone that opens the app over plain `http://` gets no offline copy and cannot install it.

- **iPhone / iPad (Safari):** open the app, tap Share, then "Add to Home Screen". The services screen shows this hint in Safari until it is installed or dismissed ("Not now" hides it for 30 days). iOS has no install prompt.
- **Android (Chrome, Edge, Samsung Internet):** tap "Install" in the hint on the services screen, or use the browser menu → "Install app" / "Add to Home screen".
- Installed, the app opens full-screen with its own launch screen (oak with the hymn-board mark), and tapping the icon again brings the running app forward instead of reloading it.

**What is stored on the device**

- The whole app: page, scripts, styles, every font weight, icons, the manifest and every voice file. The service worker downloads the complete list (generated at build time by `scripts/build-sw.mjs`) when it installs; if any file fails, the install fails and the previous version stays in charge, so a half-stored app never takes over.
- Every service opened while online, with its songs and tracks (IndexedDB), kept until 45 days after the service. Offline, the list shows the saved services of the last 7 days and all upcoming ones; your voice recordings and settings. When the first service is saved the app asks the browser to keep this data even when storage runs low (`navigator.storage.persist()`; browsers may refuse silently).
- Nothing from `/api` is cached by the service worker, and signing out deletes the saved services.

Opening the app never waits for the network: the page comes from the stored copy, and the saved services are listed at once. On Wi-Fi that is "connected, no internet" the app gives up its server check after 8 s and switches to offline mode.

**How updates arrive**

Each build gets its own cache, named after a hash of all its files. The phone looks for a new version when the app opens and whenever it comes back to the front (at most every 10 minutes); the new version downloads completely in the background and then waits. It takes over at the next launch, or when you tap "Update now" on the services screen. It never takes over while the stage or free play is open, so a running click is never interrupted. The old version's cache is deleted only after the new one is complete.

## Project structure

**Rules.** `npm run lint` checks them; `npm run format` formats `src/` and `scripts/`.

- At most 300 lines per file and 120 characters per line.
- One component per file. `Icons.tsx` is the exception: a set of one-line drawings.
- Imports go one way: `lib` ← `shared` ← `settings` ← screens ← `app`. A screen never imports another screen; what two of them need moves to `shared` or `lib`. No import cycles.
- State and effects of a screen live in its hooks; the components mostly draw.

```text
src/
  app/                      layout, page (single client app), manifest, api/* route handlers
    display/                the window on the projector
    api/auth/*              sign-in, 2FA, sign-out, me (from EventSong)
    api/events/[id]/setlist agenda songs joined with tracks (saved, ChurchTools tempo only, or none)
    api/songs/[songId]/[arrangementId]   song detail for the editor; PUT saves, DELETE resets, POST restore undoes it
    api/backup/*            all saved clicktracks: list, zip download, restore; who may use it
    api/eventsong/cue/[eventId]          page cues on their way to EventSong
    api/eventsong/setlist/[eventId]      the setlist for EventSong's server, which takes it to the computer at church
    api/hub/*               hub mode: taking over a service, the pairing code for EventSong
    globals.css, styles/    the stylesheet, one file per part of the app (the order in globals.css matters)
  components/
    app/                    App, Router (screens by address), session and setlist state
    events/ login/ stage/ display/   one folder per screen: its components and its hooks (use*.ts)
    editor/ recorder/ free-play/
    backup/                 every song with a clicktrack, download and restore of the backup
    settings/               the groups of the menus (used by more than one screen)
    shared/                 parts used by more than one screen: Transport, BeatPlates, Sheet, Icons, ...
  lib/
    routes.ts               the screens and their addresses
    tour-steps.ts           the steps of the guided tour
    page-cue.ts             page cues for EventSong: the message, what comes next, and the plan after it
    page-cue-tracker.ts     page cues: when to send one (used by components/stage/usePageCues.ts)
    page-cue-check.ts       page cues: the check before one leaves the browser or this server
    page-cue-queue.ts       page cues: in order, and a stop until it has arrived
    page-cue-config.ts      page cues: times and limits (part of app-config.ts)
    beamer/                 the words on the projector: slides, their times, messages between the windows
    track/                  track model, meters, section tempos, validation (import from "@/lib/track")
    audio/engine.ts         what the screens talk to: start, stop, jumps, cues, live tempo
    audio/scheduler.ts      what sounds on which tick: count-in, sections, tempo changes, cues
    audio/audio-output.ts   getting and keeping the phone's sound (recover.ts: the steps)
    audio/voices.ts         built-in voice and own recordings
    generate/               lyrics (.sng / text) parsing, transcript parsing, alignment, bar counts (+ tests)
    server/hub/             hub mode: who asks, joining, the services handed over
    client/                 API client, IndexedDB, offline copies, player hooks (wake lock)
    server/                 config, session, ChurchTools client, songs/setlist, SQLite store,
                            backup-zip.ts (the backup file), store-backup.ts (reads and restores the store),
                            page-cue.ts (limits page cues and forwards them),
                            handed-login.ts (a ChurchTools session sent by EventSong's server)
    messages/en, de         interface text
public/sw.js                service worker, generated by `npm run build` from scripts/sw.src.js (scripts/build-sw.mjs)
public/splash/              iOS launch images (scripts/make-icons.mjs)
public/voices/count/        count-in numbers 1-8 recorded by the team (+ manifest.json with beat offsets)
public/voices/sections/     section names recorded by the team (+ manifest.json with beat offsets)
public/voices/nova/         generated voice "Nova", the fallback for a word missing above
scripts/                    mock ChurchTools, icon drawing, split-countdown + count-dsp (recording -> words),
                            count-compare (before/after listening page, not shipped)
prototype/                  the original single-file prototype (reference)
```
