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

<!-- impeccable:design-map -->
Name: ClickTrack
Colors: primary: enamel #efe9dc; secondary: brass-deep #8a6a2a; neutral: oak #1c1712; primary: enamel-pressed #fffaf0; primary: brass #c9a45c; secondary: stop #d9553f; secondary: error-text #f0a090 (+7 more in the sidecar)
Fonts: Barlow Condensed (display, headline, title, plate); Barlow (body, body-small, label)
Type sizes: display clamp(48px, 9dvh, 76px), headline clamp(44px, 7dvh, 60px), title 28px, plate 24px, body 17px, body-small 14px, label 13px
Spacing: gap-tight 6px, gap 10px, gutter 16px, section 18px
Radius: small 3px, plate 5px, round 50%
North Star: "The Hymn Board"
Rules:
- The Two-Value Stage Rule. Anything read while playing is enamel on oak or ink on enamel.
- The Brass Is a Marker Rule. Brass draws lines, marks and outlines (rail, brackets, accent mark, playhead, focus).
- The Red Means Stop Rule. Stop red is reserved for stop and destructive actions.
- The Every-Number-Is-a-Plate Rule. Numbers a player reads (beat, bar, BPM, meter, song index, section number) are set in Barlow Condensed with tabular figures, usually inside a plate.
- The Labels Name Groups Rule. The uppercase tracked label only names a group of rows or controls (Setlist, Count-in, Voice, table columns).
- The No-Lift Rule. Nothing floats.
- The No-Subtitles Rule. No explaining line under a title or a control; the guided tour explains. Labels, states, warnings and errors stay.
Don't:
- Don't add drop shadows, glows or lifted cards; depth is tone and the brass rail.
- Don't fill a button, panel or plate with brass.
- Don't use stop red for anything but stop and destructive actions.
- Don't introduce blue or any second hue; the palette is oak, enamel, brass and stop red.
- Don't round plates beyond 5px; circles belong to the transport, icon-button touch areas and the toggle.
- Don't use the uppercase tracked label as a kicker above a headline; it only names groups.
- Don't strobe, pulse or animate anything busy on the stage.
Do:
- Do put every number a player reads on an enamel plate in Barlow Condensed with tabular figures.
- Do keep the stage two-valued: enamel on oak, ink on enamel, with enamel-dim as the only step down.
- Do use brass only as lines and marks: the 3px rail, cue brackets, the accent `>`, the playhead, outlines and focus.
- Do light plates instantly and let only the dark state fade (90ms linear).
- Do keep touch targets at 44px or more and the transport at 72px and 96px.
- Do change plates by sliding them through their slot (220ms, no overshoot), and turn motion off under reduced motion.
Components (14): Buttons, Transport, Beat Plates, Numeral Plates, Section Strip, Setlist Rows, Segmented Choice, Toggle, Sheet, Confidence Tag, Primary Button, Outline Button, Setlist Row, Text Field
Full: .impeccable/design-full.md (read a section when you need its detail)
