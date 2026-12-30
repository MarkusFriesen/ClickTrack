# ClickTrack review

Independent review of code quality, security and coherence. Snapshot: 2026-11-21, about 15:05 local time.

**Note on the snapshot.** Another session was editing this folder while I reviewed it. `src/lib/audio/engine.ts`, `src/lib/client/usePlayer.ts`, `src/components/Stage.tsx`, `src/lib/messages/{en,de}.ts`, `src/app/globals.css`, `README.md` and `PRODUCT.md` changed between 15:00 and 15:04. That session added an "endless click" (hold) mode and fixed the 1-bar count-in. I re-checked every finding below against the files as they were at 15:05, and dropped one count-in finding that the edit fixed. I only skimmed the new hold mode (see section 4). Line numbers refer to the 15:05 state.

## 1. Verdict

1. **Upgrade Next.js before deploying.** `next` is pinned to 16.3.8, which has a critical `npm audit` advisory group (fixed in 16.4.6). The app does not seem to use the affected features, but this is a public, internet-facing server (S1).
2. **Anyone who can view a song in ChurchTools can overwrite or delete the band's track.** There is no edit-permission check and no history. The write routes also accept any arrangement id, so one request can change the track every other arrangement of that song falls back to, and the in-app Reset cannot undo it (S2, S3).
3. **The stage player can run out of control.** Leaving the stage any way other than its own Back button keeps the click playing with no Stop button (Q1). Tapping a section in the last bars of a song is ignored and the song stops, even after the cue word has been spoken (Q2). Pressing Stop while Play is still starting does not stop (Q3). These are exactly the moments the product says must never fail.
4. **Shared phones keep the previous user's services.** Signing out leaves every saved setlist in IndexedDB, and anyone can open them by URL without signing in (S4).

The core is sound. The audio clock scheduling, the compound-meter maths, cue timing for normal sections, the ChurchTools session handling, the SSRF protection on `.sng` downloads, the service worker's refusal to cache `/api`, and XSS handling all hold up (section 3).

## 2. Findings

Severity: critical / high / medium / low. Confidence: **confirmed** (reproduced, or the code path is unambiguous), **likely**, **unverified** (needs a real ChurchTools, a phone, or a decision).

### Security

#### S1. Next.js 16.3.8 has a critical advisory group. High, confirmed (exploitability here unverified)
- **Where:** `package.json:21` (`"next": "16.3.8"`, exact pin).
- **What:** `npm audit` reports 9 advisories for next 16.0.0–16.4.4, rated critical. They include unauthenticated RCE in the Image Optimization API with SVG, RCE and cache leaks in `use cache`, a Server Actions DoS, and cross-client response injection in self-hosted servers.
- **Scenario:** The app does not import `next/image`, `use cache`, `unstable_cache` or Server Actions, and has no SVGs in `public/`. The `/_next/image` endpoint is still served by default, though, and the server is meant to face the internet behind a reverse proxy. Whether any advisory is reachable in this configuration is unverified.
- **Fix:** Set `"next": "16.4.6"` and `"eslint-config-next": "16.4.6"`, run `npm install`, then typecheck, lint, test and build. Optionally add `images: { unoptimized: true }` to `next.config.ts`, since the app does not use image optimisation.

#### S2. Any ChurchTools user who can view a song can overwrite or delete its track. Medium, confirmed (code path)
- **Where:** `src/app/api/songs/[songId]/[arrangementId]/route.ts:39` (PUT) and `:49` (DELETE).
- **What:** The only authorisation is `client.get('/songs/{id}')`, which succeeds for anyone with read access to the song. Writes replace the row in place (`src/lib/server/store.ts`, `saveTrack`). There is no history, so the only record of a change is the last editor's name.
- **Scenario:** In many churches, ChurchTools song read access goes to every member, or to every music team member including singers. Any of them can sign in, open the editor, and save a wrong bar count or press "Reset" the night before the service. The band sees the change only on stage.
- **Fix:** Before `saveTrack` and `deleteTrack`, require an edit permission. Two small options: read the user's global permissions from ChurchTools (for example `GET /permissions/global` and check the song-edit right of the `churchservice` module; the exact key needs checking against a real instance), or add an optional `EDITOR_GROUP_IDS` env var and check membership through `/persons/{id}/groups`. Also keep the previous row (an `INSERT` into a `tracks_history` table before the upsert), so a bad save can be undone by an admin.

