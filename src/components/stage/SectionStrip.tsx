'use client';

import { useEffect, useRef } from 'react';
import { IconPlus } from '@/components/shared/Icons';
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
  onTrack,
}: {
  track: Track | null;
  current: number;
  startIndex: number;
  live: Frame | null;
  onTap: (index: number) => void;
  /** Opens the editor, where the sections are made. */
  onTrack?: () => void;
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
  if (!track) return <div className="strip strip-none" aria-hidden />;
  if (!track.sections.length) {
    if (!onTrack) return <div className="strip strip-none">{t('row_clickOnly')}</div>;
    return (
      <button className="strip strip-none strip-add" onClick={onTrack}>
        <IconPlus size={20} />
        {t('track_create')}
      </button>
    );
  }
  return (
    <nav ref={strip} className="strip" aria-label={t('sections')} data-tour="sections">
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
