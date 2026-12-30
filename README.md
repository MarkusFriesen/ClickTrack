<p align="center">
  <img src="public/icon-512.png" alt="ClickTrack app icon" width="120" height="120">
</p>

<h1 align="center">ClickTrack for ChurchTools</h1>

<p align="center">
  <strong>A click with count-in and spoken cues for every song of the service, straight from <a href="https://church.tools">ChurchTools</a>, for the whole worship band.</strong>
</p>

<p align="center">
  <a href="https://github.com/MarkusFriesen/ClickTrack/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/MarkusFriesen/ClickTrack/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-1c1712?logo=react&logoColor=white">
  <img alt="Docker: one container" src="https://img.shields.io/badge/Docker-one_container-1c1712?logo=docker&logoColor=white">
  <img alt="Installable PWA" src="https://img.shields.io/badge/PWA-installable-b5651d">
  <img alt="Login with ChurchTools" src="https://img.shields.io/badge/login-ChurchTools_account-b5651d">
</p>

<p align="center">
  <a href="#-what-it-does">What it does</a> ·
  <a href="#-try-it-in-one-minute">Try it</a> ·
  <a href="#-run-it-for-your-church">Run it</a> ·
  <a href="#-documentation">Docs</a>
</p>

---

A self-hosted web app that puts itself in front of your church's ChurchTools instance. The Music
Director opens the next service on a phone and gets exactly the songs on its agenda, in order, each with its
tempo, a spoken count-in and spoken cues for the sections. Everyone logs in with their own ChurchTools
account, so the app stores **no passwords and no API keys**.

A track is data, not audio: tempo, time signature and the sections with their length in bars. The browser
makes the click from that while it plays, so nobody needs an audio file for each song.

## ✨ What it does

### 🥁 On stage: the click for the service

The heart of the app, and the start page once it is installed on a phone.

- **The service's songs, in order.** Pick an event and tap a song. A song tapped while another one plays
  starts at the end of the bar.
- **Any meter.** 2/4, 3/4, 4/4, 5/4, 6/8, 9/8 and 12/8, with 8th notes, accents and muted beats set for
  each song.
- **Count-in and spoken cues.** One or two bars of count-in, and the name of the next section spoken in
  time ("Chorus", one bar before the chorus). Jump to another section while playing.
- **Endless click and free play.** The click goes on without an end during a prayer, or runs without a
  song.
- **Works offline.** Installable as an app (PWA); the app, its voices and the opened services stay on the
  device for the rehearsal room without Wi-Fi.

A song without a track plays as a plain click with the tempo and meter that ChurchTools has for it.
Sections appear only when somebody adds them.

### ✏️ Make tracks

Set the sections by hand, or let the editor propose them from the lyrics and a pasted YouTube transcript.
Every bar count says whether it was measured, inferred or guessed. Users with edit rights in ChurchTools may
change tracks.

### 💾 Backup

One page lists every song that has a track and downloads them all as one zip file. Restoring compares the file
with what is saved first, then brings back what is missing, or also replaces what differs. For ChurchTools
administrators and people who may edit all songs; the [guide](docs/guide.md#backup-and-restore) has the details.

### 🧭 A short tour instead of a manual

Each screen shows what it can do the first time it is opened, in English or German. Skip it, or start it again
at any time.

### 🎙️ Your own voice

The count-in numbers and section names come with a recorded voice. Replace it with your own recordings; the [guide](docs/guide.md#your-own-voice) shows how.

### 📄 Song sheets follow the click

Connected to [EventSong](https://github.com/MarkusFriesen/EventSong), the chord sheets on the
band's devices scroll to the next verse or chorus by themselves, a second before it starts.

### 📽️ Words on a projector

On a computer with a second screen, the app shows the text of the section being sung.

### 📡 Offline hub: no internet at church

A Windows or Mac computer at church runs ClickTrack and EventSong without internet. The Music Director's
phone plays the click from there, and the sheets and the slides in FreeShow follow. **Songs Hub** installs
both on that computer; "Download for offline" there saves the chord sheets and the click tracks of a service in
one go. Its installers come with the
[releases of EventSong](https://github.com/MarkusFriesen/EventSong/releases), and
the folder `architecture` in [its repository](https://github.com/MarkusFriesen/EventSong)
shows in one drawing how server, computer and phones work together.

### 🌍 English and German

The app speaks the language of your browser and can be switched in the settings.

### 🔐 Your login, nothing stored

- Each user logs in with their own ChurchTools account, including two-factor authentication.
- The password is never stored or logged. The session lives in an encrypted cookie.
- The browser only talks to this app; the server talks to ChurchTools.

## 🚀 Try it in one minute

A built-in mock ChurchTools server comes with events, agendas and songs, so you don't need a real instance.

```bash
docker compose -f docker-compose.mock.yml up --build
```

Open <http://localhost:3000> and log in with `demo` / `demo`.

## 🏠 Run it for your church

```bash
cp .env.example .env      # set CHURCHTOOLS_URL and SESSION_SECRET
docker compose up -d --build
```

Or take the published image, `ghcr.io/markusfriesen/clicktrack`, from a
[release](https://github.com/MarkusFriesen/ClickTrack/releases). One container; the only data is the track
store (a Docker volume), so keep that volume. Put it behind your HTTPS reverse proxy: phones need https to
store the app and to keep the screen on.

## 📚 Documentation

| | |
|---|---|
| [Guide](docs/guide.md) | Using it on stage, installing it on a phone, making tracks, backup, own voices, page turning, church computer, projector |
| [Configuration](docs/guide.md#configuration) | All environment variables |
| [Releases](docs/guide.md#releases) | How a version is published, and how the server gets it |
| [Design](DESIGN.md) and [product notes](PRODUCT.md) | The design system, and whom the app is for |

**Built with** Next.js (App Router) · React · Web Audio · SQLite. The UI is in English and German; code and
docs are in English.

**Licence.** No licence has been chosen for this repository yet. Until there is one, the usual copyright
applies: the code can be read here, but there is no general permission to use, change or distribute it. The
fallback voice in `public/voices/nova` was made with Kokoro TTS (`af_nova`, Apache 2.0).

---

<p align="center">
  <img src="public/icon-192.png" alt="" width="40" height="40"><br>
  <sub>Made for worship bands that plan their services in ChurchTools.</sub>
</p>
