'use client';

import { useI18n } from '@/lib/i18n';
import { METERS, type MeterName, durationSeconds, formatDuration, totalBars } from '@/lib/track';
import type { RecorderState } from './useRecorder';

/** The current section with its bar; before the start the first section and the time, at the end the length. */
export function RecorderHeading({ recorder }: { recorder: RecorderState }) {
  const { t, section, plural } = useI18n();
  const { phase, live, bpm, meter, setMeter, first, sections, curIndex, result } = recorder;

  if (phase === 'done') {
    return (
      <div className="now">
        <h1>{plural('rec_sections', result.length)}</h1>
        <div className="where">
          <small>{plural('bars', totalBars({ sections: result }))}</small>
          <span className="num">{formatDuration(durationSeconds({ bpm, meter, sections: result }))}</span>
        </div>
      </div>
    );
  }
  if (phase === 'ready') {
    return (
      <div className="now">
        <h1>{section(first)}</h1>
        <div className="where">
          <label className="rec-meter">
            <small>{t('meter')}</small>
            <select
              className="num"
              value={meter}
              onChange={(e) => setMeter(e.target.value as MeterName)}
              aria-label={t('meter')}
            >
              {METERS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    );
  }
  const cur = sections[curIndex];
  return (
    <div className="now">
      <h1>{cur ? section(cur.kind, cur.n) : section(first)}</h1>
      <div className="where">
        <small>{live?.countIn ? t('countIn') : t('bar')}</small>
        <span className="num">{live?.countIn ? 1 - live.bar : cur && live ? live.bar - cur.startBar + 1 : 1}</span>
      </div>
    </div>
  );
}