#### S3. PUT and DELETE accept an arrangement id that does not belong to the song, and that row overrides the song's other arrangements. Medium, confirmed (code path)
- **Where:** `src/app/api/songs/[songId]/[arrangementId]/route.ts:28-52`; the fallback is in `src/lib/server/store.ts:63-64`.
- **What:** `arrangementId` is checked only for format. `getTrack` falls back to "the most recently saved track of any arrangement of the same song".
- **Scenario:** A user sends `PUT /api/songs/101/999999999` with a nonsense track. The row is the newest for song 101, so every arrangement of song 101 that has no row of its own now plays that track. The editor's Reset sends `DELETE /api/songs/101/<real arrangement>`, which deletes nothing, so the bogus row cannot be removed from the UI.
- **Fix:** In PUT and DELETE, keep the response of the existing `client.get('/songs/{id}')` call and return 404 unless `toSong(raw).arrangements.some(a => a.id === arrangementId)`.

#### S4. Saved services survive sign-out and open without signing in. Medium, confirmed (code path)
- **Where:** `src/components/App.tsx:130` (`needsLogin` lets an `event` route through whenever its setlist is loaded), `:143` and `:156` (sign-out only calls the API), `src/lib/client/offline.ts:9`, `:16`.
- **What:** Sign-out never clears the IndexedDB `events` store, which holds event names and dates, song titles, tracks and generated lyrics. It also leaves the `ct-song-*` keys in sessionStorage. The router renders a saved event for `user === null`, and the Events list shows every saved service regardless of who saved it.
- **Scenario:** On a shared church tablet or a borrowed phone, user A signs out. User B, or anyone who picks it up, opens `/#/e/<id>`, or signs in with their own account, and sees A's saved services marked "On device".
- **Fix:** On an explicit sign-out (both handlers in `App.tsx`), call a new `clearOfflineData()` in `offline.ts` that deletes every key in the `events` store and removes the `ct-song-*` sessionStorage keys. Do not clear on a 401 or when offline, because offline play depends on this data. Optionally store `userId` in `SavedSetlist` and filter `listSavedSetlists()` by the signed-in user.

#### S5. The local SQLite store is copied into the standalone build and the Docker image. Low, confirmed for the local build, likely for Docker
- **Where:** `.dockerignore` (no `data` entry), `Dockerfile:14` (`COPY . .`), `Dockerfile:33`, `src/lib/server/config.ts:51`.
- **What:** Next's file tracing follows `path.join(process.cwd(), 'data')` despite the `turbopackIgnore` comment. `.next/standalone/data/clicktrack.sqlite*` exists in the current local build. In Docker, `COPY . .` brings the host's `data/` into the builder, and the runner copies `.next/standalone`, so the developer's database ships in the image at `/app/data`. It contains tracks and the names of whoever saved them. It is unused there, because `DATA_DIR=/data`.
- **Scenario:** The image is built on a machine whose `data/` holds the real store, then exported as a tar (the `.gitignore` mentions image tarballs) or pushed to a registry.
- **Fix:** Add `data` to `.dockerignore`, and add `outputFileTracingExcludes: { '*': ['./data/**'] }` to `next.config.ts`.

