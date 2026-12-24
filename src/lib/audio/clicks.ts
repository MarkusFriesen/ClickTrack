// The click sound: two short recorded samples (public/clicks), a high one for the bar accent and a lower one for
// the beat; the quiet 8th-note click is the beat sample played softer. Until they are decoded (or if they cannot
// be), play() returns false and the engine falls back to its synthesized click.

import { appConfig } from '../app-config';

export const CLICK_SAMPLE_URL = '/clicks/';

export class ClickSounds {
  private ctx: AudioContext | null = null;
  private beat: AudioBuffer | null = null;
  private accent: AudioBuffer | null = null;
  private loading: Promise<void> | null = null;

  /** Also called with a new context when the engine replaces an interrupted one: decoded samples carry over. */
  attach(ctx: AudioContext): void {
    this.ctx = ctx;
  }

  /** Loads the samples once. Safe to call often; never rejects. */
  ready(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || (this.beat && this.accent)) return Promise.resolve();
    this.loading ??= this.load(ctx).finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async load(ctx: AudioContext): Promise<void> {
    const decode = async (name: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(`${CLICK_SAMPLE_URL}${name}.wav`);
        if (!res.ok) return null;
        return await ctx.decodeAudioData(await res.arrayBuffer());
      } catch {
        return null;
      }
    };
    const [beat, accent] = await Promise.all([decode('beat'), decode('accent')]);
    this.beat ??= beat;
    this.accent ??= accent;
  }

  /** level: 2 = bar accent, 1 = beat, 0 = subdivision. False when the samples are not there (yet). */
  play(time: number, level: 0 | 1 | 2, destination: AudioNode): boolean {
    const buffer = level === 2 ? this.accent : this.beat;
    if (!buffer || !this.ctx) return false;
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = appConfig.playback.clickSample.gains[level];
    src.connect(gain).connect(destination);
    src.start(Math.max(time, this.ctx.currentTime));
    return true;
  }
}

/** A synthesized click, for as long as the recorded samples are not there. */
export function playSynthClick(ctx: AudioContext, time: number, level: 0 | 1 | 2, destination: AudioNode): void {
  const cfg = appConfig.playback.click;
  const osc = ctx.createOscillator(),
    gain = ctx.createGain();
  osc.frequency.value = cfg.frequencies[level];
  gain.gain.setValueAtTime(cfg.gains[level], time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + cfg.decaySeconds);
  osc.connect(gain).connect(destination);
  osc.start(time);
  osc.stop(time + cfg.stopSeconds);
}
