'use client';

import { useEffect } from 'react';
import { Sheet } from '@/components/shared/Sheet';
import type { Row } from '@/lib/editor-rows';
import { useI18n } from '@/lib/i18n';
import type { Ramp, Track } from '@/lib/track';
import { SheetCopy } from './SheetCopy';
import { SheetEnding } from './SheetEnding';
import { SheetMeter } from './SheetMeter';
import { SheetPicks } from './SheetPicks';
import { SheetTempo } from './SheetTempo';
import { SheetTransition } from './SheetTransition';
import { type SectionSheetState, type SheetGroupProps, RAMP_GROUP_ID } from './section-sheet-state';

/** Space kept above the group that is scrolled to (the sheet's own head). */
const SCROLL_MARGIN = 56;

/** One section's own tempo, time and gradual change. */
export function SectionSheet({
  track,
  rows,
  sheet,
  onTrack,
  onEndRamp,
  onClose,
}: {
  /** The track as played (minimal); rows: as edited, for the end tempo that may still equal the section's. */
  track: Track;
  rows: readonly Row[];
  sheet: SectionSheetState;
  onTrack: SheetGroupProps['onTrack'];
  /** The last section's gradual change as set, also when it would change nothing yet (null: none). */
  onEndRamp: (ramp: Ramp | null) => void;
  onClose: () => void;
}) {
  const { t, section, plural } = useI18n();
  const { index, focus, picks, copy } = sheet;
  const s = track.sections[index];

  // opened from the transition line: start at "Transition" / "Ending"
  useEffect(() => {
    if (focus !== 'ramp') return;
    const group = document.getElementById(RAMP_GROUP_ID);
    const panel = group?.closest('.sheet');
    if (group && panel) panel.scrollTop = group.offsetTop - SCROLL_MARGIN;
  }, [focus]);

  if (!s) return null;
  const group = { track, index, onTrack };
  const last = index === track.sections.length - 1;
  return (
    <Sheet
      title={section(s.kind, s.n)}
      sub={t('sh_part', { n: index + 1, bars: plural('bars', s.bars) })}
      onClose={onClose}
      closeLabel={t('close')}
    >
      <div className="section-sheet">
        {picks.length > 0 && <SheetPicks {...group} picks={picks} />}
        <SheetTempo {...group} />
        <SheetMeter {...group} />
        {last ? (
          <SheetEnding track={track} index={index} entered={rows[index]?.ramp} onEndRamp={onEndRamp} />
        ) : (
          <SheetTransition {...group} />
        )}
        {copy && <SheetCopy {...group} />}
      </div>
    </Sheet>
  );
}