#### S6. Hardening of state-changing routes: forced logout, no body cap, no CSP. Low, confirmed (code path)
- **Where:** `src/app/api/auth/logout/route.ts:8` (no content-type or origin check), `src/lib/server/http.ts:28-45`, `next.config.ts:7` (headers).
- **What:** PUT, POST login and POST totp are protected by `requireJson` plus `SameSite=Lax`. Logout (POST, no body) and DELETE do not call it. DELETE still needs a CORS preflight, so it is safe; logout is not. `request.json()` reads an unbounded body after authentication. There is no Content-Security-Policy and no HSTS. HSTS may come from the proxy.
- **Scenario:** A page on a *same-site* origin (another app under the church's domain) can auto-submit a form to `/api/auth/logout` and sign the musician out before the service. An authenticated client can send a body of hundreds of MB to PUT.
- **Fix:** In `handleRoute`, or in a small `requireSameOrigin(request)` used by every non-GET route, reject requests whose `Origin` header is present and differs from the request's own origin. In `readJsonObject`, reject a `content-length` above 1 MB with 413. Adding a CSP is optional; React escaping already covers the XSS paths (section 3).

### Code quality

#### Q1. Leaving the stage or editor without the in-app Back button leaves the click running with no Stop control. High, confirmed (code path)
- **Where:** `src/components/StageMenu.tsx:95-96` (menu "Other service" and "Free play" navigate without `player.stop()`), `src/lib/client/usePlayer.ts:92-96` (unmount cleanup only clears `onEnded`), `src/components/App.tsx` (hash router).
- **What:** The engine is a module singleton. Only the explicit Back buttons (`Stage.tsx:185`, `Editor.tsx:122`, `FreePlay.tsx:63`) and the menu's Edit and Sign out actions call `player.stop()`. Any other route change unmounts the component, and the new screen's `usePlayer` starts with `playing = false` while the engine keeps scheduling. The wake lock is released too.
- **Scenario:** During the service the Music Director opens Menu, then Other service, or uses the Android back gesture or browser back. The click and the cues keep going to the end of the song. The new screen shows a Play button, and the phone may lock its screen. On FreePlay, pressing Play replaces the song with the free click.
- **Fix:** In `usePlayer`, add `useEffect(() => () => { if (getEngine().playing) getEngine().stop(false); }, [])`. Alternatively, in `Router`, stop the engine whenever the route's `name` or `id` changes.

#### Q2. Tapping a section in the last bar or two of a song is ignored, and the song stops. Medium, confirmed (harness)
- **Where:** `src/lib/audio/engine.ts:273-282`.
- **What:** At each bar line the end check (`songPos >= list.length`) runs before a pending jump is cued or applied. A tap during the final bar is never spoken. A tap two bars from the end is spoken ("Chorus") and then the click stops anyway.
- **Scenario:** The worship leader decides to repeat the chorus and taps it during the last bars of the outro. The band hears "Chorus", then silence. In the harness, with 120 BPM 4/4, sections 8/8/2 and a tap at 34.5 s (inside the last bar), the engine ended with no chorus cue.
- **Fix:** Before advancing past the last section, hold on the last bar while a jump is pending. Change line 273 to `} else if (++this.barInSection > list[this.songPos].bars) { if (this.songPos + 1 >= list.length && this.pendingIndex !== null) this.barInSection = list[this.songPos].bars; else { this.songPos++; this.barInSection = 1; this.autoCued = null; } }`. The cue at lines 285-292 then runs, and the jump lands two bars later. Add a test for it (see Q8).

#### Q3. Stop during a slow start does not stop, and two quick Plays run two draw loops. Medium, confirmed (harness)
- **Where:** `src/lib/audio/engine.ts:111-136`, `src/lib/client/usePlayer.ts:98-102`.
- **What:** `start()` awaits `unlock()` and `voices.ready()` (18 WAV fetches on the first play) before it sets `playing = true`. A `stop()` in that window returns early because `playing` is still false, and `start()` then plays. Two overlapping `start()` calls both pass `if (this.playing)`. The second overwrites `this.out` without disconnecting the first (orphaned scheduled clicks) and starts a second `requestAnimationFrame` loop.
- **Scenario:** On first use the musician taps Play, nothing sounds yet, and they tap again to stop. The click starts anyway, and the UI shows Play while the engine plays. The harness confirmed `playing === true` after stop-during-start.
- **Fix:** Add `private run = 0;`. In `start()`, do `const token = ++this.run;` and after each `await` add `if (token !== this.run) return;`. In `stop()`, do `this.run++` before the `if (!this.playing) return`. Call `cancelAnimationFrame(this.raf)` before requesting a new frame.

#### Q4. The generator silently drops sections when a gap has fewer bars than sections. Medium, confirmed (harness)
- **Where:** `src/lib/generate/generate.ts:244-253` (split), `:249` (`remaining - used` can be 0 or negative), `:259` (`filter(s => s.bars > 0)`).
- **What:** When two matched starts are closer together, in bars, than the number of sections between them, the last section of the gap gets 0 or negative bars and is filtered out. No warning names it.
- **Scenario:** The harness used blocks Verse 1 / Chorus / Tag / Bridge, with captions for Verse 1 at 0 s and Bridge at 8 s, at 60 BPM. The result was `verse 1, chorus 1, bridge 1`: the Tag vanished. Order mismatches or fast captions in a real transcript do this, and the user may not notice a missing section before Sunday.
- **Fix:** At the top of the `else` branch (span > 1), `if (total < span) { warnings.push('orderMismatch'); for (let i = from; i < to; i++) sections[i].confidence = 'guessed'; continue; }`, which keeps the line-count guesses. Clamp the last split to `Math.max(1, remaining - used)` and drop the `bars > 0` filter, or keep it only for the synthetic intro.

#### Q5. Fallback to another arrangement's track: Reset does nothing, and the editor mislabels the track. Medium, confirmed (code path)
- **Where:** `src/lib/server/store.ts:59-64`, `src/lib/server/songs.ts:79`, `src/components/Editor.tsx:112-120`, `:211`.
- **What:** `resolveTrack` reports a sibling arrangement's row as `source: 'saved'` with that row's author and date. The editor shows "Saved by X" and the Reset button. Reset deletes this arrangement's (non-existent) row, so after the reload the same sibling track is back. The sibling's BPM and meter also override this arrangement's ChurchTools BPM (for example an acoustic arrangement at 64 BPM plays at the band arrangement's 72).
- **Scenario:** A band leader sees a wrong tempo on the acoustic arrangement, presses Reset to get the ChurchTools tempo back, and nothing changes.
- **Fix:** Return the stored row's `arrangementId` from `getTrack`. In `resolveTrack`, use a new `TrackSource` value `'otherArrangement'` when it differs from the requested id. In the editor, hide Reset for that source and show a hint ("copied from arrangement …, save to keep it for this one"). Optionally skip the fallback when the sibling's meter differs from this arrangement's ChurchTools meter.

