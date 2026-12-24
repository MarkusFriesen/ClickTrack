'use client';

import { useEffect, useRef } from 'react';
import type { Frame } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import { type Track, partOf, trackParts } from '@/lib/track';
import { SectionPlate } from './SectionPlate';

/**
 * The song from left to right, one plate per part (a section with the empty ones after it). Where they do not all fit,
 * the strip can be swiped, and it follows the part that plays.
 */
export function SectionStrip({
  track,
  current,
  startIndex,
  live,
  onTap,
}: {
  track: Track | null;
  current: number;
  startIndex: number;
  live: Frame | null;
  onTap: (index: number) => void;
}) {
  const { t } = useI18n();
  const strip = useRef<HTMLElement>(null);
  const parts = track ? trackParts(track) : [];
  const at = partOf(parts, current);
  useEffect(() => {
    const nav = strip.current;
    const plate = nav?.children[at] as HTMLElement | undefined;
    if (nav && plate) nav.scrollLeft = plate.offsetLeft - (nav.clientWidth - plate.offsetWidth) / 2;
  }, [track, at]);
  if (!track?.sections.length) {
    return (
      <div className="strip strip-none" aria-hidden>
        <span>{track ? t('row_clickOnly') : t('row_noTrack')}</span>
      </div>
    );
  }
  return (
    <nav ref={strip} className="strip" aria-label={t('sections')}>
      {parts.map((part, i) => (
        <SectionPlate
          key={part.start}
          track={track}
          part={part}
          state={i - at}
          cued={live?.cuedIndex === part.start}
          isStart={!live && startIndex > 0 && part.start === startIndex}
          live={live}
          onTap={() => onTap(part.start)}
        />
      ))}
    </nav>
  );
}
