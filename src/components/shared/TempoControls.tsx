'use client';

import type { Dispatch, SetStateAction } from 'react';
import { useTapTempo } from '@/lib/client/useTapTempo';
import { useI18n } from '@/lib/i18n';
import { clampBpm } from '@/lib/track';
import { BpmField } from './BpmField';
import { IconMinus, IconPlus } from './Icons';
import { RepeatButton } from './RepeatButton';

/** Tempo by hand: slower and faster (held down they repeat), typed, or tapped. */
export function TempoControls({ bpm, setBpm }: { bpm: number; setBpm: Dispatch<SetStateAction<number>> }) {
  const { t } = useI18n();
  const tap = useTapTempo(setBpm);
  return (
    <div className="tempo" data-tour="set-tempo">
      <RepeatButton className="step" onStep={(n) => setBpm((b) => clampBpm(b - n))} label={t('tempo_down')}>
        <IconMinus />
      </RepeatButton>
      <BpmField bpm={bpm} onChange={setBpm} />
      <RepeatButton className="step" onStep={(n) => setBpm((b) => clampBpm(b + n))} label={t('tempo_up')}>
        <IconPlus />
      </RepeatButton>
      <button className="btn" onClick={tap} style={{ minHeight: 56 }}>
        {t('tap')}
      </button>
    </div>
  );
}
