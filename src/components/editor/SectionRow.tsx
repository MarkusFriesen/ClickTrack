'use client';

import { IconDown, IconStop, IconTrash, IconUp } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import { type SectionKind, TRACK_SECTION_KINDS, sectionRamp } from '@/lib/track';
import { BarsField } from './BarsField';
import { RampLine } from './RampLine';
import { SectionValues } from './SectionValues';
import type { SheetFocus } from './section-sheet-state';
import type { TrackEdit } from './useTrackEdit';

/**
 * One section of the table, with a gradual change on a line of its own below it (the boundary into the next section).
 */
export function SectionRow({
  edit,
  index,
  platesShown,
  playing,
  onPreview,
  onOpenSheet,
}: {
  edit: TrackEdit;
  index: number;
  platesShown: boolean;
  playing: boolean;
  onPreview: () => void;
  onOpenSheet: (focus: SheetFocus) => void;
}) {
  const { t, section } = useI18n();
  const { rows, track } = edit;
  const row = rows[index];
  const last = index === rows.length - 1;
  const ramp = sectionRamp(track, index);
  // the last row always offers the end slow-down
  const rampLine = !!ramp || last;
  const playingClass = playing ? ' playing' : '';
  const preview = t('preview_from', { name: section(row.kind, row.n) });
  return (
    <>
      <tr className={`${platesShown ? 'tt-on' : ''}${rampLine ? ' has-ramp' : ''}${playingClass}`}>
        <td>
          <button
            className={`plate idx${playing ? ' on' : ''}`}
            onClick={onPreview}
            aria-label={preview}
            title={preview}
          >
            {playing ? <IconStop size={14} /> : index + 1}
          </button>
        </td>
        <td>
          <select
            className="select"
            value={row.kind}
            aria-label={t('col_section')}
            onChange={(e) => edit.change(index, { kind: e.target.value as SectionKind })}
          >
            {TRACK_SECTION_KINDS.map((k) => (
              <option key={k} value={k}>
                {section(k)}
              </option>
            ))}
          </select>
        </td>
        <td>
          <input
            className="input num"
            type="number"
            min={0}
            max={99}
            value={row.n ?? ''}
            placeholder="–"
            aria-label={t('col_number')}
            onChange={(e) => edit.change(index, { n: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })}
          />
        </td>
        <td>
          <BarsField row={row} onChange={(bars) => edit.change(index, { bars })} />
        </td>
        {platesShown && (
          <td className="tt">
            <SectionValues track={track} index={index} onOpen={onOpenSheet} />
          </td>
        )}
        <td className="row-actions">
          {/* one unit, so a narrow editor column can put move-up above move-down (see .updown) */}
          <span className="updown">
            <button
              className="icon-btn"
              onClick={() => edit.move(index, -1)}
              disabled={index === 0}
              aria-label={t('move_up')}
            >
              <IconUp size={20} />
            </button>
            <button
              className="icon-btn"
              onClick={() => edit.move(index, 1)}
              disabled={last}
              aria-label={t('move_down')}
            >
              <IconDown size={20} />
            </button>
          </span>
          <button className="icon-btn" onClick={() => edit.remove(index)} aria-label={t('remove')}>
            <IconTrash size={20} />
          </button>
        </td>
      </tr>
      {rampLine && (
        <tr className={`ramp-row${playingClass}`}>
          <td />
          <td colSpan={platesShown ? 5 : 4}>
            <RampLine ramp={ramp} onOpen={() => onOpenSheet('ramp')} />
          </td>
        </tr>
      )}
    </>
  );
}
