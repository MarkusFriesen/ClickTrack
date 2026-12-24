'use client';

import { useCallback, useState } from 'react';
import type { CountIn } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import { hasOwnValues } from '@/lib/track';
import { DraftNotice } from './DraftNotice';
import { SectionSheet } from './SectionSheet';
import { SectionTable } from './SectionTable';
import { SongFields } from './SongFields';
import { TrackActions } from './TrackActions';
import { TrackSourceLine } from './TrackSourceLine';
import { type SectionSheetState, openSectionSheet } from './section-sheet-state';
import type { EditorState } from './useEditor';

/** The left side of the editor: the track itself, song values above, sections below. */
export function TrackPanel({
  editor,
  online,
  playing,
  playingRow,
  defaultCountIn,
  onPreview,
  onStop,
  onRecord,
}: {
  editor: EditorState;
  online: boolean;
  playing: boolean;
  playingRow: number;
  defaultCountIn: CountIn;
  onPreview: (startIndex: number) => void;
  onStop: () => void;
  onRecord: () => void;
}) {
  const { t } = useI18n();
  const [revealed, setRevealed] = useState(false);
  const [sheet, setSheet] = useState<SectionSheetState | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const { edit, click, recording, saveError } = editor;
  const { detail, loadError } = editor.songDetail;
  const { track } = edit;
  return (
    <section className="editor-track" aria-labelledby="track-h">
      <h2 id="track-h" className="editor-h">
        {t('editor_track')}
      </h2>
      <TrackSourceLine detail={detail} />
      {loadError && (
        <p className="error" role="alert">
          {loadError}
        </p>
      )}
      <DraftNotice recording={recording} track={track} before={edit.beforeRecording} detail={detail} />
      <SongFields
        edit={edit}
        click={click}
        detail={detail}
        platesShown={revealed || track.sections.some(hasOwnValues)}
        playing={playing}
        defaultCountIn={defaultCountIn}
      />
      <SectionTable
        edit={edit}
        revealed={revealed}
        onReveal={setRevealed}
        playingRow={playingRow}
        onPreview={(i) => (playing ? onStop() : onPreview(i))}
        onOpenSheet={(i, focus) => setSheet(openSectionSheet(track, i, focus))}
      />
      <TrackActions
        track={track}
        playing={playing}
        onAdd={edit.add}
        onPlay={() => onPreview(0)}
        onStop={onStop}
        onRecord={onRecord}
      />
      {sheet && (
        <SectionSheet
          track={track}
          rows={edit.rows}
          sheet={sheet}
          onClose={closeSheet}
          onEndRamp={edit.setEndRamp}
          onTrack={(next, close) => {
            edit.changeTrack(next);
            if (close) closeSheet();
          }}
        />
      )}
      {saveError && (
        <p className="error" role="alert">
          {saveError}
        </p>
      )}
      {!online && <p className="hint">{t('needsNetwork')}</p>}
      {detail?.source === 'saved' && (
        <button className="btn quiet small" onClick={() => void editor.resetToChurchTools()} disabled={!online}>
          {t('reset')}
        </button>
      )}
    </section>
  );
}
