'use client';

import { useI18n } from '@/lib/i18n';
import { hasOwnValues } from '@/lib/track';
import { RevealPlates } from './RevealPlates';
import { SectionRow } from './SectionRow';
import type { SheetFocus } from './section-sheet-state';
import type { TrackEdit } from './useTrackEdit';

/** The sections of the track, one row each. */
export function SectionTable({
  edit,
  revealed,
  onReveal,
  playingRow,
  onPreview,
  onOpenSheet,
}: {
  edit: TrackEdit;
  /** The tempo and time plates were asked for (they always show once a section has values of its own). */
  revealed: boolean;
  onReveal: (revealed: boolean) => void;
  /** The row that plays now (-1: none). */
  playingRow: number;
  onPreview: (startIndex: number) => void;
  onOpenSheet: (index: number, focus: SheetFocus) => void;
}) {
  const { t } = useI18n();
  const { rows, track } = edit;
  const ownValues = track.sections.some(hasOwnValues);
  const platesShown = ownValues || revealed;
  return (
    <>
      {rows.length > 0 && !ownValues && <RevealPlates revealed={revealed} onChange={onReveal} />}
      <table className={`sections${platesShown ? ' tt-on' : ''}${revealed ? ' tt-in' : ''}`}>
        <thead>
          <tr>
            <th>#</th>
            <th>{t('col_section')}</th>
            <th>{t('col_number')}</th>
            <th>{t('col_bars')}</th>
            {platesShown && <th>{t('col_tt')}</th>}
            <th>
              <span className="sr-only">{t('col_actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody data-tour="rows">
          {rows.map((_, i) => (
            <SectionRow
              key={i}
              edit={edit}
              index={i}
              platesShown={platesShown}
              playing={i === playingRow}
              onPreview={() => onPreview(i)}
              onOpenSheet={(focus) => onOpenSheet(i, focus)}
            />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="hint" style={{ padding: '12px 0' }}>
          {t('sections_empty')}
        </p>
      )}
    </>
  );
}
