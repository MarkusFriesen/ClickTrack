'use client';

import { useRef, useState } from 'react';
import { ApiError, api } from '@/lib/client/api';
import { useI18n } from '@/lib/i18n';
import type { SetlistSong, SongDetail } from '@/lib/types';
import { apiErrorText } from './api-error-text';

/** The song as the server has it: track, lyrics from ChurchTools and recording links. */
export function useSongDetail(song: SetlistSong | undefined, loaded?: SongDetail | null) {
  const { t } = useI18n();
  /** Loaded before the editor opened: good for the first load only. */
  const handedOver = useRef(loaded);
  const [detail, setDetail] = useState<SongDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [linksBusy, setLinksBusy] = useState(false);
  const [linksError, setLinksError] = useState<string | null>(null);

  return {
    detail,
    loadError,
    /** Loads the song; null (and loadError set) when that failed. */
    load: async (): Promise<SongDetail | null> => {
      if (!song) return null;
      try {
        const d = handedOver.current ?? (await api.song(song.songId, song.arrangementId));
        handedOver.current = null;
        setLoadError(null);
        setDetail(d);
        return d;
      } catch (err) {
        setLoadError(err instanceof ApiError && err.status === 0 ? t('needsNetwork') : t('error_generic'));
        return null;
      }
    },
    /** Downloads the song again for its lyrics (.sng), without touching the track on screen. */
    reloadLyrics: async (): Promise<SongDetail | null> => {
      if (!song) return null;
      try {
        const d = await api.song(song.songId, song.arrangementId);
        setDetail(d);
        return d;
      } catch {
        setLoadError(t('needsNetwork'));
        return null;
      }
    },
    linksBusy,
    linksError,
    /**
     * Reads the recording links again (a link added in ChurchTools a moment ago) without touching the edits on this
     * screen.
     */
    reloadLinks: async () => {
      if (!song) return;
      setLinksBusy(true);
      setLinksError(null);
      try {
        const d = await api.song(song.songId, song.arrangementId);
        setDetail((prev) => (prev ? { ...prev, links: d.links } : prev));
      } catch (err) {
        setLinksError(apiErrorText(err, t, t('error_generic')));
      } finally {
        setLinksBusy(false);
      }
    },
    patch: (values: Partial<SongDetail>) => setDetail((d) => (d ? { ...d, ...values } : d)),
  };
}

export type SongDetailState = ReturnType<typeof useSongDetail>;
