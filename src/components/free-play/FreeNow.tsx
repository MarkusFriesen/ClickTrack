'use client';

import { useI18n } from '@/lib/i18n';
import type { FreeClickState } from './useFreeClick';

/** The current section with its bar (or the count-in), and the section cued next. */
export function FreeNow({ click }: { click: FreeClickState }) {
  const { t, section } = useI18n();
  const { live, kind, cued, playing } = click;
  return (
    <>
      <div className="now">
        <h1>{section(kind)}</h1>
        <div className="where">
          <small>{live?.countIn ? t('countIn') : t('bar')}</small>
          <span className="num">{live?.countIn ? 1 - live.bar : live ? live.bar : '–'}</span>
        </div>
      </div>
      <p className="next">
        {cued ? (
          <>
            <span className="br">[</span>
            <b>{section(cued)}</b>
            <span>{t('cue_jump')}</span>
            <span className="br">]</span>
          </>
        ) : (
          <span>{playing ? t('free_cueHint') : t('free_startHint')}</span>
        )}
      </p>
    </>
  );
}
