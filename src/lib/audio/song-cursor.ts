import { CUE_LEAD_BARS, nextPartStart, type Section } from '../track';

/**
 * Where a playing song is, counted in whole bars: the section and the bar in it, the jump that was asked for, the
 * endless click, and which cue is due. Moved on once per bar line; tempo and sound are the scheduler's business.
 */
export class SongCursor {
  /** Index of the current section; the number of sections once the song is over. */
  index = 0;
  /** 1-based bar in the section (0 before its first bar line). */
  bar = 0;
  /** Endless click: stay in the current section. */
  hold = false;
  /** The section that was tapped, until the jump lands. */
  pending: number | null = null;
  /** The latest section announced automatically. */
  private autoCued: number | null = null;
  /** Bars left until an announced jump lands. */
  private cueBars = 0;

  reset(index: number, hold: boolean): void {
    this.index = index;
    this.bar = 0;
    this.hold = hold;
    this.autoCued = null;
    this.clearCues();
  }

  clearCues(): void {
    this.pending = null;
    this.cueBars = 0;
  }

  /** The song is not simply playing on: it stays in the section, or a jump was asked for. */
  get detained(): boolean {
    return this.hold || this.pending !== null;
  }

  /**
   * The section shown as cued: the tapped one, else the next one when an automatic cue has been spoken for it. That
   * cue is void once the endless click is switched on: the song stays where it is.
   */
  get cued(): number | null {
    if (this.pending !== null) return this.pending;
    if (this.hold) return null;
    // cues may run ahead across short sections
    return this.autoCued !== null && this.autoCued > this.index ? this.index + 1 : null;
  }

  /** Cue section i on the next bar line and jump there CUE_LEAD_BARS later. Same index again cancels. */
  jumpTo(index: number): void {
    if (this.cueBars) return;
    this.pending = this.pending === index ? null : index;
  }

  /**
   * Going on with the song after the endless click: the next part is cued like a tap (spoken on the next bar, starts
   * two bars later), past empty sections, which would start without a word; the click stays endless until then. In the
   * last part the song plays on from here: after the last section it ends at the bar line.
   */
  releaseHold(sections: readonly Section[]): void {
    const next = nextPartStart(sections, this.index);
    if (next !== null) {
      if (this.pending === null && !this.cueBars) this.pending = next;
      return;
    }
    this.bar = Math.min(this.bar, sections[this.index].bars);
    this.hold = false;
  }

  /**
   * On to the next bar line: a jump lands, or the next section starts when this one is over. False: the song is over.
   */
  nextBar(sections: readonly Section[]): boolean {
    if (this.cueBars > 0 && --this.cueBars === 0 && this.pending !== null) this.land(this.pending);
    this.bar++;
    // endless click: count bars on, never advance or end
    if (this.hold || this.bar <= sections[this.index].bars) return true;
    if (this.index + 1 >= sections.length && this.pending !== null) {
      this.bar = sections[this.index].bars; // last section: wait on its last bar for the jump that was asked for
      return true;
    }
    this.index++;
    this.bar = 1;
    return this.index < sections.length;
  }

  private land(index: number): void {
    this.index = index;
    this.bar = 0;
    this.pending = null;
    this.autoCued = null; // sections after the landing point are cued afresh
    this.hold = false; // a jump leaves the endless click
  }

  /** The section to announce on this bar line, or null: the tapped one, else the next one when it is near. */
  takeCue(sections: readonly Section[]): number | null {
    if (this.cueBars > 0) return null;
    if (this.pending !== null) {
      this.cueBars = CUE_LEAD_BARS;
      return this.pending;
    }
    const target = this.hold ? null : this.automaticCue(sections); // endless click: only a tapped section is cued
    if (target !== null) this.autoCued = target;
    return target;
  }

  /**
   * Automatic cue CUE_LEAD_BARS ahead of the next section start, counted in bars across short sections. One cue word
   * per bar line, nearest section first; a section already less than CUE_LEAD_BARS away is cued at the first bar line
   * there is.
   */
  private automaticCue(sections: readonly Section[]): number | null {
    let away = sections[this.index].bars - this.bar + 1; // bars until section index + 1 starts
    for (let j = this.index + 1; j < sections.length && away <= CUE_LEAD_BARS; j++) {
      if (j > (this.autoCued ?? -1)) return j;
      away += sections[j].bars;
    }
    return null;
  }
}
