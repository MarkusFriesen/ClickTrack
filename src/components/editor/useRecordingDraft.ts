'use client';

import { useState } from 'react';
import { type RecordDraft, deleteDraft, loadDraft, takeApplyRequest } from '@/lib/client/recordDraft';
import type { SetlistSong, SongDetail } from '@/lib/types';
import { type EditedTrack, type TrackEdit, editedTrack } from './useTrackEdit';

/** A live recording of this song kept on the device (see Recorder), inserted or waiting to be. */
export function useRecordingDraft(song: SetlistSong | undefined, edit: TrackEdit) {
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [inserted, setInserted] = useState(false);

  const insertOver = (d: RecordDraft, base: EditedTrack) => {
    edit.insertRecording(d, base);
    setInserted(true);
  };
  /** The track on screen is no longer the recording: sections were generated or loaded over it. */
  const detach = () => {
    setInserted(false);
    edit.forgetRecording();
  };
  const drop = () => {
    if (!song) return;
    void deleteDraft(song.songId, song.arrangementId);
    setDraft(null);
  };

  return {
    draft,
    inserted,
    detach,
    /** Looks for a recording once the song is loaded (detail null: the load failed). */
    find: async (detail: SongDetail | null, isCurrent: () => boolean) => {
      if (!song) return;
      const found = await loadDraft(song.songId, song.arrangementId);
      if (!isCurrent()) return;
      setDraft(found);
      detach();
      // coming from "Check in the editor": insert it at once; otherwise it waits for a tap
      if (!found || !takeApplyRequest(song.songId, song.arrangementId)) return;
      insertOver(found, editedTrack(detail ? detail.track : song.track, detail?.ctBpm, detail?.ctMeter));
    },
    insert: () => {
      if (draft) insertOver(draft, { rows: edit.rows, bpm: edit.bpm, meter: edit.meter });
    },
    undo: () => {
      edit.undoRecording();
      setInserted(false);
    },
    discard: drop,
    /** The track was saved: a recording that is in it is no longer needed. */
    saved: () => {
      if (inserted) {
        drop();
        detach();
      }
    },
  };
}

export type RecordingDraft = ReturnType<typeof useRecordingDraft>;
