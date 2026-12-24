'use client';

import type { SavedSetlist } from '@/lib/client/offline';
import { useI18n } from '@/lib/i18n';
import { RecorderScreen } from './RecorderScreen';

/** Records a song's sections live: a click at the song's tempo, a tap on a section when it starts. */
export function Recorder({ setlist, index }: { setlist: SavedSetlist | null; index: number }) {
  const { t } = useI18n();
  const song = setlist?.songs[index];
  if (!setlist || !song)
    return (
      <div className="app">
        <main className="page">
          <p className="hint">{t('loading')}</p>
        </main>
      </div>
    );
  return (
    <RecorderScreen key={`${song.songId}-${song.arrangementId}`} eventId={setlist.event.id} index={index} song={song} />
  );
}
