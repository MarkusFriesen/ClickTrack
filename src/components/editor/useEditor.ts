'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { setDeletedTrack } from '@/lib/client/deletedTrack';
import { useI18n } from '@/lib/i18n';
import type { SetlistSong, SongDetail } from '@/lib/types';
import { apiErrorText } from './api-error-text';
import { useGenerator } from './useGenerator';
import { useRecordingDraft } from './useRecordingDraft';
import { useSongClick } from './useSongClick';
import { useSongDetail } from './useSongDetail';
import { useTrackEdit } from './useTrackEdit';

/** Everything the track editor works on for one song, and loading, saving and resetting it. */
export function useEditor(
  song: SetlistSong | undefined,
  onSaved: (patch: Partial<SetlistSong>) => void,
  loaded?: SongDetail | null,
) {
  const { t } = useI18n();
  const edit = useTrackEdit();
  const click = useSongClick(song, onSaved);
  const songDetail = useSongDetail(song, loaded);
  const recording = useRecordingDraft(song, edit);
  const generator = useGenerator(songDetail, edit, recording.detach);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = async () => {
    const d = await songDetail.load();
    if (d) {
      click.show(d);
      edit.load(d.track, d.ctBpm, d.ctMeter);
      generator.showLyricsOf(d);
      edit.markSaved();
    } else if (song) edit.load(song.track);
    return d;
  };

  // async fetch per song, then the recording kept on the device for it (if any)
  useEffect(() => {
    if (!song) return;
    let current = true;
    void load().then((d) => recording.find(d, () => current));
    return () => {
      current = false;
    };
  }, [song?.songId, song?.arrangementId]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!song) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { track } = edit;
      const { updatedAt, updatedBy } = await api.saveTrack(song.songId, song.arrangementId, track);
      const saved = { track, source: 'saved', updatedAt, updatedBy } as const;
      onSaved(saved);
      setDeletedTrack(null); // a new track is saved: the deleted one can no longer take its place
      edit.markSaved();
      recording.saved();
      songDetail.patch(saved);
    } catch (err) {
      setSaveError(apiErrorText(err, t, `${t('save_failed')} ${err instanceof Error ? err.message : ''}`));
    } finally {
      setSaving(false);
    }
  };

  const resetToChurchTools = async () => {
    if (!song || !window.confirm(t('reset_confirm'))) return;
    setSaveError(null);
    try {
      await api.resetTrack(song.songId, song.arrangementId);
      setDeletedTrack({ songId: song.songId, arrangementId: song.arrangementId, title: song.title, at: Date.now() });
      const d = await load();
      recording.detach();
      if (d) onSaved({ track: d.track, source: d.source, updatedAt: null, updatedBy: null });
    } catch (err) {
      setSaveError(apiErrorText(err, t, t('error_generic')));
    }
  };

  return { edit, click, songDetail, recording, generator, saving, saveError, save, resetToChurchTools };
}

export type EditorState = ReturnType<typeof useEditor>;
