'use client';

import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';

/** Where the click is: the count-in counting down (2, 1), then bar x / y of the part. */
export function BarCount({
  frame,
  part,
}: {
  frame: Frame;
  /** The part that plays: the bar of it, and how many it has. None: click only. */
  part?: { bar: number; bars: number };
}) {
  const { t } = useI18n();
  let label = t('bar'),
    count: string | number = frame.bar;
  if (frame.countIn) {
    label = t('countIn');
    count = 1 - frame.bar;
  } else if (part && frame.hold) {
    label = t('endless');
    count = part.bar;
  } else if (part) count = `${part.bar} / ${part.bars}`;
  return (
    <>
      <small>{label}</small>
      <span className="num">{count}</span>
    </>
  );
}