#### Q6. A cue comes only one bar ahead when the section before it is one bar long. Low, confirmed (code path)
- **Where:** `src/lib/audio/engine.ts:284` (`Math.max(1, bars - CUE_LEAD_BARS + 1)`).
- **What:** The cue bar is computed inside the current section only. After a 1-bar section (a turnaround or a short tag), the next cue is spoken on that section's only bar, one bar before the next section. The product decision is "two bars before".
- **Scenario:** Chorus (8), Turnaround (1), Verse 2. "Verse 2" is spoken one bar before the verse. Singers with in-ears miss their pickup.
- **Fix:** Cue by bars remaining to the next section start, looking across short sections: when `bars - barInSection + 1 === CUE_LEAD_BARS`, cue `songPos + 1`. Also, when the *next* section is 1 bar long, cue `songPos + 2` at the same moment the following cue would otherwise fall inside that 1-bar section. At minimum, document the 1-bar case in README.

#### Q7. Section labels without lines become 1-bar sections in seeded tracks. Low, confirmed (code path)
- **Where:** `src/lib/generate/generate.ts:156` (`Math.max(1, b.lines.length * barsPerLine)`), `src/lib/generate/lyrics.ts:90` (`#VerseOrder` entries without a block get `lines: []`).
- **What:** An "Intro", "Instrumental" or "Interlude" in `#VerseOrder` with no lyric block gets 1 bar, but a synthesised intro gets `introBars` (4). Seeded tracks go straight to the stage, marked "unchecked".
- **Scenario:** A `.sng` with `#VerseOrder=Intro,Verse 1,…` seeds a 1-bar intro. "Verse 1" is never cued, and the band gets one bar of intro.
- **Fix:** For blocks with no lines, use `input.introBars ?? 4` bars (or `2 * barsPerLine`) instead of `Math.max(1, 0)`.

#### Q8. Important behaviour has no tests, and some test names overclaim. Low, confirmed
- **Where:** `src/lib/track.test.ts`, `src/lib/generate/generate.test.ts`, `package.json` `test` script.
- **What:** There are no tests for the engine scheduler (cue bar, jump timing, end of song, count-in words, hold mode), `normalizeTrack` (bounds, max sections, lyrics truncation), the server's authorisation wrapper, or the store's sibling fallback. "x/4 meters: quarters are the beats…" checks only 4/4. "…accent on the first" asserts nothing about accents. `parseTranscript`'s doc comment promises WebVTT/SRT parsing, which is untested.
- **Fix:** Add `src/lib/audio/engine.test.ts`, driving `ClickEngine` with a fake `AudioContext` whose `currentTime` the test advances, a no-op `click`, and a `voices.play` that records `(word, time)`. About 40 lines are enough to cover cues, jumps (including Q2), count-in and Q3. Add `normalizeTrack` cases to `track.test.ts`. Extend the `test` glob to `src/lib/**/*.test.ts`.

