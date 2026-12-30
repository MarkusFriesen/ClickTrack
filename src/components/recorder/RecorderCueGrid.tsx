'use client';

import { useI18n } from '@/lib/i18n';
import { SECTION_KINDS } from '@/lib/track';
import type { RecorderState } from './useRecorder';

/**
 * One button per section kind, taken when it is pressed, not when it is let go: that is the moment the section
 * starts.
 */
export function RecorderCueGrid({ recorder }: { recorder: RecorderState }) {
  const { t, section } = useI18n();
  const { phase, first, sections, curIndex, tap } = recorder;
  const current = phase === 'ready' ? first : sections[curIndex]?.kind;
  const pending = sections.find((s) => s.pending);
  return (
    <div className="cue-grid" data-tour="cue-grid" role="group" aria-label={t('sections')}>
      {SECTION_KINDS.map((k) => (
        <button
          key={k}
          className={`${k === current ? 'cur' : ''}${pending?.kind === k ? ' cued' : ''}`}
          onPointerDown={(e) => {
            if (e.button === 0) tap(k, e.timeStamp);
          }}
          onClick={(e) => {
            if (e.detail === 0) tap(k, e.timeStamp);
          }}
        >
          {section(k)}
        </button>
      ))}
    </div>
  );
}
