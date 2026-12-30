// The part of the product settings (app-config.ts) that is about page cues for EventSong. No imports.

/** When a cue is sent while a song plays (page-cue-tracker.ts). Unit: ms. */
export const pageCueTiming = {
  /** A new time for the next section is passed on when it differs by more than this. */
  materialMs: 250,
  /** While the tempo slides the time changes with every click: at most one cue for that in this time. */
  minGapMs: 250,
  /**
   * The same when only the plan after the next section has changed: devices need it when they lose the connection,
   * not right away. A small change of tempo adds up to seconds at the end of a song.
   */
  planGapMs: 1000,
  /** A cue goes out at least this often, and says so (PageCue.aliveMs); EventSong waits three times as long. */
  aliveMs: 4000,
  /** Room for a frame that comes a little late. */
  frameSlackMs: 250,
  /** The first cue after this time names the sections again, for whoever has missed the start of the song. */
  namesMs: 10_000,
} as const;

/** What a cue may contain, the same as in EventSong, and how many this server takes (server/page-cue.ts). */
export const pageCueLimits = {
  /** Time limit for passing a cue on; a later one would come too late anyway. Unit: ms. */
  timeoutMs: 2_000,
  /** Once ChurchTools has confirmed that a person sees an event, it is not asked again for this long. Unit: ms. */
  accessCacheMs: 5 * 60_000,
  /** Largest cue accepted. Unit: bytes. */
  maxJsonBytes: 16 * 1024,
  /** Most section names in a cue, as in EventSong; earlier versions of the app also name repeated sections. */
  maxSections: 200,
  /** Highest number a section can have, as in "Verse 2". */
  maxSectionNumber: 99,
  /** Highest place of a song in the agenda. */
  maxPosition: 1_000_000,
  /** Highest number of a cue within a run. */
  maxSeq: 1_000_000_000,
  /** Longest time until a section starts. Unit: ms. */
  maxAheadMs: 24 * 60 * 60_000,
  /** Cues one person may send: a second in the long run (the app sends about four at most), and at once. */
  perSecond: 10,
  burst: 20,
  /** Cues on their way to EventSong at the same time; more are dropped, they would come too late. */
  maxForwards: 8,
} as const;
