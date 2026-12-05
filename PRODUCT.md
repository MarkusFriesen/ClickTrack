# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (installable PWA, used mainly on phones)

## Stack

Next.js (App Router) with server route handlers, the same approach as `EventSongDownloaderJs`: the browser talks only to this app, the server talks to ChurchTools with the user's own session kept in an encrypted iron-session cookie. Track data lives in a small SQLite database (Node's built-in `node:sqlite`) in a Docker volume. One Docker container. The client is an offline-capable PWA (service worker + IndexedDB).

## Users

- **Primary: musicians of a church worship team** (drummer, band leader, singers with in-ear monitors) who play along to a click track with spoken cues during rehearsal and during the Sunday service. They use a phone on a music stand or the floor, often with one hand, under stage light, and need to start a song and move to the next one in seconds.
- **Secondary: whoever prepares the setlist** (often the same band leader) who creates or corrects a song's track before the week's rehearsal: tempo, meter and the section list with bar counts.

## Product Purpose

Plays a click track with spoken count-in and spoken section cues for every song of a ChurchTools event, without buying or storing an audio file per song. A track is data (tempo, time signature, ordered sections with bar counts), generated live in the browser from synthesized clicks and short recorded words.

Success: the band opens Sunday's event once at home, and during the service every song starts, cues and ends correctly with the network off; moving to the next song takes one tap.

## Positioning

The click track is derived from data the church already has (ChurchTools songs, arrangements, chord charts, a reference recording), not from a purchased multitrack. The same small voice set (count-in numbers and section names) serves every song and can be replaced by the team's own voice.

## Operating Context

- ChurchTools is the source of truth for events, agendas and songs. An event's agenda gives the setlist in order; each agenda song names a song and its planned arrangement.
- Tracks are stored in this app's SQLite store, keyed by ChurchTools song and arrangement. When a song has no track yet, it gets only BPM and beat (meter) from the ChurchTools arrangement fields and plays as a plain click. Sections are never generated on their own: only by the user pressing the generate button in the editor (lyrics required, transcript optional), by recording, or by hand.
- Automatic generation: section order and lines from the lyrics structure; bar counts from a pasted YouTube transcript ("Show transcript", with timestamps) matched against the lyrics and converted to bars at the song's tempo; a transcript in another language is placed by timing, breaks and repeated choruses instead, marked inferred. Limits: needs a steady tempo, instrumental parts carry no words, loud passages give unreliable captions, singers often start a pickup before the bar line. The user always corrects bar counts by hand. Audio is never downloaded from YouTube.
- Use on stage: offline, screen kept awake, large touch targets, dark surroundings.

## Capabilities and Constraints

- Playback engine as in `prototype/index.html`: Web Audio look-ahead scheduler on an 8th-note grid; accent / beat / subdivision clicks; meters 2/4, 3/4, 4/4, 5/4, 6/8, 9/8, 12/8 (x/4 tempos count quarters, x/8 tempos count 8th notes like the team's metronome apps); spoken count-in off / 1 bar / 2 bars, settable per song (starting with the last number: "4 2 3 4", with 2 bars "4 2 3 4 | 1 2 3 4"); x/8 meters click every 8th evenly with the accent on 1; section cue spoken on beat 1 of the bar before the section (verse number on beat 2; was two bars until the team chose one), none for the first section; stops after the last bar; tap a section to jump (cue next bar, jump one bar later) or, when stopped, to set the start point; free play mode with manual cues.
- Voice: the team's own recordings of the 18 words (count-in numbers and section names, cut from two recordings by `scripts/split-countdown.mjs`), with the Kokoro "Nova" voice (Apache 2.0) as the fallback for a missing word; replaceable word by word per device with recordings loaded as files (matched by file name, leading silence skipped). No in-page recorder.
- Sign-in: each user signs in with their own ChurchTools account (incl. 2FA); no credentials stored or logged; never put credentials or tokens in the repo.
- Interface languages: English (base) and German, via i18n. Song titles are mostly German. Spoken cue words are whatever the voice set contains (English for Nova).
- Undecided: where the app is hosted (likely next to the downloader at the church's server).

## Evidence on Hand

- `prototype/index.html` + `prototype/voices.js` / `prototype/voices/nova/*.wav`: working engine and voice set, confirmed by ear.
- One real track: "Shepherd" (CityAlight), 75 BPM in dotted quarters = 225 in 8th notes, 6/8, Intro 12, Verse 1 24, Pre-Chorus 6, Chorus 24, Verse 2 12, Pre-Chorus 6, Chorus 24, Bridge 24, Chorus 24, Tag 12 (168 bars). Chart: `reference/shepherd-chords.pdf`.
- `reference/tempo-app-screenshot.jpg`: metronome app the user likes as a starting direction (not to be copied).

## Product Principles

1. Stage first: during a service, playing, cueing and going to the next song beat everything else; nothing there needs the network or a second tap.
2. Timing is sacred: audio is scheduled ahead on the audio clock; UI work never disturbs it.
3. Honest automation: generate what the data supports, show what was guessed, and make hand correction the normal path, not an error path.
4. ChurchTools stays the source of truth for songs and events; this app adds only the track data.
5. No stored credentials, ever.

## Accessibility & Inclusion

Large touch targets (stage use with one hand), high contrast in a dark room, readable at arm's length; beat display must not rely on colour alone; respect reduced motion.
