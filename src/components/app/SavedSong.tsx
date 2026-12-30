'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Editor } from '@/components/editor/Editor';
import { Recorder } from '@/components/recorder/Recorder';
import { ApiError, api } from '@/lib/client/api';
import { type SavedSongRoute, go, savedSongPath } from '@/lib/routes';
import type { SetlistSong, SongDetail } from '@/lib/types';
import { EditNotAllowed } from './EditNotAllowed';
import { SongNotLoaded } from './SongNotLoaded';

const LIST = '#/backup';

/**
 * The editor and the recorder for a song opened from the list of all clicktracks, without a service: the song is
 * loaded on its own, and kept while the person goes back and forth between the two.
 */
export function SavedSong({
  route,
  online,
  onApiError,
}: {
  route: SavedSongRoute;
  online: boolean;
  onApiError: (err: unknown) => void;
}) {
  const { songId, arrangementId } = route;
  const [detail, setDetail] = useState<SongDetail | null>(null);
  const [failed, setFailed] = useState<'gone' | 'failed' | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let current = true;
    api
      .song(songId, arrangementId)
      .then((d) => {
        if (current) setDetail(d);
      })
      .catch((err) => {
        if (!current) return;
        const status = err instanceof ApiError ? err.status : null;
        setFailed(status === 404 || status === 403 ? 'gone' : 'failed');
        onApiError(err);
      });
    return () => {
      current = false;
    };
  }, [songId, arrangementId, onApiError, round]);

  // the editor takes the words from `detail`; a setlist song has them in another form, for the projector
  const song = useMemo<SetlistSong | undefined>(
    () => (detail ? { ...detail, position: 1, lyrics: undefined } : undefined),
    [detail],
  );
  const update = useCallback(
    (patch: Partial<SetlistSong>) => setDetail((now) => (now ? { ...now, ...patch, lyrics: now.lyrics } : now)),
    [],
  );

  if (failed)
    return (
      <SongNotLoaded
        reason={failed}
        online={online}
        onBack={() => go(LIST)}
        onRetry={() => {
          setFailed(null);
          setRound((n) => n + 1);
        }}
      />
    );
  if (detail?.canEdit === false) return <EditNotAllowed back={LIST} />;
  const editPath = savedSongPath(route, 'edit');
  if (route.name === 'savedRecord') return <Recorder song={song} back={editPath} editor={editPath} />;
  return (
    <Editor
      key={detail ? 'loaded' : 'loading'} // it takes over the loaded song when it starts
      song={song}
      loaded={detail}
      back={LIST}
      recorder={savedSongPath(route, 'record')}
      online={online}
      onSaved={update}
    />
  );
}
