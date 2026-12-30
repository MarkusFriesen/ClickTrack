<p align="center"><img src="public/icon-192.png" alt="" width="96" height="96"></p>

# ClickTrack

[![CI](https://github.com/MarkusFriesen/ClickTrack/actions/workflows/ci.yml/badge.svg)](https://github.com/MarkusFriesen/ClickTrack/actions/workflows/ci.yml)

ClickTrack plays a click track for worship bands whose church plans its services in [ChurchTools](https://church.tools). Open a service, and every song of its agenda is ready with its tempo, a spoken count-in and spoken cues for the sections ("Chorus", one bar before the chorus). It runs in the browser of a phone, and services that were opened once also play without internet.

A track is data, not audio: tempo, time signature and the sections with their length in bars. The browser makes the click from that while it plays, so nobody needs an audio file for each song.

## Features

- **Set list from ChurchTools**: the songs of the agenda in their order. A song tapped while another one plays starts at the end of the bar.
- **Click**: 2/4, 3/4, 4/4, 5/4, 6/8, 9/8 and 12/8, with 8th notes, accents and muted beats set for each song.
- **Count-in and cues**: one or two bars of count-in, section names spoken in time, jumps to another section while playing. The voice can be replaced by your own recordings.
- **Endless click and free play**: the click goes on without an end during a prayer, or runs without a song.
- **Track editor**: sections by hand, or proposed from the lyrics and a pasted YouTube transcript. Every bar count says whether it was measured, inferred or guessed.
- **Offline**: installable as an app. The app, its voices and the opened services are stored on the device.
- **Song sheets follow the click**: the pages turn in [EventSong](#with-eventsong-and-the-church-computer) on the devices of the band.
- **Words on a projector**: on a computer with a second screen, the text of the section being sung.
- **ChurchTools accounts**: people sign in with their own account, also with two factors. The app stores no passwords.
- **English and German**.

A song without a track plays as a plain click with the tempo and meter that ChurchTools has for it. Sections appear only when somebody adds them.

## Quick start

### With Docker

You need the address of your ChurchTools and a random secret. The image is published with each [release](https://github.com/MarkusFriesen/ClickTrack/releases):

```bash
docker run -d --name clicktrack -p 3000:3000 -v clicktrack_data:/data \
  -e CHURCHTOOLS_URL=https://example.church.tools \
  -e SESSION_SECRET="$(openssl rand -hex 32)" \
  -e COOKIE_SECURE=false \
  ghcr.io/markusfriesen/clicktrack:latest
```

Open <http://localhost:3000>. `COOKIE_SECURE=false` is only for this test over plain http. For real use, put the app behind a reverse proxy with https, without that setting; phones need https to store the app and to keep the screen on. [deploy/docker-compose.yml](deploy/docker-compose.yml) is an example for Traefik. Keep the volume: it holds the tracks. A new `SESSION_SECRET` signs everybody out.

### Try it without ChurchTools

```bash
docker compose -f docker-compose.mock.yml up --build
```

This starts the app with a fake ChurchTools. Sign in at <http://localhost:3000> with `demo` / `demo`.

### Development

Needs Node.js 24.

```bash
npm install
npm run mock            # terminal 1: fake ChurchTools on http://localhost:4000
npm run dev             # terminal 2: the app on http://localhost:3000
```

The app needs a `.env.local` with three lines; [the guide](docs/guide.md#run-locally-with-the-fake-churchtools) has a command that writes it. Before a pull request: `npm run typecheck`, `npm run lint` and `npm test`.

## Configuration

Environment variables; [.env.example](.env.example) explains each one.

| Variable | Required | Default | Description |
|---|---|---|---|
| `CHURCHTOOLS_URL` | yes, except in hub mode | – | Base URL of the ChurchTools instance, no trailing slash |
| `SESSION_SECRET` | yes | – | At least 32 characters; encrypts the session cookie |
| `COOKIE_SECURE` | no | `true` | Set `false` only for plain-http local testing |
| `SESSION_TTL_DAYS` | no | `30` | Sign-in lifetime with "Stay signed in" |
| `SESSION_TTL_HOURS_SHORT` | no | `12` | Sign-in lifetime without it |
| `CHURCH_NAME` | no | from ChurchTools | Church name next to the ChurchTools mark on the sign-in screen (same variable as EventSong). Default: `siteName` from `<CHURCHTOOLS_URL>/api/info` |
| `CHURCH_BRANDING` | no | `on` | `off` hides the church name and its ChurchTools mark on the sign-in screen; ChurchTools is then not asked for the name |
| `EVENTSONG_URL` | no | – | Address of EventSong as this server reaches it, for [turning its pages](docs/guide.md#turning-pages-in-eventsong): `https://…`, or `http://` for localhost, a private address or a name in the Docker network. Only together with the next one |
| `EVENTSONG_CUE_SECRET` | no | – | At least 32 characters, the same value as `CLICKTRACK_CUE_SECRET` in EventSong |
| `HUB_MODE` | no | – | `offline`: [hub mode](docs/guide.md#the-drummers-phone-without-internet), without ChurchTools and over plain http. `CHURCHTOOLS_URL` is then not needed |
| `HUB_HANDOVER_ORIGINS` | no | – | Hub mode: origins of the online ClickTrack that may hand services over, separated by commas |
| `HUB_PAIRING_CODE` | no | random | Hub mode: fixed code with which phones join, 6 to 32 letters and digits |
| `HUB_DATA_DIR` | no | `<DATA_DIR>/hub` | Hub mode: folder of the services handed over, one file per event |
| `DATA_DIR` | no | `./data` (Docker: `/data`) | Folder of the SQLite track store |
| `PORT` | no | `3000` | Port inside the container; docker compose publishes the same port and the health check uses it |

## With EventSong and the church computer

[EventSong](https://github.com/MarkusFriesen/ChurchToolsExtentions) shows the chord sheets of the same service. When both apps are connected, ClickTrack tells EventSong which section comes next, and the sheets scroll there one second before it starts.

In a church without internet, both apps run on a computer in the Wi-Fi. The drummer's phone plays the click from there, and the sheets and the slides in FreeShow follow. The program *Songs Hub* installs both on that computer; its installers come with the [releases of EventSong](https://github.com/MarkusFriesen/ChurchToolsExtentions/releases). The folder `architecture` in [its repository](https://github.com/MarkusFriesen/ChurchToolsExtentions) shows in one drawing how server, computer and phones work together.

## Documentation

| | |
|---|---|
| [Guide](docs/guide.md) | Using it on stage, installing it on a phone, making tracks, own voices, page turning, church computer, projector |
| [DESIGN.md](DESIGN.md), [PRODUCT.md](PRODUCT.md) | Design system, and whom the app is for |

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

## Project structure

```text
src/app/          pages and API routes (Next.js App Router)
src/components/   the interface, one folder per screen
src/lib/          tracks, audio engine, track generation, server and client code, texts (en, de)
public/voices/    recorded count-in numbers and section names
scripts/          fake ChurchTools, service worker build, tools for icons and recordings
deploy/           compose file for a server with Traefik
prototype/        the first version, a single HTML file
```

The rules for the code are in the [guide](docs/guide.md#project-structure).

## Licence

No licence has been chosen for this repository yet. Until there is one, the usual copyright applies: the code can be read here, but there is no general permission to use, change or distribute it.

The fallback voice in `public/voices/nova` was made with Kokoro TTS (`af_nova`, Apache 2.0).
