/** Hub mode: phones joining with the code, and what a handed-over setlist may contain. Same for every deployment. */
export const hubLimits = {
  /** Wrong codes per device within `attemptWindowMs`. */
  maxFailedCodes: 20,
  attemptWindowMs: 10 * 60_000,
  /** Safety limit for the memory used by the counts. */
  maxAttemptKeys: 10_000,
  /** Largest setlist accepted. Unit: bytes. */
  maxJsonBytes: 4 * 1024 * 1024,
  maxSongs: 200,
  maxLinks: 100,
  /** Per song: sections of its text, lines of one section, other languages. */
  maxBlocks: 300,
  maxLines: 2000,
  maxTranslations: 10,
  /** Longest single text, such as a title or a line. Unit: characters. */
  maxTextChars: 4000,
  /** The browser asks again this often whether a page may hand over. Unit: seconds. */
  preflightMaxAgeSeconds: 600,
} as const;
