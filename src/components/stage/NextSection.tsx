'use client';

import type { ReactNode } from 'react';
import type { Frame } from '@/lib/audio/types';
import { enginePending } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { type Track, barsBefore, partOf, sectionChange, sectionRamp, trackParts } from '@/lib/track';
import { ChangePlates } from './ChangePlates';

/**
 * One readout: [ Chorus  in 6 bars ], with the values that change between name and rest: [ Chorus 96 3/4 in 4 bars ].
 */
const bracket = (name: string, rest: string, plates?: ReactNode) => (
  <>
    <span className="br" aria-hidden>
      [
    </span>
    <b>{name}</b>
    {plates}
    <span className="rest">{rest}</span>
    <span className="br" aria-hidden>
      ]
    </span>
  </>
);

/** What comes after the current part. Its empty sections are not named; a switch in them is a dot on the strip. */
export function NextSection({ track, curIndex, frame }: { track: Track; curIndex: number; frame: Frame | null }) {
  const { t, section, plural } = useI18n();
  const { sections } = track;
  const parts = trackParts(track);
  const at = partOf(parts, curIndex);
  const part = parts[at];
  const nameOf = (i: number) => section(sections[i].kind, sections[i].n);

  if (!part) return <span className="rest dim">{t('noSections')}</span>;
  const plates = (to: number) => <ChangePlates track={track} from={part.start} to={to} />;
  const following = parts[at + 1]?.start ?? null;
  if (!frame) {
    return (
      <span className="rest dim">
        {following === null ? (
          t('lastSection')
        ) : (
          <>
            {t('then', { name: nameOf(following) })}
            {plates(following)}
          </>
        )}
      </span>
    );
  }

  const pending = enginePending();
  if (pending !== null && sections[pending]) {
    const { bpm, meter } = sectionChange(track, part.start, pending);
    const changes = bpm !== null || meter !== null;
    return bracket(nameOf(pending), changes ? t('cue_jump_short') : t('cue_jump'), plates(pending));
  }
  if (frame.hold) return bracket(t('endless'), t('endless_hint'));
  // bars until the next part starts (during the count-in: the rest of the count-in plus this part)
  const rest = part.bars - barsBefore(track, part, curIndex);
  const left = frame.countIn ? 1 - frame.bar + rest : rest - frame.barInSection + 1;
  const target = pending ?? following;
  if (target !== null) return bracket(nameOf(target), plural('cue_in', left), plates(target));
  const end = sectionRamp(track, sections.length - 1);
  return bracket(
    t('end'),
    plural('cue_in', left),
    end?.end && (
      <span className="cps">
        <span className="cp" aria-label={t('st_end_tempo_aria', { bpm: Math.round(end.to) })}>
          {Math.round(end.to)}
        </span>
      </span>
    ),
  );
}
