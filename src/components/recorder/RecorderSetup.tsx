'use client';

import { Segmented } from '@/components/shared/Segmented';
import { TempoControls } from '@/components/shared/TempoControls';
import { useI18n } from '@/lib/i18n';
import type { RecorderState, StartMode } from './useRecorder';

/** Before recording: the tempo, and how the click starts. */
export function RecorderSetup({ recorder }: { recorder: RecorderState }) {
  const { t } = useI18n();
  return (
    <>
      <TempoControls bpm={recorder.bpm} setBpm={recorder.setBpm} />
      <div className="rec-mode" data-tour="rec-mode">
        <Segmented<StartMode>
          label={t('rec_start_label')}
          value={recorder.mode}
          onChange={recorder.setMode}
          options={[
            { value: 'one', label: t('rec_start_one') },
            { value: 'countin', label: t('rec_start_countin') },
          ]}
        />
      </div>
    </>
  );
}
