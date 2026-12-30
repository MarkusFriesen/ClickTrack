'use client';

import { IconPaste } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { type Generator, TRANSCRIPT_ID } from './useGenerator';

/** The recording's transcript with its times, and where the song starts and ends in it. */
export function TranscriptFields({ generator: g }: { generator: Generator }) {
  const { t } = useI18n();
  return (
    <>
      <label className="field">
        <span>{t('gen_transcript')}</span>
        <textarea
          id={TRANSCRIPT_ID}
          className="textarea"
          value={g.transcript}
          onChange={(e) => g.typeTranscript(e.target.value)}
          placeholder={'0:00\n[Music]\n0:19\n…'}
          spellCheck={false}
        />
      </label>
      <div className="editor-actions" style={{ paddingTop: 0 }}>
        <button className="btn small" onClick={() => void g.pasteTranscript()} disabled={g.lyricsBusy}>
          <IconPaste size={18} />
          {t('gen_paste')}
        </button>
      </div>
      {g.pasteNote && (
        <p className="hint" role="status">
          {g.pasteNote}
        </p>
      )}
      <details className="more">
        <summary>{t('gen_transcript_how')}</summary>
        <p>{t('gen_transcript_help')}</p>
      </details>
      <div className="gen-times">
        <label className="field">
          <span>{t('gen_downbeat')}</span>
          <input
            className="input num"
            value={g.downbeat}
            onChange={(e) => g.setDownbeat(e.target.value)}
            placeholder="0:03"
            inputMode="decimal"
          />
        </label>
        <label className="field">
          <span>{t('gen_end')}</span>
          <input
            className="input num"
            value={g.songEnd}
            onChange={(e) => g.setSongEnd(e.target.value)}
            placeholder="4:35"
            inputMode="decimal"
          />
        </label>
        <label className="field">
          <span>{t('gen_barsPerLine')}</span>
          <input
            className="input num"
            type="number"
            min={1}
            max={16}
            value={g.barsPerLine}
            onChange={(e) => g.setBarsPerLine(Number(e.target.value))}
          />
        </label>
      </div>
    </>
  );
}
