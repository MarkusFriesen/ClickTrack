import { audioEnvironment } from './recover';

/** The sound log keeps this many lines. */
const MAX_LINES = 80;

/** What the audio output did lately, with the time. Shown in the menu ("Ton-Diagnose"). */
export class AudioLog {
  private readonly entries: string[] = [];

  note(text: string): void {
    const d = new Date();
    const time = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
    this.entries.push(`${time}.${String(d.getMilliseconds()).padStart(3, '0')} ${text}`);
    if (this.entries.length > MAX_LINES) this.entries.shift();
  }

  /** Oldest first, with a first line saying where the app runs. */
  lines(): string[] {
    return [audioEnvironment(), ...this.entries];
  }
}
