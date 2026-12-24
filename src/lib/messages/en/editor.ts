// English texts: the track editor and the generator.

export const editor = {
  // editor
  editor_track: 'Track',
  tempo: 'Tempo (BPM)',
  meter_simple: 'In {meter} the tempo counts quarter notes, {beats} beats per bar.',
  meter_compound:
    'In {meter} the tempo counts 8th notes (as in most metronome apps). All {clicks} 8ths click evenly, only the first is accented.',
  meter_compound_off:
    'In {meter} the tempo counts 8th notes (as in most metronome apps). With 8ths off only the {beats} main beats click (every third 8th).',
  eighths_song: '8th notes for this song (saved at once)',
  ct_has: 'ChurchTools: {bpm} BPM, {meter}.',
  source_saved: 'Saved by {who} on {date}.',
  source_ct:
    'Not saved yet: tempo and time come from ChurchTools. Sections exist only once you generate, record or enter them.',
  source_other:
    'This track was saved for another arrangement of the song and is used here until you save one of your own. Check it, then save to keep it for this arrangement.',
  source_empty: 'Nothing is known about this song yet. Enter the tempo, then generate or add the sections.',
  col_section: 'Section',
  col_number: 'No.',
  col_bars: 'Bars',
  col_actions: 'Actions',
  bars_less: 'One bar less',
  bars_more: 'One bar more',
  move_up: 'Move up',
  move_down: 'Move down',
  addSection: 'Add section',
  sections_empty:
    'No sections yet. Generate them from the lyrics or add them by hand. Saved without sections, the song plays as a plain click at this tempo.',
  preview: 'Preview',
  preview_from: 'Preview from {name}',
  reset: 'Remove saved track (use ChurchTools data again)',
  reset_confirm: 'Remove the saved track of this song? It falls back to the data from ChurchTools.',
  undo_deleted: 'Track of “{title}” deleted.',
  undo: 'Undo',
  undo_replaced: 'A new track was saved for this song in the meantime. The deleted one was not brought back.',
  undo_gone: 'The deleted track is no longer in the backup.',
  edit_notAllowed: 'Only people who may upload files for this song in ChurchTools can create or change its track.',
  discard_confirm: 'Leave without saving your changes?',
  save_failed: 'Could not save.',
  conf_measured: 'measured',
  conf_inferred: 'inferred',
  conf_guessed: 'guessed',
  conf_measured_hint: 'Start and end were both found in the transcript.',
  conf_inferred_hint: 'Only part of it was found; the rest was shared out by line count. Check it.',
  conf_guessed_hint: 'Estimated from the number of lyric lines. Check it.',
  // generator
  gen_title: 'Generate from lyrics and recording',
  gen_intro:
    'The section order comes from the lyrics. Bar counts come from when each section starts in the recording, read from its transcript. Every count says how sure it is.',
  gen_lyrics: 'Lyrics with section headings',
  gen_lyrics_ph: '[Verse 1]\nFirst line\nSecond line\n\n[Chorus]\n…',
  gen_lyrics_from:
    'Filled in from {file} in ChurchTools, in the sung order. Rename headings (e.g. split a Pre-Chorus off a verse) before generating.',
  gen_lyrics_load: 'Load text from ChurchTools',
  gen_lyrics_replace: 'Replace your edited text with the text from ChurchTools?',
  gen_lyrics_failed:
    'ChurchTools has a SongBeamer file for this song, but it could not be loaded. Try again, or paste the lyrics with headings like [Verse 1].',
  gen_lyrics_none:
    'No SongBeamer file in ChurchTools. Paste the lyrics with headings like [Verse 1], Chorus: or Strophe 2. Chord lines are ignored.',
  gen_recording: 'Recording',
  gen_noLink: 'No recording linked in ChurchTools.',
  gen_transcript: 'Transcript (optional)',
  gen_transcript_help:
    'On YouTube open the video, choose “…” → “Show transcript”, select all lines with their times and copy them, then tap “Paste transcript”. No audio is downloaded.',
  gen_openVideo: 'Open video',
  gen_paste: 'Paste transcript',
  gen_paste_done: 'Transcript pasted: {count} timed lines. Now tap “Generate sections”.',
  gen_paste_none:
    'The clipboard holds no transcript with times. On YouTube open “Show transcript”, copy all lines and tap again.',
  gen_paste_blocked: 'The browser does not allow pasting here. Press and hold in the field and choose “Paste”.',
  gen_downbeat: 'Bar 1 starts at',
  gen_end: 'Song ends at',
  gen_barsPerLine: 'Bars per line (no timing)',
  gen_run: 'Generate sections',
  gen_undo: 'Undo',
  gen_done: '{count} sections, {measured} measured from the transcript.',
  gen_matched_one: '{count} section found in the transcript',
  gen_matched_other: '{count} sections found in the transcript',
  warn_noTranscript: 'Without a transcript all bar counts are guesses from the number of lines.',
  warn_noMatches: 'No lyric line was found in the transcript. Is it the same song and language?',
  warn_splitInferred:
    'Some sections were not in the transcript (often the loud middle of a song). Their bars were shared out by line count.',
  warn_endUnknown: 'The end of the last section is unknown. Enter “Song ends at” or fix its bars by hand.',
  warn_orderMismatch: 'The transcript order does not match the lyrics order. Check the section order.',
  warn_timingOnly:
    'The transcript’s words do not match the lyrics (another language?). Sections were placed by timing, breaks and repeated choruses: check every count.',
  warn_extraRepeat:
    'The video sings a chorus more often than the lyrics list it. The repeat was added as a section of its own: remove it if you do not sing it.',
  limits_title: 'What this can and cannot do',
  limits_1: 'It needs a steady tempo: a recording that speeds up or slows down gives wrong counts.',
  limits_2:
    'Instrumental parts have no words, so intro, interludes and endings are measured only between sung lines, or guessed.',
  limits_3:
    'Automatic captions are unreliable in loud passages; singers often start a pickup just before the bar line (counts are rounded to the nearest bar).',
  limits_4:
    'Section names the chart does not print (like a Pre-Chorus inside a verse) have to be added in the lyrics headings. Always listen through once and correct by hand.',
};
