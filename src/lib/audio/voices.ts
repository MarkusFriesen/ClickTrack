// Spoken words: count-in numbers and section names. Built in: the team's own voice, the numbers 1-8
// (public/voices/count) and the section names (public/voices/sections), each split from one recording by
// scripts/split-countdown.mjs. A word that is missing there is spoken by "Nova" (Kokoro TTS af_nova,
// Apache 2.0, public/voices/nova). Recordings loaded on a device replace any word on that device.

import { SECTION_KINDS } from '../track';
import { appConfig } from '../app-config';
import { idbDelete, idbGetAll, idbPut } from '../client/idb';

export const VOICE_WORDS = ['1', '2', '3', '4', '5', '6', '7', '8', ...SECTION_KINDS] as const;
export const BUILT_IN_VOICE_URL = '/voices/nova/';
/** The team's own count-in numbers and section names; Nova's word is the fallback when a file is missing. */
export const COUNT_VOICE_URL = '/voices/count/';
export const SECTION_VOICE_URL = '/voices/sections/';
const isNumber = (word: string) => /^[1-8]$/.test(word);
/**
 * manifest.json of a folder of the team's voice: seconds from each file's start to its vowel, which goes on the beat.
 */
interface VoiceManifest {
  beatOffset?: Record<string, number>;
}

const NUMBER_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  eins: '1',
  zwei: '2',
  drei: '3',
  vier: '4',
  fuenf: '5',
  funf: '5',
  sechs: '6',
  sieben: '7',
  acht: '8',
};

/** offset: seconds skipped at the start; lead: seconds of the file played before the beat (soft consonants). */
interface Voice {
  buffer: AudioBuffer;
  offset: number;
  lead: number;
  own: boolean;
}
interface StoredRecording {
  word: string;
  fileName: string;
  bytes: ArrayBuffer;
}

/** Maps a file name ("Pre-Chorus.wav", "one.m4a", "3.wav") to the word it should replace, or null. */
export function wordForFileName(fileName: string): string | null {
  let name = fileName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');
  name = NUMBER_WORDS[name] ?? name;
  return (VOICE_WORDS as readonly string[]).includes(name) ? name : null;
}

/** Seconds of leading silence, so the word lands on the beat. */
function leadingSilence(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  let first = 0;
  while (first < data.length && Math.abs(data[first]) < peak * 0.04) first++;
  return Math.max(0, first / buffer.sampleRate - 0.004);
}

export class VoiceBank {
  private ctx: AudioContext | null = null;
  private voices = new Map<string, Voice>();
  private loading: Promise<void> | null = null;
  private loaded = false;
  /** The last word played with cutPrevious, so the next such word can fade it out. */
  private lastCuttable: { src: AudioBufferSourceNode; gain: GainNode; ctx: AudioContext } | null = null;
  gain: number = appConfig.playback.voiceGain;

  /** Also called with a new context when the engine replaces an interrupted one: decoded words carry over. */
  attach(ctx: AudioContext): void {
    // a load the old context did not finish cannot be trusted to (it is being closed): load again on the new one
    if (this.ctx && this.ctx !== ctx && !this.loaded) this.loading = null;
    this.ctx = ctx;
  }

  /** Loads the built-in voice and stored recordings once. Safe to call often. */
  ready(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    this.loading ??= this.loadAll().then(() => {
      if (ctx === this.ctx) this.loaded = true;
    });
    return this.loading;
  }

