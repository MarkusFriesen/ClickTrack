import type { SongLyrics } from './generate/lyrics';
import type { ClickLevel, MeterName, Track } from './track';

export interface SessionUser {
  id: number;
  firstName: string;
  lastName: string;
}

/** GET /api/auth/me?optional */
export interface MeResponse {
  /** null = signed out */
  user: SessionUser | null;
  /** The server is set up to turn pages in EventSong. */
  eventSong: boolean;
  /** The server runs in hub mode (HUB_MODE=offline). */
  hub?: true;
}

/** null = signed out, undefined = not known yet (or offline). */
export type AuthState = SessionUser | null | undefined;

export type LoginResponse = { status: 'success'; user: SessionUser } | { status: 'totp' };

export interface CtEvent {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
}

/** A service in the list, with how many songs its agenda has (always at least one). */
export interface CtEventSummary extends CtEvent {
  songs: number;
}

/** Where a song's track came from. */
export type TrackSource =
  | 'saved' // edited and saved in this app (SQLite store) for this arrangement
  | 'otherArrangement' // saved in this app for another arrangement of the same song; used until this one is saved
  | 'churchtools' // not saved yet: BPM/meter from the arrangement, no sections (plays as a plain click)
  | 'empty'; // nothing known yet

export interface SetlistSong {
  /** Position in the agenda (1-based, songs only). */
  position: number;
  songId: number;
  arrangementId: number;
  title: string;
  arrangement: string;
  /** Key of the arrangement as noted in ChurchTools, if any. */
  key: string | null;
  track: Track | null;
  source: TrackSource;
  /** Recording links of the arrangement (e.g. YouTube), for the track editor. */
  links: { title: string; url: string }[];
  /**
   * May this person change the track (upload right for the song in ChurchTools)? Missing in copies saved on the
   * device by an earlier version; the server checks on every change anyway.
   */
  canEdit?: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  /** Click every 8th note (saved per song; default on). */
  eighths: boolean;
  /** Count-in bars for this song; null = the player's default (menu). */
  countIn: 0 | 1 | 2 | null;
  /** Accent / normal / mute per 8th-note tick of the bar (saved per song); null = first accented, the rest normal. */
  clicks: ClickLevel[] | null;
  /**
   * The text of the song's SongBeamer file. This app does not show it; it goes with the setlist to EventSong's server
   * and to the hub. null: ChurchTools has none. Missing: it could not be loaded, or the copy on the device is from an
   * earlier version.
   */
  lyrics?: SongLyrics | null;
}

/** A deleted track that was brought back. */
export interface RestoredTrack {
  track: Track;
  updatedAt: string;
  updatedBy: string;
}

export interface Setlist {
  event: CtEvent;
  songs: SetlistSong[];
  fetchedAt: string;
}

export interface SongDetail {
  songId: number;
  arrangementId: number;
  title: string;
  arrangement: string;
  key: string | null;
  ctBpm: number | null;
  ctMeter: MeterName | null;
  links: { title: string; url: string }[];
  /** Lyrics structure parsed from the arrangement's SongBeamer file, if there is one. */
  lyrics: { label: string; lines: string[] }[] | null;
  lyricsSource: string | null;
  /**
   * ok: text loaded; missing: no .sng on any arrangement; failed: a .sng exists but could not be downloaded or read.
   */
  lyricsStatus: 'ok' | 'missing' | 'failed';
  /** May this person change the track? As in SetlistSong. */
  canEdit: boolean;
  track: Track | null;
  source: TrackSource;
  updatedAt: string | null;
  updatedBy: string | null;
  eighths: boolean;
  countIn: 0 | 1 | 2 | null;
  /** Accent / normal / mute per 8th-note tick of the bar (saved per song); null = first accented, the rest normal. */
  clicks: ClickLevel[] | null;
}
