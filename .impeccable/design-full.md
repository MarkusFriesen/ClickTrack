---
name: ClickTrack
description: A church hymn board for click tracks; oak ground, white enamel numeral plates, a brass rail.
colors:
  oak: "#1c1712"
  board: "#2a2219"
  board-raised: "#33291e"
  groove: "#3a2f23"
  groove-strong: "#574634"
  enamel: "#efe9dc"
  enamel-pressed: "#fffaf0"
  enamel-dim: "#bdb3a2"
  enamel-faint: "#a0967f"
  ink: "#1c1712"
  brass: "#c9a45c"
  brass-deep: "#8a6a2a"
  stop: "#d9553f"
  error-text: "#f0a090"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(48px, 9dvh, 76px)"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(44px, 7dvh, 60px)"
    fontWeight: 700
    lineHeight: 0.9
    letterSpacing: "0.005em"
  title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1
  plate:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.4
  body-small:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.08em"
rounded:
  small: "3px"
  plate: "5px"
  round: "50%"
spacing:
  gap-tight: "6px"
  gap: "10px"
  gutter: "16px"
  section: "18px"
components:
  button-primary:
    backgroundColor: "{colors.enamel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.small}"
    padding: "0 18px"
    height: "48px"
  button-primary-active:
    backgroundColor: "{colors.enamel-pressed}"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.enamel}"
    rounded: "{rounded.small}"
    padding: "0 18px"
    height: "48px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.enamel-dim}"
    padding: "0 18px"
    height: "48px"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.stop}"
    rounded: "{rounded.small}"
  transport-main:
    backgroundColor: "{colors.enamel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.round}"
    size: "96px"
  transport-side:
    backgroundColor: "{colors.board}"
    textColor: "{colors.enamel}"
    rounded: "{rounded.round}"
    size: "72px"
  beat-plate:
    backgroundColor: "transparent"
    textColor: "{colors.groove-strong}"
    typography: "{typography.display}"
    rounded: "{rounded.plate}"
  beat-plate-lit:
    backgroundColor: "{colors.enamel}"
    textColor: "{colors.ink}"
  numeral-plate:
    backgroundColor: "transparent"
    textColor: "{colors.enamel-dim}"
    typography: "{typography.plate}"
    rounded: "{rounded.small}"
  numeral-plate-on:
    backgroundColor: "{colors.enamel}"
    textColor: "{colors.ink}"
  segment:
    backgroundColor: "transparent"
    textColor: "{colors.enamel-dim}"
    rounded: "{rounded.small}"
    padding: "0 14px"
    height: "44px"
  segment-selected:
    backgroundColor: "{colors.enamel}"
    textColor: "{colors.ink}"
  input:
    backgroundColor: "{colors.oak}"
    textColor: "{colors.enamel}"
    rounded: "{rounded.small}"
    padding: "10px 12px"
    height: "48px"
  sheet:
    backgroundColor: "{colors.board}"
    textColor: "{colors.enamel}"
    padding: "8px 16px 20px"
---

# Design System: ClickTrack

## Overview

**Creative North Star: "The Hymn Board"**

ClickTrack is a church hymn board (Liedtafel) carried onto a dark stage. The ground is stained oak, every number a player reads is a white enamel plate slotted into the board, and a 3px brass rail divides what is playing from the setlist below it. The world rejects the category default of a near-black metronome screen with one blue accent and rounded cards: there is no blue, no card stack, no glow.

The stage readout is two-valued. While playing, the things that matter are enamel on oak or oak ink on enamel; one value down (enamel-dim) is the only step allowed for secondary text, and the faint value is reserved for small labels on the board. Brass is a marker, not a fill: the accent-beat mark, cue brackets, the rail, the playhead in the section strip, focus. Warm red appears only for stop and destructive actions.

Density follows the stand: big, high-contrast plates and a thumb-reach transport on the phone; on a laptop the play column grows into its space beside the board, and the editor becomes a working table.

**Key Characteristics:**
- Oak, board and groove tones as the only surfaces; depth by tone, never shadow.
- Enamel plates (Barlow Condensed, tabular) carry every number: beats, bars, tempo, meter, song index.
- Brass marks position and emphasis; it never fills a large area.
- Lighting is instant; only going dark fades.
- The plate change: outgoing plates slide up out of their slot, incoming ones slide in from below.

## Colors

A warm, dark wood palette with one enamel value for everything read, one brass for markers, and one red for stop.

### Primary
- **White Enamel** (enamel): the lit beat plate, the current song's plates, the main transport button, selected segments, primary buttons, primary text on oak.
- **Hymn-Board Brass** (brass): the rail under the top bar and above the transport, the sheet's top edge, the accent-beat `>` mark, cue brackets `[ ]`, the playhead line in the section strip, cued-section outline, links, focus ring, text selection, caret, checkbox accent.

### Secondary
- **Tarnished Brass** (brass-deep): brass that sits on enamel: the accent mark on a lit plate and the cue outline on the current strip plate.
- **Stop Red** (stop): stop and destructive actions only (danger menu items and buttons).