#### Q9. Dead code, duplication and loose types. Low, confirmed
- **Where and what:**
  - Unused exports copied from the downloader app: `src/lib/server/download.ts:22` `sanitizeFileName`, `:38` `contentDisposition`, `:45` `fileResponse`, `:77` `displayName`. `src/lib/types.ts:5` `LoginRequest` is unused.
  - Two time parsers with different rules: `src/components/Editor.tsx:20` `parseTime` and `src/lib/generate/generate.ts:45` `toSeconds`.
  - `getTrack` runs twice per setlist item (`src/lib/server/songs.ts:108` and inside `resolveTrack`).
  - `resetToChurchTools` fetches the song twice (`Editor.tsx:116-117`).
  - `SongDetail.ctMeter` is typed `string | null` (`types.ts`), which forces the cast at `Editor.tsx:66`; the server always sends a `MeterName | null`.
  - The comment on `setFree` (`engine.ts:193`) says changes apply "on the next tick / bar line"; they apply only at the bar line.
- **Fix:** Delete the unused exports. Export one time parser from `generate.ts` and use it in the editor. Pass the result of the first `getTrack` into `resolveTrack`. Drop the second `api.song` call. Type `ctMeter` as `MeterName | null`. Fix the comment.

#### Q10. No handling of an interrupted or suspended AudioContext (screen lock, phone call). Low severity as filed, unverified (needs a real phone)
- **Where:** `src/lib/audio/engine.ts` (no `statechange` listener). `unlock()` resumes only on Play.
- **What:** If iOS suspends or interrupts the context, `ctx.currentTime` stops. The engine still believes it is playing, so the UI freezes on the last frame, and Stop/Play is the only recovery. Behaviour after unlocking is device-specific.
- **Scenario:** The screen locks mid-song (wake lock refused in low-power mode), or a call comes in.
- **Fix:** In `unlock()`, add `ctx.onstatechange = () => { if (this.playing && ctx.state !== 'running') this.stop(); }` so the UI at least shows Play. Test on an iPhone before deciding on anything smarter.

### Coherence

#### C1. Saved services are hidden behind the sign-in screen whenever the server answers 401. Low, confirmed (code path)
- **Where:** `src/components/App.tsx:130`, `src/components/Login.tsx` (offers only Free play).
- **What:** PRODUCT.md says that once an event is loaded the app works without the network. That holds with no network at all, because `user` stays `undefined`. If the phone is online and the session has expired, for example a "not remembered" 12-hour session, the home screen becomes the Login screen and there is no way to reach the saved services.
- **Scenario:** The band leader opened Sunday's service on Saturday without "Stay signed in". At church the Wi-Fi works, `/api/auth/me` returns 401, and they cannot sign in (the 2FA device is elsewhere, or ChurchTools is slow). The saved setlist is on the phone but unreachable from the UI.
- **Fix:** Show the saved services (the `listSavedSetlists()` list from `Events.tsx`) below the login form, linking to `#/e/<id>`. The router already allows that route when the setlist is loaded.

#### C2. A ChurchTools tempo in a compound meter is assumed to count dotted quarters. Low, unverified (depends on how the church enters data)
- **Where:** `src/lib/server/songs.ts` (`seedTrack` uses `arr.bpm` as is). The mock (`scripts/mock-churchtools.mjs`, song 102) has 190 BPM in 6/8.
- **What:** The product rule "in 6/8 the tempo counts the dotted quarter" is applied to ChurchTools data without checking. Many people enter 6/8 tempos in eighths. 190 dotted quarters is 570 eighths per minute, which is implausible for a worship song and likely an eighth-note value.
- **Fix:** In `seedTrack`, when the meter is compound and the BPM is above about 130, keep the value but add a flag (`tempoCheck: true` in `SetlistSong`) and show "check tempo" next to the "unchecked" tag. Or document the convention in README so whoever maintains ChurchTools enters dotted-quarter values.

