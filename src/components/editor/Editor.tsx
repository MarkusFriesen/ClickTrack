'use client';

import type { SavedSetlist } from '@/lib/client/offline';
import { useEngineFrame, usePlayer, usePlayerSettings } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { SetlistSong } from '@/lib/types';
import { EditorHeader } from './EditorHeader';
import { GeneratorPanel } from './GeneratorPanel';
import { TrackPanel } from './TrackPanel';
import { useEditor } from './useEditor';

/** The track editor of one song: its sections on the left, generating them on the right. */
export function Editor({
  setlist,
  index,
  online,
  onSaved,
}: {
  setlist: SavedSetlist | null;
  index: number;
  online: boolean;
  onSaved: (index: number, patch: Partial<SetlistSong>) => void;
}) {
  const { t } = useI18n();
  const song = setlist?.songs[index];
  const editor = useEditor(song, (patch) => onSaved(index, patch));
  const [settings] = usePlayerSettings();
  const player = usePlayer(settings);
  const frame = useEngineFrame();

  if (!setlist || !song) {
    return (
      <div className="app">
        <main className="page">
          <p className="hint">{t('loading')}</p>
        </main>
      </div>
    );
  }

  const { edit, click, songDetail, generator } = editor;
  const servicePath = `#/e/${setlist.event.id}`;
  const leave = (to: string) => {
    if (edit.dirty && !window.confirm(t('discard_confirm'))) return;
    player.stop();
    go(to);
  };
  const preview = (startIndex: number) =>
    void player.play({
      track: edit.track,
      bpm: edit.bpm,
      meter: edit.meter,
      startIndex,
      eighths: click.eighths,
      clicks: song.clicks ?? null,
      countIn: click.countIn ?? undefined,
    });
  return (
    <div className="app editor">
      <EditorHeader
        song={song}
        unsaved={edit.dirty || songDetail.detail?.source !== 'saved'}
        saving={editor.saving}
        online={online}
        onBack={() => leave(servicePath)}
        onSave={() => void editor.save()}
      />
      <div className="rail" />
      <div className="editor-cols">
        <TrackPanel
          editor={editor}
          online={online}
          playing={player.playing}
          defaultCountIn={settings.countIn}
          playingRow={player.playing && frame && !frame.countIn ? frame.sectionIndex : -1}
          onPreview={preview}
          onStop={player.stop}
          onRecord={() => leave(`${servicePath}/record/${index}`)}
        />
        <GeneratorPanel generator={generator} songDetail={songDetail} edit={edit} online={online} />
      </div>
    </div>
  );
}
