'use client';

import { useI18n } from '@/lib/i18n';
import type { RecorderState } from './useRecorder';

/**
 * The line under the heading: what to do, then what the last tap captured ("Chorus from bar 43 · Pre-Chorus 6 bars").
 */
export function RecorderCapture({ recorder }: { recorder: RecorderState }) {
  const { t, section, plural } = useI18n();
  const { phase, mode, sections, result } = recorder;
  if (phase === 'ready')
    return <span className="dim">{mode === 'one' ? t('rec_hint_one') : t('rec_hint_countin')}</span>;
  if (phase === 'done') return <span className="dim">{result.length ? t('rec_unsaved') : t('rec_empty')}</span>;
  const last = sections[sections.length - 1];
  const prev = sections[sections.length - 2];
  if (!last) return null;
  return (
    <>
      <b>{section(last.kind, last.n)}</b>
      <span className="dim">{t('rec_fromBar', { bar: last.startBar })}</span>
      {prev && (
        <>
          <span className="sep" aria-hidden>
            ·
          </span>
          <span className="dim">
            {section(prev.kind, prev.n)}: {plural('bars', prev.bars)}
          </span>
        </>
      )}
    </>
  );
}
