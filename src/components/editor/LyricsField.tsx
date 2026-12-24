'use client';

import { IconDownload } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import type { SongDetail } from '@/lib/types';
import type { Generator } from './useGenerator';

/** The lyrics the sections are generated from, and where they came from. */
export function LyricsField({
  generator,
  detail,
  online,
}: {
  generator: Generator;
  detail: SongDetail | null;
  online: boolean;
}) {
  const { t } = useI18n();
  let source = t('gen_lyrics_none');
  if (detail?.lyricsSource) source = t('gen_lyrics_from', { file: detail.lyricsSource });
  else if (detail?.lyricsStatus === 'failed') source = t('gen_lyrics_failed');
  return (
    <>
      <label className="field">
        <span>{t('gen_lyrics')}</span>
        <textarea
          className="textarea"
          value={generator.lyrics}
          onChange={(e) => generator.setLyrics(e.target.value)}
          placeholder={t('gen_lyrics_ph')}
          spellCheck={false}
        />
      </label>
      <div className="editor-actions" style={{ paddingTop: 0 }}>
        <button
          className="btn small"
          onClick={() => void generator.fetchLyrics()}
          disabled={generator.lyricsBusy || !online}
        >
          <IconDownload size={18} />
          {generator.lyricsBusy ? t('busy') : t('gen_lyrics_load')}
        </button>
      </div>
      <p className="hint">{source}</p>
    </>
  );
}
