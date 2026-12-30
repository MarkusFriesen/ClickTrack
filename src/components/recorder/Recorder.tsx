'use client';

import { useI18n } from '@/lib/i18n';
import type { SetlistSong } from '@/lib/types';
import { RecorderScreen } from './RecorderScreen';

/** Records a song's sections live: a click at the song's tempo, a tap on a section when it starts. */
export function Recorder({
  song,
  back,
  editor,
}: {
  /** Missing while it is being loaded. */
  song: SetlistSong | undefined;
  /** The addresses of the screen to leave to, and of this song's editor. */
  back: string;
  editor: string;
}) {
  const { t } = useI18n();
  if (!song)
    return (
      <div className="app">
        <main className="page">
          <p className="hint">{t('loading')}</p>
        </main>
      </div>
    );
  return <RecorderScreen key={`${song.songId}-${song.arrangementId}`} song={song} back={back} editor={editor} />;
}