### Neutral
- **Stained Oak** (oak): page ground, transport band, input wells, and the ink on enamel (ink is the same value, named for its role).
- **Board** (board): the setlist panel, sheets, banners, strip plates at rest, cue grid buttons, side transport buttons, the playing row in the editor table.
- **Raised Board** (board-raised): pressed state of side transport buttons.
- **Groove** (groove): 1px row dividers and unlit plate outlines; the oak line between slots.
- **Deep Groove** (groove-strong): button, field and segment strokes; the numeral on an unlit beat plate; played strip sections.
- **Enamel, One Down** (enamel-dim): secondary text, non-current setlist rows, unselected segment and plate numerals, field labels, hints.
- **Faint Enamel** (enamel-faint): small labels on the board only (group labels, table headers, row subtitles, placeholders, the struck-through line on played songs).
- **Pressed Enamel** (enamel-pressed): active state of enamel buttons.
- **Error Text** (error-text): inline form errors, a lightened stop red for legibility on oak.

### Named Rules
**The Two-Value Stage Rule.** Anything read while playing is enamel on oak or ink on enamel. No mid-grey type in the play column; secondary stage text steps down once to enamel-dim and no further.

**The Brass Is a Marker Rule.** Brass draws lines, marks and outlines (rail, brackets, accent mark, playhead, focus). It never fills a button, plate or panel.

**The Red Means Stop Rule.** Stop red is reserved for stop and destructive actions. It is never decoration or a second accent.

## Typography

**Display Font:** Barlow Condensed 600/700 (with Arial Narrow, sans-serif), self-hosted
**Body Font:** Barlow 400/500/600 (with system-ui, sans-serif), self-hosted

**Character:** a sign-painter's condensed numeral for the plates against a plain, sturdy grotesque for reading. Condensed is for numbers and names on the board; Barlow is for sentences and controls.

### Hierarchy
- **Display** (700, clamp(48px, 9dvh, 76px), 1; up to clamp(64px, 15dvh, 150px) on wide screens): beat plate numerals. Dense meters drop to clamp(36px, 7dvh, 56px).
- **Headline** (700, clamp(44px, 7dvh, 60px), 0.9; up to 96px wide): the current section name. Also the free-play BPM (64px) and page titles (40px).
- **Title** (700, 28px, 1): editor column headings; current bar readout (30px, 44px wide); event day numerals.
- **Plate** (600-700, 18-26px, 1, tabular): numerals inside plates and segments (song index, BPM, meter, section strip at 14px, segments at 18px).
- **Body** (400, 17px, 1.4): top bar title (600), setlist titles, menu items, toggles, the next-cue line; base text is 16px.
- **Body Small** (400-500, 13-15px): hints, field labels, subtitles, banners; long help text capped at 68ch.
- **Label** (600, 13px, 0.08em, uppercase): group labels in the menu sheet, the setlist board head, editor table headers (0.06em).

### Named Rules
**The Every-Number-Is-a-Plate Rule.** Numbers a player reads (beat, bar, BPM, meter, song index, section number) are set in Barlow Condensed with tabular figures, usually inside a plate.

**The Labels Name Groups Rule.** The uppercase tracked label only names a group of rows or controls (Setlist, Count-in, Voice, table columns). It never sits above a headline as a kicker.

## Layout

The phone stage is a fixed column that never scrolls as a page: top bar (56px min), beat plates, tick row, now-playing (section name left, bar x / y right), the next cue in brass brackets, the section strip (48px, widths proportional to bars), a brass rail, then the setlist board, which scrolls on its own. The transport is sticky at the bottom on oak behind its rail, respecting the safe-area inset.

- Side gutter 16px everywhere; plates and strip separated by 10px and 3px gaps; vertical steps of 4, 8, 10, 14 and 18px.
- Rows are 56px min (setlist), 72px (events), 52px (menu items and toggles); every touch target is at least 44px, transport buttons 72px and 96px.
- At 900px and up the stage splits into a play column and a 360-480px board column, divided by a vertical 3px brass rail. With 640px height or more, plates grow with the viewport and the strip drops down to sit by the transport.
- At 720px and up sheets become a 560px centered panel instead of a full-width bottom sheet.
- The editor is laptop first: two columns (1.15fr / 1fr, 40px gap) at 960px, max 1280px; below 600px its section table collapses into stacked grid rows. Content pages cap at 640px.

## Elevation & Depth

Flat. There are no drop shadows. Depth comes from tone (oak below board below enamel) and from the brass rail as a hard edge; the only overlay is the sheet over a warm scrim (rgb(10 8 6 / 0.6)). Inset strokes (box-shadow inset 2px) are used purely as outlines on strip and cue plates, never as lift.

### Named Rules
**The No-Lift Rule.** Nothing floats. A plate is lit, outlined or dark; it is never raised.

## Shapes

Rectangles with small corners: 3px for plates, buttons, segments, fields and strip sections; 5px for the large beat plates and step buttons. Strokes are 1.5-2px in groove tones; dividers are 1px groove lines; rails are 3px brass. Circles are reserved for the transport buttons, the 48px icon-button touch area and the toggle switch. Missing values use a dashed plate outline; "unchecked" tags use a dashed enamel-dim outline. Desktop sheets keep square corners.