#### C3. Config and run instructions drift. Low, confirmed
- **Where and what:**
  - README's script table omits `npm run mock` (`package.json:12`). It also says `npm test` runs "generator and parser tests", but it also runs `track.test.ts`. The builder's note says 8 tests; there are 11.
  - README says "Requires Node 24 (for `node:sqlite`)", but `package.json` has no `engines` field.
  - `.env.example` documents `PORT`, but `docker-compose.yml` maps `3000:3000` and the `HEALTHCHECK` (`Dockerfile:40-41`) hard-codes port 3000. Setting `PORT` in `.env` makes the container unhealthy and unreachable.
- **Fix:** Add `npm run mock` to the README table and fix the `npm test` description. Add `"engines": { "node": ">=24" }`. Either remove `PORT` from `.env.example`, or use `${PORT:-3000}` in compose and `$PORT` in the healthcheck (`CMD wget -qO- http://127.0.0.1:${PORT}/api/health`).

## 3. Checked and found sound

- **Sign-in:** credentials go only to ChurchTools. Only the ChurchTools cookie jar is kept, inside an iron-session cookie (`httpOnly`, `SameSite=Lax`, `Secure` by default, a secret of at least 32 characters enforced). Each request starts with fresh state (`login/route.ts` deletes the old user and pending 2FA).
- **"Not remembered" sessions:** the absolute expiry is sealed in the cookie and enforced server-side (`session.ts`).
- **2FA:** `pendingTotp` is not treated as signed in, because `getCurrentUser` needs both `jar` and `user`.
- **Data routes:** every data route requires a session via `withChurchTools`. A ChurchTools 401 destroys the local session. Event and song reads rely on ChurchTools' own permissions.
- **Logging:** only sanitised descriptions are logged (`describeError`), never axios errors with request bodies or cookies.
- **SSRF:** no user-supplied URL is fetched server-side. YouTube is never fetched. `.sng` downloads are restricted to the ChurchTools origin, redirects are re-checked against it, credentials-in-URL is rejected, and there are 512 KB and 10 s limits.
- **Path safety:** ids are validated as positive integers before URL interpolation. SQL uses bound parameters only. No file path comes from user input.
- **Track validation:** `normalizeTrack` bounds BPM, meter, at most 100 sections, 1–999 bars and 4,000-character lyrics, and runs on both write and read.
- **XSS:** there is no `dangerouslySetInnerHTML` or `innerHTML`. ChurchTools text and transcript text render as React text. Recording links are filtered to `http(s)` server-side and open with `rel="noopener noreferrer"`.
- **Service worker:** never caches `/api/*` or non-GET requests, caches only same-origin static paths, and the `cache-urls` message is filtered the same way. The cached `/` shell holds no user data, because the page is a client-only app.
- **Repository secrets:** `.env.local`, `data/` and `*.tsbuildinfo` are git-ignored. `.dockerignore` excludes `.env*`. No secrets are in source or the client bundle; the only `process.env` read on the client is `NODE_ENV`.
- **Docker:** runs as a non-root user, has no secrets baked in, and has a health check (apart from the port issue in C3).
- **Event range:** capped at 62 days and 20 pages.
- **Compound meters:** the tempo counts the dotted quarter (`tickSeconds`, `secondsPerBar`), and every 8th clicks with the accent on 1.
- **Count-in:** the words are right for 1 and 2 bars after the 15:00 edit ("4 2 3 4", "4 2 3 4 | 1 2 3 4", 6/8 counts every 8th), and the voice words cover all count lengths (maximum 6).
- **Cue and jump timing:** for sections of 2 or more bars, cues fall on beat 1 exactly two bars ahead, with the verse number one beat later. A tapped jump lands two bars after its cue (harness: cue at the start of bar 7 of 8, section at bar 9).
- **Stop:** silences everything already scheduled by fading and disconnecting the run's output node.
- **Hidden tab:** a worker timer plus a 1.6 s look-ahead keeps the click going when the tab is hidden.
- **Offline flow:** with no network, `user` stays `undefined`, the saved setlist opens from IndexedDB, editing and refresh are disabled, and the app polls every 20 s. Opening an event while online refreshes the copy. Editor saves update the offline copy.
- **Voice replacement:** per word, by file name (English and German number names), stored in IndexedDB, works offline, and falls back to Nova. This matches PRODUCT.md and README.
- **i18n:** `en.ts` and `de.ts` have the same 163 keys. Every key used in code exists, and none is unused (dynamic keys `section_*`, `warn_*`, `conf_*_hint`, `*_one/_other` included).
- **Docs against code:** the README configuration table matches `config.ts`. PRODUCT, README and code agree that a track is data, on the 18-word voice, on the meters, on "no cue for the first section", and on the sibling-arrangement fallback (documented in README; Q5 is about its UI).

