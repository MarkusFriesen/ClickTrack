'use client';

import { IconEarlier, IconLater, IconRecordDot, IconStop } from '@/components/shared/Icons';
import { RepeatButton } from '@/components/shared/RepeatButton';
import { useI18n } from '@/lib/i18n';
import type { RecorderState } from './useRecorder';

/** Record and Done, with the click nudged earlier or later on both sides while recording. */
export function RecorderTransport({ recorder }: { recorder: RecorderState }) {
  const { t } = useI18n();
  const { start, finish, nudge } = recorder;
  const recording = recorder.phase === 'live';
  const press = recording ? finish : start;
  const label = recording ? t('rec_done') : t('rec_start');
  return (
    <div className="transport-wrap">
      <div className="rail" />
      <div className="transport rec" data-tour="rec-button">
        {recording && (
          <RepeatButton className="tbtn" onStep={() => nudge(-1)} label={t('rec_nudge_earlier')}>
            <IconEarlier size={28} />
          </RepeatButton>
        )}
        {/* taken when pressed, not when let go: this moment is beat one (a click without a pointer is the keyboard) */}
        <button
          className="tbtn main"
          style={{ color: 'var(--ink)' }}
          aria-label={label}
          onPointerDown={(e) => {
            if (e.button === 0) press(e.timeStamp);
          }}
          onClick={(e) => {
            if (e.detail === 0) press(e.timeStamp);
          }}
        >
          {recording ? <IconStop size={34} /> : <IconRecordDot size={40} />}
        </button>
        {recording && (
          <RepeatButton className="tbtn" onStep={() => nudge(1)} label={t('rec_nudge_later')}>
            <IconLater size={28} />
          </RepeatButton>
        )}
      </div>
      <div className="tlabels" aria-hidden>
        {recording && <span>{t('rec_nudge_earlier')}</span>}
        <span className="main">{label}</span>
        {recording && <span>{t('rec_nudge_later')}</span>}
      </div>
    </div>
  );
}
