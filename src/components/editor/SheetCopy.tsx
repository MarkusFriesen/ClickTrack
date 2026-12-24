'use client';

import { NUM_MARK, WithNum } from '@/components/shared/WithNum';
import { useI18n } from '@/lib/i18n';
import { applyToSameKind, hasOwnValues, sameKindSections, sectionBpm, sectionMeter } from '@/lib/track';
import type { SheetGroupProps } from './section-sheet-state';

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Takes this section's values over to the sections of its kind that still follow the song. */
export function SheetCopy({ track, index, onTrack }: SheetGroupProps) {
  const { t, section, plural } = useI18n();
  const s = track.sections[index];
  const { targets, kept } = sameKindSections(track, index);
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
      <p className="hint lead">
        {ready ? (
          <>
            <WithNum text={plural('sh_copy_hint', targets.length, { values: NUM_MARK })}>
              {`${Math.round(sectionBpm(track, index))} · ${sectionMeter(track, index)}`}
            </WithNum>
            {kept.length > 0 && ` ${capitalized(plural('sh_copy_kept', kept.length, { list: list(kept) }))}`}
          </>
        ) : (
          t('sh_copy_first')
        )}
      </p>
    </div>
  );
}
