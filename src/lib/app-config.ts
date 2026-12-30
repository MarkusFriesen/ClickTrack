// Product settings: values that are the same for every deployment of this build.
//
// Importable from client and server code. No secrets, no environment variables (per-deployment settings such as
// CHURCHTOOLS_URL, SESSION_SECRET or PORT stay in src/lib/server/config.ts). Only `import type` from other
// modules (page-cue-config.ts is a part of this file), so nothing can import back into a cycle (src/lib/track imports
// this file).
//
// Not here on purpose: the audio scheduler timing in src/lib/audio (look-ahead, timer, join margin, start
// delay, fade), storage keys and identifiers, domain vocabulary and parsing rules, and everything in scripts/
// (the service worker is plain JavaScript built separately).

import { pageCueLimits, pageCueTiming } from './page-cue-config';
import type { MeterName } from './track';

export const appConfig = {
  /** What is kept on a phone and for how long. */
  device: {
    /** The "Undo" notice after deleting a track stays this long. Unit: ms. */
    undoNoticeMs: 15_000,
    /** Saved services are deleted this many days after the service ended. Unit: days. */
    savedServiceRetentionDays: 45,
    /** After "Not now" the install hint stays hidden this long. Unit: days. */
    installHintHideDays: 30,
    /** The app looks for a new version at most this often. Unit: ms. */
    updateCheckIntervalMs: 10 * 60_000,
    /** Fallback reload after "Update now" if the new version did not take over by itself. Unit: ms. */
    updateReloadDelayMs: 4000,
    /** How long the "ready for flight mode" check waits for the service worker to answer. Unit: ms. */
    appFilesStatusTimeoutMs: 3000,
    /** While the app files are still downloading, the "ready for flight mode" line asks again this often. Unit: ms. */
    readyCheckRetryMs: 3000,
  },

  /** The services list. */
  services: {
    /** Weekdays shown by default, 0 = Sunday as in Date.getDay. */
    defaultDays: [0],
    /** Weeks ahead shown by default; must be one of `weeksChoices`. Unit: weeks. */
    defaultWeeks: 2,
    /** Weeks-ahead buttons in the filter. Unit: weeks. */
    weeksChoices: [1, 2, 3, 4, 6, 8],
    /** Order of the weekday buttons (Monday first), 0 = Sunday. */
    weekdayOrder: [1, 2, 3, 4, 5, 6, 0],
    /** The list starts this many days before today. Unit: days. */
    daysBack: 1,
    /** A service disappears from the list this long after it ended. Unit: hours. */
    hideAfterEndHours: 6,
    /**
     * Offline (and while the list loads) the saved services are shown: those that ended at most this many days ago and
     * all upcoming ones. Older ones stay on the phone until device.savedServiceRetentionDays. Unit: days.
     */
    savedDaysBack: 7,
    /**
     * Largest date range the server accepts for the events request; must cover the largest weeks choice. Unit: days.
     */
    maxRangeDays: 62,
    /** The events request reads this many agendas at once to leave out services without songs. */
    agendaConcurrency: 6,
  },

  /** How the click and the voice behave. */
  playback: {
    /** A section is announced this many bars before it starts. Unit: bars. */
    cueLeadBars: 1,
    /** The count-in speaks every 8th only when an 8th lasts at least this long. Unit: seconds. */
    minCountGapSeconds: 0.5,
    /**
     * Fast 6/8 counts "6 · · 4 5 6" while an 8th lasts at least this long; faster, two bars are counted as "4 2 3 4".
     * Unit: seconds.
     */
    minPickupGapSeconds: 0.28,
    /** Player settings of a device that has not changed them. countIn unit: bars (0 = off). */
    playerDefaults: { countIn: 2, subdivision: true, voice: true, cues: true, slideTempo: true },
    /**
     * Sliding across the beat plates changes a playing song's tempo. armPx: sideways travel before anything changes
     * (a brush is not a slide). pxPerBpm: distance per BPM in a slow slide. Between slowSpeed and fastSpeed (px per ms)
     * a pixel counts for more, up to fastGain times. Tuned for fine adjustment: a slide across a whole phone screen
     * is about 10 BPM at a normal pace, and at most about twice that when flicked.
     */
    tempoSlide: { armPx: 24, pxPerBpm: 32, slowSpeed: 0.6, fastSpeed: 2.4, fastGain: 2 },
    /**
     * Getting the sound back when the phone does not give it (see lib/audio/recover.ts). All in ms.
     * resumeTimeoutMs: how long the phone may take to start the sound before that counts as refused.
     * startWatchMs: after a start, the audio clock must have moved by then, or the start is repeated.
     * clockCheckMs: how long a rebuilt audio output gets to show that its clock moves.
     * nudgeMs: pause between suspending and resuming an output whose clock stands still.
     * freshForMs: on an iPhone, Play replaces an audio output older than this, in case another device was plugged in
     * since. rebuildPausesMs: the app rebuilds the audio output this many times by itself, waiting this long before
     * each.
     */
    audioRecovery: {
      resumeTimeoutMs: 1500,
      startWatchMs: 600,
      clockCheckMs: 500,
      nudgeMs: 250,
      freshForMs: 1000,
      rebuildPausesMs: [300, 1000],
    },
    /**
     * Options of a song that has none saved. eighths: click every 8th; countIn: null = the player's setting; clicks:
     * null = first accented.
     */
    songDefaults: { eighths: true, countIn: null, clicks: null },
    /** Tempo of a new song, of free play and of the recorder. Unit: BPM. */
    defaultBpm: 90,
    /** Time signature of a new song, of free play and of the recorder. */
    defaultMeter: '4/4' as MeterName,
    /** The recorded click (public/clicks/beat.wav, accent.wav), indexed [subdivision, beat, accent]. */
    clickSample: {
      /** Volume per level, 0 to 1. The samples themselves peak just under full scale. */
      gains: [0.35, 1, 1],
    },
    /** Synthesized fallback click (until the samples are loaded), indexed [subdivision, beat, accent]. */
    click: {
      /** Pitch per level. Unit: Hz. */
      frequencies: [1000, 1000, 1600],
      /** Start volume per level, 0 to 1. */
      gains: [0.18, 0.6, 0.9],
      /** The click fades out over this long. Unit: seconds. */
      decaySeconds: 0.03,
      /** The oscillator is stopped this long after the click starts. Unit: seconds. */
      stopSeconds: 0.04,
    },
    /** Volume of the spoken words, 0 to 1. */
    voiceGain: 0.9,
    /**
     * Volume of everything together, 0 to 1. Low enough that a section name, its number and a click at the same moment
     * stay below full scale; above it the sound is cut off and crackles. They add up to 2.26 at most (every word,
     * every click pattern, 30 to 300 BPM); mix.test.ts fails when a volume or a recording gets too loud for this.
     */
    outputGain: 0.43,
    /** A count-in number fades out over this long where the next one starts. Unit: seconds. */
    voiceCutFadeSeconds: 0.015,
    /** Tempo +/- buttons while held. */
    repeatButton: {
      /** Wait before the first repeat. Unit: ms. */
      firstRepeatMs: 400,
      /** Time between repeats. Unit: ms. */
      repeatMs: 80,
      /** After this many repeats the step grows. Unit: repeats. */
      fastAfterRepeats: 25,
      /** Step size once fast. Unit: BPM. */
      fastStep: 5,
    },
  },

  /** The lyrics on the projector. */
  beamer: {
    /** The words change this long before they are sung, unless the person chose another of `leadChoices`. Unit: s. */
    defaultLeadSeconds: 1,
    leadChoices: [0, 0.5, 1, 1.5, 2, 3],
    /** A section without page breaks in its file gets a new slide after at most this many lines. */
    maxLines: 4,
    /** A page of the file stays one slide up to this many lines. */
    maxPageLines: 8,
    /** The beamer is told a new time for a slide when it differs by more than this. Unit: ms. */
    materialMs: 120,
  },

  /** What a track may contain. */
  limits: {
    /** Slowest tempo. Unit: BPM. */
    minBpm: 30,
    /** Fastest tempo. Unit: BPM. */
    maxBpm: 300,
    /** Most bars in one section. Unit: bars. */
    maxBars: 999,
    /** Most sections in a track. */
    maxSections: 100,
    /** Longest lyrics text kept per section. Unit: characters. */
    maxLyricsChars: 4000,
    /** Most marks in one recording (one per section). */
    maxMarks: 100,
    /** Lengths a gradual tempo change at the end of a section may have (capped at the section's length). Unit: bars. */
    rampBarsChoices: [1, 2, 4],
  },

  /** The track editor. */
  editor: {
    /**
     * End tempo proposed for a gradual change at the end of the song, as a share of the last section's tempo. Unit:
     * fraction (0.8 = 80 %).
     */
    endTempoShare: 0.8,
  },

  /** The recorder (tapping section starts while a click plays). */
  recorder: {
    /** Size of one nudge of the click against the music. Unit: seconds. */
    nudgeSeconds: 0.02,
    /** Tap tempo (recorder and free play) forgets earlier taps after a pause this long. Unit: ms. */
    tapResetMs: 2000,
  },

  /** Automatic track proposals. */
  generator: {
    /** Bars per lyric line. Unit: bars. */
    barsPerLine: 2,
    /** Length of an intro (or a section without lyrics). Unit: bars. */
    introBars: 4,
    /** A lyric line matches a transcript line from this similarity on, 0 to 1. */
    matchThreshold: 0.6,
  },

  /** Page cues for EventSong while a song plays (src/lib/page-cue-tracker.ts). Unit: ms. */
  pageCues: pageCueTiming,

  /** Client requests. */
  network: {
    /** Request timeouts; a request that takes longer counts as offline. Unit: ms. */
    timeoutMs: {
      /** Used when nothing else is given. */
      default: 15_000,
      /** Quick checks: is the server there, is the session valid, sign out. */
      short: 8_000,
      /** The server gathers data from several ChurchTools calls: setlist, song. */
      long: 45_000,
      /** Church name on the sign-in screen. */
      branding: 12_000,
      /** Sign in, two-factor code, events list, save track, reset track. */
      standard: 30_000,
      /** Saving a song's options. */
      saveOptions: 10_000,
      /** A page cue for EventSong. */
      pageCue: 5_000,
      /** The backup of all clicktracks: its download, its restore, and the list of saved clicktracks. */
      backup: 90_000,
    },
    /**
     * EventSong as a hub on this computer. The status may take long: the browser asks for permission first. Unit: ms.
     */
    eventSongHub: { cueTimeoutMs: 1500, statusTimeoutMs: 30_000, statusIntervalMs: 30_000, handOverTimeoutMs: 10_000 },
    /** The app re-checks that the sign-in is still valid this often. Unit: ms. */
    authCheckIntervalMs: 20_000,
    /** The launch screen waits at most this long for the first sign-in check. Unit: ms. */
    launchWaitMs: 1000,
  },

  /** Limits for talking to ChurchTools and for accepting requests. No secrets. */
  server: {
    churchTools: {
      /** Timeout of one ChurchTools request. Unit: ms. */
      requestTimeoutMs: 20_000,
      /** Events fetched per page. */
      eventsPageSize: 100,
      /** Most pages fetched for one events request. */
      eventsMaxPages: 20,
      /** Timeout of the best-effort ChurchTools request at sign-out. Unit: ms. */
      logoutTimeoutMs: 3000,
    },
    trackStore: {
      /** A deleted track can be brought back this long; after that its backup is removed. Unit: days. */
      deletedKeptDays: 14,
    },
    songFile: {
      /** Largest song text file (.sng) downloaded. Unit: bytes. */
      maxBytes: 512 * 1024,
      /** Time limit for that download. Unit: ms. */
      timeoutMs: 10_000,
      /** Song texts are kept in memory this long, so that a whole band opening a service loads them once. Unit: ms. */
      cacheMs: 10 * 60_000,
      /** Most song texts kept. */
      cacheEntries: 300,
      /** A service does not wait longer than this for the text of a song (it opens without it). Unit: ms. */
      setlistWaitMs: 8_000,
    },
    download: {
      /** Largest file downloaded unless the caller sets another limit. Unit: bytes. */
      maxFileBytes: 50 * 1024 * 1024,
      /** Time limit of a download including redirects. Unit: ms. */
      timeoutMs: 30_000,
      /** Most redirects followed. */
      maxRedirects: 3,
      /** Longest file URL accepted. Unit: characters. */
      maxUrlLength: 2000,
    },
    /** Largest JSON request body accepted. Unit: bytes. */
    maxJsonBytes: 1024 * 1024,
    branding: {
      /** The church name read from ChurchTools is remembered this long. Unit: ms. */
      successCacheMs: 60 * 60 * 1000,
      /** After a failed read, ChurchTools is not asked again for this long. Unit: ms. */
      failureCacheMs: 60 * 1000,
      /** Time limit for reading the church name. Unit: ms. */
      timeoutMs: 5_000,
      /** Largest answer read. Unit: bytes. */
      maxBytes: 256 * 1024,
      /** Longest church name kept. Unit: characters. */
      maxNameLength: 200,
    },
    /** Page cues for EventSong (src/lib/server/page-cue.ts). */
    pageCue: pageCueLimits,
    /** Sessions EventSong's server hands over (handed-login.ts). maxFailed: refused, per address in ten minutes. */
    handedLogin: { maxJsonBytes: 16 * 1024, maxCookieChars: 8 * 1024, maxCookies: 30, maxFailed: 30 },
    /** Longest user name or password accepted at sign-in. Unit: characters. */
    maxLoginFieldLength: 200,
  },
} as const;