## 4. Not reviewed or not verified

- **Real ChurchTools.** Every response shape is unverified: `/events` pagination `meta`, agenda `items[].song.{songId,arrangementId}`, arrangement fields `bpm`, `beat`, `keyOfArrangement`, `links`, `files[].fileUrl`, the `/login` and `/login/totp` replies, and the permission API suggested in S2. All behaviour was checked against `scripts/mock-churchtools.mjs` and the code only.
- **Real phone.** iOS `navigator.audioSession`, wake lock, background and lock-screen timing, PWA install and offline launch (Q10).
- **Real YouTube transcript copy format.** `parseTranscript` tolerates extra lines, but nothing was tested against a real copy.
- **The app was not started.** I did not run `npm run mock` or the dev server. The engine and generator bugs were reproduced with a throwaway harness outside the repo that drives `ClickEngine` with a fake clock and calls `generateTrack`. The UI findings (Q1, S4, C1) come from reading the code paths.
- **No Docker image was built.** S5 is inferred from `.dockerignore`, `Dockerfile` and the local `.next/standalone/data`.
- **The "endless click" hold mode** (`setHold`, `hold` in `engine.ts`, `Stage.tsx`) was added during the review. I read it once but did not review or test it.
- **Not reviewed:** visual conformance with `DESIGN.md`, `globals.css`, and accessibility beyond reading the markup. `prototype/`, `reference/` and `.impeccable/` are out of scope.
- **`data/` and `.env.local`:** I checked only that they are git-ignored, and how `data/` is used and packaged. I did not read their contents.

## 5. Typecheck, lint, test and audit results (run at about 14:57, before the concurrent edits)

| Check | Result |
|---|---|
| `npm run typecheck` (`tsc --noEmit`) | pass, exit 0, no output |
| `npm run lint` (`eslint`) | pass, exit 0, no output |
| `npm test` | 11 of 11 pass (8 generator/parser, 3 meter), about 280 ms |
| `npm audit` | **1 critical**: `next` 16.0.0–16.4.4, 9 advisories (GHSA-2464-fhr4-w9xw, -p3m5-59mp-jv5r, -673q-mjm6-r5xr, -mfr8-8qww-v76h, -vc7v-qv4w-wrv8, -7qx7-33qx-rqx2, -f3mh-rxg3-f5g2, -pc58-hwjq-p385, -rhh4-g77r-r9qj). Fix available: next 16.4.6. Nothing was fixed. `npm audit` sends the dependency list to the npm registry; no user data was sent. |

At about 15:05 the engine harness and generator probes were re-run against the edited files, with the same results. The four checks above were not re-run after the concurrent edits.

## 6. Fix status

Fixes applied 2026-11-21 after the review. Every finding was re-checked against the current code before changing it; none was already fixed.

