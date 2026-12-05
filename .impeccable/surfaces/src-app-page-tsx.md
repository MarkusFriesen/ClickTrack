---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: []
---

# Surface: ClickTrack app (stage player, setlist, track editor)

Mode: Operate. Primary use: phone on a music stand during a service, dark stage, one hand. Secondary: laptop, track editing before the week.

Audience and job: worship band musicians start a song's click track, follow beat, bar and cues, jump sections, go to the next song in one tap; the setlist preparer corrects tempo, meter, sections and bar counts, generating them from the lyrics structure and a pasted transcript.

Constraints: works offline once an event is opened; big touch targets; nothing flashy on stage (no glow, strobe or busy animation); English base, German translation.

## Direction contract

THESIS: The setlist is the church hymn board. It refuses the category default of a near-black metronome screen with one blue accent and rounded cards: the ground is stained oak, every number a player reads is a white enamel plate slotted into the board, and a brass rail divides the board from what is playing.

OWN-WORLD: Oak ground #1c1712, board #2a2219, groove #3a2f23; white enamel plates #efe9dc with oak ink; brass #c9a45c for the accent beat, the rail and cue brackets; one warm red #d9553f only for stop/destructive. Barlow Condensed for plates and numerals (tabular), Barlow for text. Plates are rectangles with 4-6px corners, no shadows; grooves are 1-2px oak lines. Two-value stage readouts (Ikeda raise): enamel on oak, no mid-grey type while playing.

STORY: A musician opens Sunday's event once at home, sees the board with every song's tempo and meter plates, presses play, hears the count-in, sees beat plates light, the section name and bar, the next cue in brass brackets, and after the song ends the next song is already slotted in; one tap plays it. The preparer opens a song, pastes a transcript, sees which bar counts were measured, inferred or guessed, corrects them and saves.

FIRST VIEWPORT: Phone 390x844. Top 52px: event name and date, menu button. Beat plates row (96px tall, 1 per beat; accent beat carries a brass > mark; lit plate = enamel, unlit = groove outline) with an 8th-note tick row below. Current section in 56px condensed, bar x / y right-aligned; next cue in brass [ brackets ]. Section strip 44px, widths proportional to bars, current plate enamel with a brass band at the playing bar (Labanotation raise), cued plate bracketed (Centre-rail raise). Brass rail. Board panel: setlist rows 52px with number plate, title, BPM and meter plates; the current song is the only full-contrast row, others one value down, played songs struck (Streaming + Centre-rail raises). Bottom transport 132px on oak behind a brass rail: previous 68px, play/stop 92px enamel, next 68px.

FORM: Hymn Board (Liedtafel with slide-in numeral plates), position 3 of my ordered list; seed:977c7d86a2b05967. Signature move: when the song changes, the tempo and meter plates slide out and the next song's plates slide in vertically like plates changed on a hymn board (220ms, no overshoot, off under reduced motion).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
