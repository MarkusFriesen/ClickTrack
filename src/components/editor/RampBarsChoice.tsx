'use client';

import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import type { RampBars } from '@/lib/track';

const CHOICES = [0, ...appConfig.limits.rampBarsChoices] as const;

/** Over how many bars the tempo changes; 0 (null) is `noneLabel`. Not longer than the section. */
export function RampBarsChoice({
  label,
  noneLabel,
  value,
  maxBars,
  disabled,
  onChange,
}: {
  label: string;
  noneLabel: string;
  value: number;
  maxBars: number;
  disabled?: boolean;
  onChange: (bars: RampBars | null) => void;
}) {
  const { plural } = useI18n();
  return (
    <div className="seg four" role="group" aria-label={label}>
      {CHOICES.map((b) => (
        <button
          key={b}
          aria-pressed={value === b}
          disabled={disabled || b > maxBars}
          onClick={() => onChange(b ? (b as RampBars) : null)}
        >
          {b ? plural('bars', b) : noneLabel}
        </button>
      ))}
    </div>
  );
}