- **S1** fixed: `package.json` (`next` and `eslint-config-next` 16.4.6), `package-lock.json`, `next.config.ts` (`images: { unoptimized: true }`). `npm audit` reports 0 vulnerabilities.
- **S2** history part fixed, permission check deliberately left (needs a decision and a real ChurchTools): `src/lib/server/store.ts` copies the previous row into a new `tracks_history` table (time and who replaced it, `update` or `delete`) in the same transaction as the overwrite or delete; `deleteTrack` now takes the user. No UI, nothing reads the table yet. Update 2026-12-24: the permission check is in (`src/lib/server/access.ts`, *edit songcategory* for the song's category), and deleted tracks can be restored for 14 days.
- **S3** fixed: `src/app/api/songs/[songId]/[arrangementId]/route.ts` and `src/lib/server/songs.ts` (`requireArrangement`): PUT and DELETE return 404 unless the arrangement belongs to the song in ChurchTools.
- **S4** fixed: `src/lib/client/offline.ts` (`clearOfflineData`), `src/lib/client/idb.ts` (`idbClear`), `src/components/App.tsx`: both sign-out handlers delete all saved setlists and the `ct-song-*` sessionStorage keys; a 401 or being offline does not clear. Voice recordings and preferences are kept.
- **S5** fixed: `.dockerignore` (`data`), `next.config.ts` (`outputFileTracingExcludes`). The new build has no `.next/standalone/data`. No Docker image was built.
- **S6** fixed (no CSP, as decided): `src/lib/server/http.ts` (`requireSameOrigin`, `MAX_JSON_BYTES`, 413 in `readJsonObject`), `src/lib/server/auth.ts`, and the login, totp, logout and songs routes. A present `Origin` must have the same host as the `Host` (or `X-Forwarded-Host`) header; the scheme is not compared because TLS usually ends at the proxy.
- **Q1** fixed: `src/lib/client/usePlayer.ts`: the unmount cleanup of `usePlayer` stops the engine. Only a screen change unmounts it (switching song and the endless toggle keep the Stage mounted), and it is a no-op when nothing plays.
- **Q2** fixed: `src/lib/audio/engine.ts`: on the last section the click waits on its last bar while a jump is pending. Hold (endless) mode is unchanged.
- **Q3** fixed: `src/lib/audio/engine.ts` (run token in `start`/`stop`, `start` resolves `false` when cancelled, `cancelAnimationFrame` before a new loop), `src/lib/client/usePlayer.ts` (`playing` is set only when `start` returned true).
- **Q4** fixed: `src/lib/generate/generate.ts`: a gap with fewer bars than sections keeps the line-count guesses, marks them guessed and warns `orderMismatch`; later sections of a split keep at least one bar; the `bars > 0` filter is gone.
- **Q5** fixed: `src/lib/types.ts` (`TrackSource` `'otherArrangement'`), `src/lib/server/songs.ts`, `src/components/Editor.tsx` (no Reset button, hint), `src/lib/messages/en.ts` and `de.ts` (`source_other`). The optional meter check was not added.
- **Q6** fixed: `src/lib/audio/engine.ts`: the cue point is computed from the bars until the next section starts, across short sections; one cue word per bar line; a section already closer than two bars is cued at the first bar line; a manual jump has priority; the first section gets no cue; the verse number stays on beat 2. `autoCued` now means "cued up to this section".
- **Q7** fixed: `src/lib/generate/generate.ts`: a labelled section without lyric lines gets `introBars ?? 4`.
- **Q8** fixed: tests in `src/lib/audio/engine.test.ts` (Q2, Q3, Q6), `src/lib/generate/generate.test.ts` (Q4, Q7), `src/lib/track.test.ts` (`normalizeTrack` bounds); `package.json` `test` script runs `src/lib/**/*.test.ts`. The Q2, Q3, Q4 and Q7 tests and the two Q6 tests with a 1-bar section were run against the code without the fix and fail there; the `normalizeTrack`, jump-priority and first-bar-cue tests guard existing behaviour and pass either way.
- **Q9** fixed: unused exports removed (`sanitizeFileName`, `contentDisposition`, `fileResponse`, `displayName`, `LoginRequest`); one time parser (`toSeconds` in `generate.ts`, now also reading fractions in transcript timings); one `getTrack` per setlist item; `resetToChurchTools` calls `api.song` once (`load` returns the detail); `ctMeter` typed `MeterName | null`; `setFree` comment corrected.
- **Q10** deliberately left (needs a real iPhone).
- **C1** fixed: `src/components/Login.tsx` lists the services saved on the device (same data as the Events list, rows shared in the new `src/components/EventRow.tsx`), linking to `#/e/<id>`; `login_saved` and `login_saved_hint` in both languages.
- **C2** deliberately left (product decision).
- **C3** fixed: `README.md` (`npm run mock`, `npm test` description, `PORT` row), `package.json` (`engines` node >=24), `.env.example`, `docker-compose.yml` (`${PORT:-3000}`), `Dockerfile` (health check uses `$PORT`).