  private async loadAll(): Promise<void> {
    const ctx = this.ctx!;
    const manifest = (url: string): Promise<VoiceManifest | null> =>
      fetch(`${url}manifest.json`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    const [count, sections] = await Promise.all([manifest(COUNT_VOICE_URL), manifest(SECTION_VOICE_URL)]);
    const decode = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      return ctx.decodeAudioData(await res.arrayBuffer());
    };
    await Promise.all(
      VOICE_WORDS.map(async (word) => {
        try {
          let voice: Voice;
          const folder = isNumber(word) ? COUNT_VOICE_URL : SECTION_VOICE_URL;
          const lead = (isNumber(word) ? count : sections)?.beatOffset?.[word];
          if (typeof lead === 'number') {
            try {
              voice = {
                buffer: await decode(`${folder}${word}.wav`),
                offset: 0,
                lead: Math.min(0.3, Math.max(0, lead)),
                own: false,
              };
            } catch {
              voice = { buffer: await decode(`${BUILT_IN_VOICE_URL}${word}.wav`), offset: 0, lead: 0, own: false };
            }
          } else {
            voice = { buffer: await decode(`${BUILT_IN_VOICE_URL}${word}.wav`), offset: 0, lead: 0, own: false };
          }
          if (!this.voices.get(word)?.own) this.voices.set(word, voice);
        } catch {
          /* missing word: it simply is not spoken */
        }
      }),
    );
    const stored = await idbGetAll<StoredRecording>('recordings').catch(() => []);
    for (const rec of stored) {
      try {
        const buffer = await ctx.decodeAudioData(rec.bytes.slice(0));
        this.voices.set(rec.word, { buffer, offset: leadingSilence(buffer), lead: 0, own: true });
      } catch {
        /* undecodable: ignore */
      }
    }
  }

  /**
   * Plays a word so its vowel lands on `time`. cutPrevious: the previous word played with cutPrevious fades out
   * where this one starts (count-in numbers on quick 8ths would otherwise run into each other).
   */
  play(word: string, time: number, destination: AudioNode, cutPrevious = false): void {
    const voice = this.voices.get(word);
    const ctx = this.ctx;
    if (!voice || !ctx) return;
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = voice.buffer;
    gain.gain.value = this.gain;
    src.connect(gain).connect(destination);
    // start early by the word's lead so its vowel lands on the beat; if that moment has passed, skip into the file
    const when = time - voice.lead,
      now = ctx.currentTime;
    const start = Math.max(when, now);
    if (when >= now) src.start(when, voice.offset);
    else src.start(now, voice.offset + (now - when));
    if (!cutPrevious) return;
    const prev = this.lastCuttable;
    if (prev && prev.ctx === ctx) {
      const fade = appConfig.playback.voiceCutFadeSeconds;
      prev.gain.gain.setValueAtTime(this.gain, Math.max(now, start - fade));
      prev.gain.gain.linearRampToValueAtTime(0, Math.max(now, start));
      try {
        prev.src.stop(Math.max(now, start) + 0.01);
      } catch {
        /* already stopped */
      }
    }
    this.lastCuttable = { src, gain, ctx };
  }

  /** Stores recordings in IndexedDB (they work offline) and uses them from now on. */
  async addRecordings(files: File[]): Promise<{ added: string[]; skipped: string[] }> {
    const added: string[] = [],
      skipped: string[] = [];
    for (const file of files) {
      const word = wordForFileName(file.name);
      if (!word || file.size > 5_000_000) {
        skipped.push(file.name);
        continue;
      }
      try {
        const bytes = await file.arrayBuffer();
        if (this.ctx) {
          const buffer = await this.ctx.decodeAudioData(bytes.slice(0));
          this.voices.set(word, { buffer, offset: leadingSilence(buffer), lead: 0, own: true });
        }
        await idbPut('recordings', { word, fileName: file.name, bytes } satisfies StoredRecording, word);
        added.push(word);
      } catch {
        skipped.push(file.name);
      }
    }
    return { added, skipped };
  }

  async removeRecordings(): Promise<void> {
    const stored = await idbGetAll<StoredRecording>('recordings').catch(() => []);
    await Promise.all(stored.map((r) => idbDelete('recordings', r.word)));
    this.loading = null;
    for (const [word, v] of this.voices) if (v.own) this.voices.delete(word);
    await this.ready();
  }

  /** Which words currently use the team's own recordings (reads storage; works before audio is unlocked). */
  async ownWords(): Promise<string[]> {
    const stored = await idbGetAll<StoredRecording>('recordings').catch(() => []);
    return stored.map((r) => r.word);
  }
}