## Components

### Buttons
Plain, sturdy, rectangular.
- **Shape:** slightly rounded (3px), 48px tall, 18px side padding; small variant 40px.
- **Primary:** enamel fill, ink text; pressed goes to enamel-pressed.
- **Outline (default):** transparent with a 1.5px deep-groove stroke and enamel text.
- **Quiet:** no stroke, enamel-dim text.
- **Danger:** outline with stop-red text.
- **Focus:** 2px brass outline, 2px offset, on every interactive element.

### Transport
The thumb-reach control band. A 96px enamel circle for play/stop flanked by 72px board circles with a 2px groove stroke for previous and next; solid glyph icons in ink or enamel. Pressed side buttons step to board-raised.

### Beat Plates
One plate per click that sounds as a beat: the quarters in x/4, every 8th in x/8 (6/8 shows six plates; all six click evenly, only the first is accented). Grid gaps 10px, 6px above four plates, 4px above six (smaller numerals). Unlit: 2px groove outline, deep-groove numeral. Lit: enamel fill and stroke, ink numeral. The first plate carries a brass `>` accent mark top-left (tarnished brass when lit). In x/4 a 4px tick row beneath shows the 8th-note grid (3px subdivisions); x/8 has no tick row, the plates are the 8ths. A plate lights instantly; going dark fades in 90ms linear.

### Numeral Plates
The board's unit: Barlow Condensed in a 1.5px groove outline, 3px corners. "On" is enamel fill with ink. Used for song index, BPM and meter in setlist rows, bar readouts, editor row indexes, and the two-plate wordmark.

### Section Strip
A row of board-colored 48px plates, widths proportional to bar counts. Current: enamel. Start point: 2px enamel-dim inset outline. Cued: 2px brass inset outline with brass text (tarnished brass on the current plate). Played: deep-groove text. A 3px brass playhead line marks the playing bar.

### Setlist Rows
Grid of index plate, title with subtitle, BPM plate and meter plate, separated by 1px groove lines. Only the current song is full contrast with lit plates; others are one value down; played songs are struck through in faint enamel.

### Segmented Choice
44px rectangles with a 1.5px deep-groove stroke and condensed 18px numerals; selected is enamel with ink. Used for count-in, meter and language.

### Toggle
52 x 30px pill track with a 1.5px deep-groove stroke and an enamel-dim knob; on, the track turns enamel and the knob ink, sliding in 160ms.

### Inputs / Fields
- **Style:** oak well, 1.5px deep-groove stroke, 3px corners, 48px min, brass caret; label above in body-small enamel-dim.
- **Focus:** stroke turns brass.
- **Big variant:** 28px bold, 56px tall, for tempo and meter in the editor.
- **Error:** error-text line below.

### Sheet
Bottom sheet on board with a 3px brass top edge, 88dvh max, groups divided by 1px groove lines and named by the uppercase label. Enters with a 220ms rise (24px) on phones only.

### Guided Tour
Explanations live here, not on the screens: no subtitle under a title, no help text under a control. Text on a screen is a label, a state, a warning or an error. A tour step is a board panel with a full 1.5px brass edge and small corners, no shadow, over a dimmed page: a condensed title with the step count at its right, one or two sentences, then "Skip tour" and "Back" as quiet buttons and one enamel button. The transport stays lit and usable throughout.

### Confidence Tag
How sure a generated bar count is: measured is an enamel fill, inferred a brass inset outline, guessed a dashed deep-groove outline.

### The Plate Change (signature motion)
When the song changes, the tempo and meter plates slide out of their slot upward and the next song's plates slide in from below: 220ms, cubic-bezier(0.16, 1, 0.3, 1), clipped by the slot, no fade, no overshoot. All motion is off under reduced motion.

## Do's and Don'ts

### Do:
- **Do** put every number a player reads on an enamel plate in Barlow Condensed with tabular figures.
- **Do** keep the stage two-valued: enamel on oak, ink on enamel, with enamel-dim as the only step down.
- **Do** use brass only as lines and marks: the 3px rail, cue brackets, the accent `>`, the playhead, outlines and focus.
- **Do** light plates instantly and let only the dark state fade (90ms linear).
- **Do** keep touch targets at 44px or more and the transport at 72px and 96px.
- **Do** change plates by sliding them through their slot (220ms, no overshoot), and turn motion off under reduced motion.

### Don't:
- **Don't** add drop shadows, glows or lifted cards; depth is tone and the brass rail.
- **Don't** fill a button, panel or plate with brass.
- **Don't** use stop red for anything but stop and destructive actions.
- **Don't** introduce blue or any second hue; the palette is oak, enamel, brass and stop red.
- **Don't** round plates beyond 5px; circles belong to the transport, icon-button touch areas and the toggle.
- **Don't** use the uppercase tracked label as a kicker above a headline; it only names groups.
- **Don't** strobe, pulse or animate anything busy on the stage.
