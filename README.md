# ClickTrack

A click-track player for a church worship team. Sign in with ChurchTools, open a service, and every song of its agenda plays as a click track with a spoken count-in and spoken section cues ("Chorus" one bar before the chorus). Works offline on a phone once the service was opened, so it can run on stage with the network off.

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

- **Sign-in** is the approach of `EventSongDownloaderJs`: the browser only talks to this app; the server signs in to ChurchTools with the user's own credentials (2FA supported) and keeps only the ChurchTools session cookie inside an encrypted, httpOnly cookie. No password or token is stored or logged, nothing is in the repo.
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

Everyone who signs in can play and see the tracks of the services they see in ChurchTools. Creating, recording, changing, deleting and restoring a track needs the right to upload files for the song: *edit songcategory* for the song's category in ChurchTools (`GET /api/permissions/global`), the same right EventSongDownloaderJs asks for. The server checks it on every change (`src/lib/server/access.ts`); without it the app hides the editor and the recorder. 8th notes, click pattern and count-in of a song stay open to everyone, because they are set while playing.

A deleted track is kept for 14 days (`server.trackStore.deletedKeptDays` in `app-config.ts`), then its backup is removed. Right after deleting, a notice offers "Undo" for 15 seconds. Later, `POST /api/songs/<song>/<arrangement>/restore` still brings it back, unless a new track was saved. Versions overwritten by saving stay in the table `tracks_history`.

## Backup and restore

Services → "Clicktracks and backup" (`#/backup`) lists every song that has a saved clicktrack, with its title and arrangement from ChurchTools, and downloads or restores the backup. Choosing a song opens its track editor, as from a service; "Back" returns to the list. Songs that ChurchTools no longer has, or that you may not edit there, cannot be opened.

- **Who**: ChurchTools administrators (`churchcore` → *administer settings*) and people who have *edit songcategory* for every song category they see. ChurchTools has no single right for managing songs. The server checks this on every request (`requireBackupRight` in `src/lib/server/access.ts`); everyone else does not see the link.
- **What is in it**: `clicktrack-backup-<date>.zip` holds one readable JSON file per clicktrack (tempo, meter, sections with their lyrics, who saved it and when), the 8th notes, click pattern and count-in of the songs (`song-options.json`), and `backup.json` with the date and the counts. Not in it: overwritten and deleted versions, and what is kept on the phones (settings, own voice recordings). It contains names and lyrics, so keep it private, and not on the ClickTrack server.
- **Restore**: pick the zip. The page first compares it with what is saved and shows how many clicktracks are missing, different and the same; nothing is changed yet. Then bring back only the missing ones, or also replace the different ones. Clicktracks that are not in the backup are never touched. A replaced clicktrack is kept in `tracks_history`, replaced playback settings are not. A restore is written completely or not at all; damaged files in the zip are counted and left out.
- **After losing the server**: set ClickTrack up again with the same ChurchTools, sign in, open the page and restore. Clicktracks belong to ChurchTools song and arrangement ids, so a backup only fits the ChurchTools it was made with. Phones get the restored clicktracks the next time they open a service online.

