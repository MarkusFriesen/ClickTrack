'use client';

import { useI18n } from '@/lib/i18n';
import { type LiveSection } from '@/lib/record';
import { type Section, sectionShort } from '@/lib/track';
import type { RecorderState } from './useRecorder';

/** The recording from left to right, one plate per section; it grows while recording. */
export function RecorderStrip({ recorder }: { recorder: RecorderState }) {
  const { t, section } = useI18n();
  const { phase, live, curIndex } = recorder;
  if (phase === 'ready') return null;
  const recording = phase === 'live';
  const sections: (Section | LiveSection)[] = recording ? recorder.sections : recorder.result;
  if (sections.length === 0)
    return (
      <div className="strip strip-none rec-empty" aria-hidden>
        <span>{t('rec_strip_empty')}</span>
      </div>
    );
  return (
    <div
      className="strip rec"
      role="img"
      aria-label={sections.map((s) => `${section(s.kind, s.n)} ${s.bars}`).join(', ')}
    >
      {sections.map((s, i) => {
        const current = recording && i === curIndex;
        const pending = 'pending' in s && s.pending;
        return (
          <span
            key={i}
            className={`plate-s${current ? ' cur' : ''}${pending ? ' cued' : ''}`}
            style={{ flexGrow: Math.max(1, s.bars) }}
          >
            <span className="lbl">{sectionShort(s)}</span>
            {current && !live?.countIn && <span className="pos" />}
          </span>
        );
      })}
    </div>
  );
}
