'use client';

import { useState } from 'react';
import { Backup } from '@/components/backup/Backup';
import { Editor } from '@/components/editor/Editor';
import { Events } from '@/components/events/Events';
import { FreePlay } from '@/components/free-play/FreePlay';
import { Login } from '@/components/login/Login';
import { Recorder } from '@/components/recorder/Recorder';
import { Stage } from '@/components/stage/Stage';
import { setDeletedTrack, useDeletedTrack } from '@/lib/client/deletedTrack';
import { useHubMode } from '@/lib/client/hubMode';
import { go, hubRoute } from '@/lib/routes';
import type { SessionUser } from '@/lib/types';
import { EditNotAllowed } from './EditNotAllowed';
import { SavedSong } from './SavedSong';
import { Tour } from './Tour';
import { UndoDelete } from './UndoDelete';
import { useRoute } from './useRoute';
import { useSession } from './useSession';
import { useSetlist } from './useSetlist';
import { useSplash } from './useSplash';

/** Picks the screen for the address, and hands it the session and the service it works on. */
export function Router() {
  const address = useRoute();
  const route = useHubMode() ? hubRoute(address) : address;
  const session = useSession();
  const { user, online } = session;
  const { setlist, state, load, updateSong, updateSongById, forget } = useSetlist(route, session.onApiError);
  const deleted = useDeletedTrack();
  /** Counts the restored tracks: the editor and the list start anew to show the one that came back. */
  const [restored, setRestored] = useState(0);
  // signed in or out, or offline
  useSplash(user !== undefined || !online || route.name === 'free');

  const signIn = (signedIn: SessionUser) => {
    session.signIn(signedIn);
    // the service in the address was asked for before, in vain
    if ('id' in route && !setlist) void load(route.id);
  };
  const signOut = async () => {
    setDeletedTrack(null);
    await session.signOut();
    forget();
  };

  // the stage and the recorder work from the saved copy of a service, also when signed out
  const worksSignedOut =
    route.name === 'free' ||
    route.name === 'savedRecord' ||
    ((route.name === 'event' || route.name === 'record') && setlist !== null);
  if (user === null && !worksSignedOut) return <Login onSignedIn={signIn} />;

  const mayEdit = !('index' in route) || setlist?.songs[route.index]?.canEdit !== false;
  if (!mayEdit) return <EditNotAllowed back={`#/e/${route.id}`} />;

  const screen = () => {
    switch (route.name) {
      case 'free':
        return <FreePlay />;
      case 'event':
        return (
          <Stage
            setlist={setlist}
            state={state}
            online={online}
            eventSong={session.eventSong}
            onRefresh={() => load(route.id)}
            onSignOut={async () => {
              await signOut();
              go('#/');
            }}
            onSongChange={updateSong}
          />
        );
      case 'edit':
        return (
          <Editor
            key={restored}
            song={setlist?.songs[route.index]}
            back={`#/e/${route.id}`}
            recorder={`#/e/${route.id}/record/${route.index}`}
            online={online}
            onSaved={(patch) => updateSong(route.index, patch)}
          />
        );
      case 'record':
        return (
          <Recorder
            song={setlist?.songs[route.index]}
            back={`#/e/${route.id}`}
            editor={`#/e/${route.id}/edit/${route.index}`}
          />
        );
      case 'backup':
        return <Backup key={restored} user={user} online={online} onApiError={session.onApiError} />;
      case 'savedEdit':
      case 'savedRecord':
        return (
          <SavedSong
            key={`${route.songId}-${route.arrangementId}-${restored}`}
            route={route}
            online={online}
            onApiError={session.onApiError}
          />
        );
      default:
        return <Events user={user} online={online} onOffline={session.goOffline} onSignOut={signOut} />;
    }
  };
  return (
    <>
      {screen()}
      {/* once it is known who is here (offline: who was here last): everyone has their own tour */}
      {(user !== undefined || !online) && <Tour route={route.name} />}
      {deleted && (
        <UndoDelete
          key={deleted.at}
          deleted={deleted}
          raised={!['edit', 'savedEdit', 'home', 'backup'].includes(route.name)}
          onRestored={(songId, arrangementId, track) => {
            updateSongById(songId, arrangementId, { ...track, source: 'saved' });
            setRestored((n) => n + 1);
          }}
        />
      )}
    </>
  );
}
