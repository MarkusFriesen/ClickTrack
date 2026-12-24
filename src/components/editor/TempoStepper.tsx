'use client';

import { IconMinus, IconPlus } from '@/components/shared/Icons';
import { TempoField } from './TempoField';

/** A tempo with one BPM down and up beside it. `dim`: the value is not the section's own. */
export function TempoStepper({
  value,
  dim,
  disabled,
  labels,
  onValue,
}: {
  value: number;
  dim: boolean;
  disabled?: boolean;
  labels: { field: string; down: string; up: string };
  onValue: (bpm: number) => void;
}) {
  return (
    <div className="sh-stepper">
      <button
        className="step"
        disabled={disabled}
        onClick={() => onValue(Math.round(value) - 1)}
        aria-label={labels.down}
      >
        <IconMinus size={22} />
      </button>
      <TempoField value={value} dim={dim} disabled={disabled} label={labels.field} onValue={onValue} />
      <button
        className="step"
        disabled={disabled}
        onClick={() => onValue(Math.round(value) + 1)}
        aria-label={labels.up}
      >
        <IconPlus size={22} />
      </button>
    </div>
  );
}
