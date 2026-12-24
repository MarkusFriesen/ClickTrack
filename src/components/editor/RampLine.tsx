'use client';

import { IconRampDown, IconRampUp } from '@/components/shared/Icons';
import { NUM_MARK, WithNum } from '@/components/shared/WithNum';
import { useI18n } from '@/lib/i18n';
import type { RampInfo } from '@/lib/track';

/**
 * A gradual change under its row: "slower to 56 · over the last 2 bars". Without one (last row): offers the end
 * slow-down.
 */
export function RampLine({ ramp, onOpen }: { ramp: RampInfo | null; onOpen: () => void }) {
  const { t, plural } = useI18n();
  if (!ramp) {
    return (
      <button className="c-ramp quiet" onClick={onOpen}>
        <IconRampDown size={20} strokeWidth={2.2} />
        <span>{t('ramp_end_offer')}</span>
      </button>
    );
  }
  const direction = t(ramp.faster ? 'ramp_faster' : 'ramp_slower');
  const target = ramp.end ? ` ${t('ramp_to')} ${Math.round(ramp.to)}` : '';
  return (
    <button
      className="c-ramp"
      onClick={onOpen}
      aria-label={`${direction}${target} · ${plural('ramp_last', ramp.bars)}. ${t('change')}`}
    >
      {ramp.faster ? <IconRampUp size={20} strokeWidth={2.2} /> : <IconRampDown size={20} strokeWidth={2.2} />}
      <span>
        {direction}
        {ramp.end && (
          <>
            {' '}
            {t('ramp_to')} <span className="plate">{Math.round(ramp.to)}</span>
          </>
        )}{' '}
        <span className="keep">
          ·{' '}
          {ramp.bars === 1 ? (
            t('ramp_last_one')
          ) : (
            <WithNum text={t('ramp_last_other', { count: NUM_MARK })}>{ramp.bars}</WithNum>
          )}
        </span>
      </span>
    </button>
  );
}
