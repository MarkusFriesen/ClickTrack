'use client';

import { useI18n } from '@/lib/i18n';
import { applyToSameKind, hasOwnValues, sameKindSections } from '@/lib/track';
import type { SheetGroupProps } from './section-sheet-state';

/** Takes this section's values over to the sections of its kind that still follow the song. */
export function SheetCopy({ track, index, onTrack }: SheetGroupProps) {
  const { t, section } = useI18n();
  const s = track.sections[index];
  const { targets } = sameKindSections(track, index);
  const others = track.sections.flatMap((x, j) => (j !== index && x.kind === s.kind ? [j] : []));
  const ready = hasOwnValues(s) && targets.length > 0;
  /** Section numbers as they read in the table: "2, 4 and 6". */
  const list = (l: number[]) => {
    const last = l[l.length - 1] + 1;
    return l.length === 1
      ? t('sh_list_one', { last })
      : t('sh_list_other', {
          list: l
            .slice(0, -1)
            .map((j) => j + 1)
            .join(', '),
          last,
        });
  };
  return (
    <div className="group" id="sh-copy">
      <div>
        <button className="btn" disabled={!ready} onClick={() => onTrack(applyToSameKind(track, index), true)}>
          {t('sh_copy', { list: list(targets.length ? targets : others), kind: section(s.kind) })}
        </button>
      </div>
    </div>
  );
}
