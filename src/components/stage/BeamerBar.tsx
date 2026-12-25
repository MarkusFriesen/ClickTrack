'use client';

import { BeamerSlide } from '@/components/shared/BeamerSlide';
import { useShownCue } from '@/lib/client/useShownCue';
import { useI18n } from '@/lib/i18n';
import type { SetlistSong } from '@/lib/types';
import type { Beamer } from './useBeamer';

/** While the beamer is in use: what it shows, the slides by hand, and black. */
export function BeamerBar({ beamer: { show, status }, song }: { beamer: Beamer; song?: SetlistSong }) {
  const { t, section } = useI18n();
  const { state, open, full, blocked } = status;
  const cue = useShownCue(state.cues);
  const shown = cue && song?.track?.sections[cue.section];
  let where = t('beamer_blank');
  if (state.black) where = t('beamer_black');
  else if (cue?.of && shown) where = `${section(shown.kind, shown.n)} · ${cue.slide + 1}/${cue.of}`;
  return (
    <section className="beamer-bar" aria-label={t('beamer')}>
      <div className={`beamer-preview${state.black ? ' dark' : ''}`} aria-hidden="true">
        <BeamerSlide state={state} />
      </div>
      <p className="beamer-info">
        <b>{where}</b>
        {!open && t(blocked ? 'beamer_blocked' : 'beamer_closed')}
        {open && !full && t('beamer_move')}
      </p>
      <div className="beamer-buttons">
        {!open && (
          <button className="btn small primary" onClick={() => void show.open()}>
            {t('beamer_start')}
          </button>
        )}
        <button className="btn small" onClick={() => show.step(-1)} disabled={!show.canStep(-1)}>
          {t('beamer_prev')}
        </button>
        <button className="btn small" onClick={() => show.step(1)} disabled={!show.canStep(1)}>
          {t('beamer_next')}
        </button>
        <button className="btn small" aria-pressed={state.black} onClick={() => show.toggleBlack()}>
          {t('beamer_black')}
        </button>
        <button className="btn small quiet" onClick={() => show.close()}>
          {t('beamer_close')}
        </button>
      </div>
    </section>
  );
}
