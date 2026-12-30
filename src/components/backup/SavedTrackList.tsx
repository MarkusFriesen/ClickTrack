'use client';

import { useEffect, useMemo, useState } from 'react';
import type { SavedTrackSummary } from '@/lib/backup';
import { useI18n } from '@/lib/i18n';
import { go, savedSongPath } from '@/lib/routes';
import { SavedTrackRow } from './SavedTrackRow';
import { forgetPlace, lastPlace, rememberPlace } from './list-place';
import type { SavedTracks } from './useSavedTracks';

const text = (s: SavedTrackSummary) => `${s.title ?? ''} ${s.arrangement ?? ''}`;

/** By title; songs without a name last. */
function byTitle(lang: string) {
  return (a: SavedTrackSummary, b: SavedTrackSummary) =>
    Number(a.title === null) - Number(b.title === null) ||
    text(a).localeCompare(text(b), lang, { numeric: true }) ||
    a.songId - b.songId ||
    a.arrangementId - b.arrangementId;
}

/** All songs that have a clicktrack, by title, with a search. Choosing one opens its editor. */
export function SavedTrackList({
  tracks,
  online,
  onRetry,
}: {
  tracks: Exclude<SavedTracks, 'notAllowed'>;
  online: boolean;
  onRetry: () => void;
}) {
  const { t, lang } = useI18n();
  const [place] = useState(lastPlace);
  useEffect(forgetPlace, []);
  const [query, setQuery] = useState(place?.query ?? '');
  const sorted = useMemo(() => (Array.isArray(tracks) ? [...tracks].sort(byTitle(lang)) : []), [tracks, lang]);

  if (tracks === 'loading') return online ? <p className="hint backup-state">{t('loading')}</p> : null;
  if (tracks === 'failed')
    return (
      <div className="empty">
        <p className="error" role="alert">
          {t('backup_list_failed')}
        </p>
        <button className="btn" onClick={onRetry} disabled={!online}>
          {t('retry')}
        </button>
      </div>
    );
  if (!sorted.length) return <p className="hint backup-state">{t('backup_empty')}</p>;

  const wanted = query.trim().toLocaleLowerCase(lang);
  const shown = sorted.filter((s) => text(s).toLocaleLowerCase(lang).includes(wanted));
  const locked = sorted.some((s) => s.arrangement !== null && !s.canEdit);
  return (
    <>
      <input
        className="input backup-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('backup_search')}
        aria-label={t('backup_search')}
      />
      {locked && <p className="hint saved-hint">{t('backup_edit_locked')}</p>}
      {shown.length > 0 ? (
        <ul className="saved-tracks" data-tour="saved">
          {shown.map((s) => (
            <SavedTrackRow
              key={`${s.songId}-${s.arrangementId}`}
              saved={s}
              wasOpen={place?.songId === s.songId && place.arrangementId === s.arrangementId}
              online={online}
              onOpen={() => {
                rememberPlace({ query, songId: s.songId, arrangementId: s.arrangementId });
                go(savedSongPath(s, 'edit'));
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="hint" role="status">
          {t('backup_noMatch', { query: query.trim() })}
        </p>
      )}
    </>
  );
}