The backup is made by hand; nothing is saved automatically. For a full copy of the database including the history, back up the data volume (see [Deploy](#deploy)).

## The guided tour

The screens carry no explanations; the tour gives them. The first time someone opens a screen, its features are pointed out one by one (two to eight steps). "Skip tour" ends it on all screens. The question mark on the services screen and "Tour" (German: "Rundgang") in the menus of the stage and of free play start it again.

- What someone has seen is kept per person and device (`src/lib/client/tour.ts`). Raise the number in its `KEY` to show the tour to everyone again.
- The steps are in `src/lib/tour-steps.ts`, the texts in `src/lib/messages/{en,de}/tour.ts`. A step points at a `data-tour="…"` mark; one whose mark is not on screen is left out. A test checks that every mark exists.
- Play can be pressed during any step; that ends the tour.
- [driver.js](https://driverjs.com) (MIT, no dependencies) draws it. It is loaded when a tour starts and saved with the app, so it works offline.

## Turning pages in EventSong

EventSong (EventSongDownloaderJs) shows the chord sheets of the same ChurchTools event. While a song with sections plays here, the devices that have the event open there with "Sync pages" on scroll so that the section about to start is on screen, one second before its first click. A section that is visible already does not move the sheet.

- **Set up**: `EVENTSONG_URL` and `EVENTSONG_CUE_SECRET` here, `CLICKTRACK_CUE_SECRET` with the same value there. Both apps must use the same ChurchTools. The secret goes along with every cue: use `https://`, or the internal Docker network when both run on one server; plain `http://` to anywhere else is refused.
- **Switch on**: stage menu → "Turn pages in EventSong" (German: "Seiten in EventSong blättern"). It is off by default, kept per person and device, and only shown when the server is set up. Switch it on for one device only. If two people have it on, the one who pressed Play first leads until their click stops or is silent for 30 s; of one person's devices, the last one that pressed Play leads.
- **How**: the stage works out from the frames it has heard which section comes next and in how many milliseconds (`src/lib/page-cue.ts`), and when to say so (`page-cue-tracker.ts`): at the start, when a section begins, one bar before the next one, after a tap on a section, when the tempo changes, and at least every 10 seconds, for devices that join or have missed something. It goes to `POST /api/eventsong/cue/<event>` on this server, which checks the person and the event, adds who it is, and passes it on to EventSong. The format is described in EventSong's `DOCUMENTATION.md` ("Format of a cue"). Nothing waits for it, and the audio does not know about it.
- **Protection**: this server takes 10 cues a second per person (20 at once, then `429`) and has at most 8 on their way to EventSong (then `503`); the app itself sends about four a second at most. EventSong lets one person lead per event, limits how often songs are opened, and drops the rest. Everybody who can open the event in ChurchTools may lead, though; EventSong does not know who is meant to.
- **Limits**: ClickTrack must stay in the foreground, with the screen on (it keeps it on while playing). In the background the click may go on, but no cues are sent, because the page draws no frames then. Both servers must be reachable; without network the click plays on and EventSong stays where it is. A song without sections only opens in EventSong. In the endless click nothing is known to come next. Free play sends nothing. When the section names do not match the chord sheet, EventSong says so on its devices; this app does not hear of it.

## Configuration

| Variable | Required | Default | Description |
|---|---|---|---|
| `CHURCHTOOLS_URL` | yes | – | Base URL of the ChurchTools instance, no trailing slash |
| `SESSION_SECRET` | yes | – | At least 32 characters; encrypts the session cookie |
| `COOKIE_SECURE` | no | `true` | Set `false` only for plain-http local testing |
| `SESSION_TTL_DAYS` | no | `30` | Sign-in lifetime with "Stay signed in" |
| `SESSION_TTL_HOURS_SHORT` | no | `12` | Sign-in lifetime without it |
| `CHURCH_NAME` | no | from ChurchTools | Church name next to the ChurchTools mark on the sign-in screen (same variable as EventSongDownloaderJs). Default: `siteName` from `<CHURCHTOOLS_URL>/api/info` |
| `CHURCH_BRANDING` | no | `on` | `off` hides the church name and its ChurchTools mark on the sign-in screen; ChurchTools is then not asked for the name |
| `EVENTSONG_URL` | no | – | Address of EventSong as this server reaches it, for [turning its pages](#turning-pages-in-eventsong): `https://…`, or `http://` for localhost, a private address or a name in the Docker network. Only together with the next one |
| `EVENTSONG_CUE_SECRET` | no | – | At least 32 characters, the same value as `CLICKTRACK_CUE_SECRET` in EventSong |
| `DATA_DIR` | no | `./data` (Docker: `/data`) | Folder of the SQLite track store |
| `PORT` | no | `3000` | Port inside the container; docker compose publishes the same port and the health check uses it |

## Settings

Settings live in two places:

- **Environment variables** (the table above, read in `src/lib/server/config.ts`): everything that differs per deployment, such as the ChurchTools address, secrets, ports and folders. Change them without rebuilding.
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

One Docker container, like the downloader app:

```powershell
Copy-Item .env.example .env   # set CHURCHTOOLS_URL and SESSION_SECRET
docker compose up -d --build
```

For a server behind Traefik use the compose file in `deploy/docker-compose.yml`; it reads the app's public name from `APP_DOMAIN` in `.env`. The step-by-step guide for a particular server (build and copy the image, DNS, `.env`, backups, redeploying and troubleshooting) names that server's address and login, so it is kept out of the repository: `README.Production.md` is git-ignored.

Anywhere else, run it behind a reverse proxy with HTTPS (required for the service worker and wake lock on phones). The track store lives in the named volume `data`; back it up like any database file. `docker compose -f docker-compose.mock.yml up --build` runs the whole thing against the fake ChurchTools.

## On stage

- Open the service once at home (or in the church Wi-Fi) so it is saved on the phone. "On device" marks saved services; at the end of the setlist, "Ready for flight mode" confirms that the app, its voices and this service are all stored.
- Add the app to the home screen (see below); it then opens full-screen and works in flight mode.
- The screen stays on while a song plays. On iPhone the click plays even with the silent switch on (Safari 16.4+).
- If the phone takes the sound away while a song plays (another app plays audio, a call, switching apps on an iPhone), the click stops and a notice says "Ton unterbrochen"; Play starts it again with a fresh audio output. If the phone will not start the sound at all, the notice says "Kein Ton": tap Play again, and if that does not help, close the app completely and reopen it. Best avoided on stage: flight mode and Do Not Disturb, and no other app playing sound.
- Plug in USB-C audio (an interface or the in-ear transmitter) before pressing Play. On iPhone every Play sets the sound up anew for the output in use; if the click turns scratchy because something was plugged in while it was running, Stop and Play clears it.
- Keyboard (laptop or a Bluetooth page turner that sends keys): Space play/stop, ← → previous/next song, 1–9 jump to a part on the strip, E or 0 endless click on/off.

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
    api/auth/*              sign-in, 2FA, sign-out, me (from EventSongDownloaderJs)
    api/events/[id]/setlist agenda songs joined with tracks (saved, ChurchTools tempo only, or none)
    api/songs/[songId]/[arrangementId]   song detail for the editor; PUT saves, DELETE resets, POST restore undoes it
    api/backup/*            all saved clicktracks: list, zip download, restore; who may use it
    api/eventsong/cue/[eventId]          page cues on their way to EventSong
    globals.css, styles/    the stylesheet, one file per part of the app (the order in globals.css matters)
  components/
    app/                    App, Router (screens by address), session and setlist state
    events/ login/ stage/   one folder per screen: its components and its hooks (use*.ts)
    editor/ recorder/ free-play/
    backup/                 every song with a clicktrack, download and restore of the backup
    settings/               the groups of the menus (used by more than one screen)
    shared/                 parts used by more than one screen: Transport, BeatPlates, Sheet, Icons, ...
  lib/
    routes.ts               the screens and their addresses
    tour-steps.ts           the steps of the guided tour
    page-cue.ts             page cues for EventSong: the message, what comes next and in how long
    page-cue-tracker.ts     page cues: when to send one (used by components/stage/usePageCues.ts)
    track/                  track model, meters, section tempos, validation (import from "@/lib/track")
    audio/engine.ts         what the screens talk to: start, stop, jumps, cues, live tempo
    audio/scheduler.ts      what sounds on which tick: count-in, sections, tempo changes, cues
    audio/audio-output.ts   getting and keeping the phone's sound (recover.ts: the steps)
    audio/voices.ts         built-in voice and own recordings
    generate/               lyrics (.sng / text) parsing, transcript parsing, alignment, bar counts (+ tests)
    client/                 API client, IndexedDB, offline copies, player hooks (wake lock)
    server/                 config, session, ChurchTools client, songs/setlist, SQLite store,
                            backup-zip.ts (the backup file), store-backup.ts (reads and restores the store),
                            page-cue.ts (checks, limits and forwards page cues)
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
