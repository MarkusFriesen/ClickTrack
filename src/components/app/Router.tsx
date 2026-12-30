'use client';

import { useState } from 'react';
import { Editor } from '@/components/editor/Editor';
import { Events } from '@/components/events/Events';
import { FreePlay } from '@/components/free-play/FreePlay';
import { Login } from '@/components/login/Login';
import { Recorder } from '@/components/recorder/Recorder';
import { Stage } from '@/components/stage/Stage';
import { setDeletedTrack, useDeletedTrack } from '@/lib/client/deletedTrack';
import { go } from '@/lib/routes';
import { EditNotAllowed } from './EditNotAllowed';
import { UndoDelete } from './UndoDelete';
import { useRoute } from './useRoute';
import { useSession } from './useSession';
import { useSetlist } from './useSetlist';
import { useSplash } from './useSplash';

/** Picks the screen for the address, and hands it the session and the service it works on. */
export function Router() {
  const route = useRoute();
  const session = useSession();
  const { user, online } = session;
  const { setlist, state, load, updateSong, updateSongById, forget } = useSetlist(route, session.onApiError);
  const deleted = useDeletedTrack();
  /** Counts the restored tracks: the editor starts anew to show the one that came back. */
  const [restored, setRestored] = useState(0);
  // signed in or out, or offline
  useSplash(user !== undefined || !online || route.name === 'free');

  const signOut = async () => {
    setDeletedTrack(null);
    await session.signOut();
    forget();
  };

  // the stage and the recorder work from the saved copy of a service, also when signed out
  const worksSignedOut =
    route.name === 'free' || ((route.name === 'event' || route.name === 'record') && setlist !== null);
  if (user === null && !worksSignedOut) return <Login onSignedIn={session.signIn} />;

  const mayEdit = !('index' in route) || setlist?.songs[route.index]?.canEdit !== false;
  if (!mayEdit) return <EditNotAllowed eventId={route.id} />;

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
        return <Editor key={restored} setlist={setlist} index={route.index} online={online} onSaved={updateSong} />;
      case 'record':
        return <Recorder setlist={setlist} index={route.index} />;
      default:
        return <Events user={user} online={online} onOffline={session.goOffline} onSignOut={signOut} />;
    }
  };
  return (
    <>
      {screen()}
      {deleted && (
        <UndoDelete
          key={deleted.at}
          deleted={deleted}
          raised={route.name !== 'edit' && route.name !== 'home'}
          onRestored={(songId, arrangementId, track) => {
            updateSongById(songId, arrangementId, { ...track, source: 'saved' });
            setRestored((n) => n + 1);
          }}
        />
      )}
    </>
  );
}
