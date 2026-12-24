'use client';

import { IconWand } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { hasSectionChanges } from '@/lib/track';
import { GeneratorResult } from './GeneratorResult';
import { LyricsField } from './LyricsField';
import { RecordingLinks } from './RecordingLinks';
import { TranscriptFields } from './TranscriptFields';
import type { Generator } from './useGenerator';
import type { SongDetailState } from './useSongDetail';
import type { TrackEdit } from './useTrackEdit';

/** The right side of the editor: generating the sections from lyrics and a transcript. */
export function GeneratorPanel({
  generator,
  songDetail,
  edit,
  online,
}: {
  generator: Generator;
  songDetail: SongDetailState;
  edit: TrackEdit;
  online: boolean;
}) {
  const { t } = useI18n();
  const { lyrics, lyricsBusy, result } = generator;
  return (
    <section className="editor-gen" aria-labelledby="gen-h">
      <h2 id="gen-h" className="editor-h">
        {t('gen_title')}
      </h2>
      <p className="hint">{t('gen_intro')}</p>
      <LyricsField generator={generator} detail={songDetail.detail} online={online} />
      <RecordingLinks songDetail={songDetail} online={online} />
      <TranscriptFields generator={generator} />
      <div className="editor-actions">
        <button
          className="btn primary"
          onClick={() => void generator.generate()}
          disabled={lyricsBusy || (!lyrics.trim() && !online)}
        >
          <IconWand size={20} />
          {t('gen_run')}
        </button>
        {edit.canUndoGenerated && (
          <button className="btn quiet" onClick={generator.undo}>
            {t('gen_undo')}
          </button>
        )}
      </div>
      {hasSectionChanges(edit.track) && <p className="hint">{t('gen_loses_changes')}</p>}
      {result && <GeneratorResult result={result} />}
      <details className="limits">
        <summary>{t('limits_title')}</summary>
        <p>{t('limits_1')}</p>
        <p>{t('limits_2')}</p>
        <p>{t('limits_3')}</p>
        <p>{t('limits_4')}</p>
      </details>
    </section>
  );
}
