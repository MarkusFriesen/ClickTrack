'use client';

import { useEngineFrame, usePlayer, usePlayerSettings } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { SetlistSong, SongDetail } from '@/lib/types';
import { EditorHeader } from './EditorHeader';
import { GeneratorPanel } from './GeneratorPanel';
import { TrackPanel } from './TrackPanel';
import { useEditor } from './useEditor';

/** The track editor of one song: its sections on the left, generating them on the right. */
export function Editor({
  song,
  loaded,
  back,
  recorder,
  online,
  onSaved,
}: {
  /** Missing while it is being loaded. */
  song: SetlistSong | undefined;
  /** The song as the server has it, when it was just loaded: then it is not asked for again. */
  loaded?: SongDetail | null;
  /** The addresses of the screen before the editor, and of recording this song. */
  back: string;
  recorder: string;
  online: boolean;
  onSaved: (patch: Partial<SetlistSong>) => void;
}) {
  const { t } = useI18n();
  const editor = useEditor(song, onSaved, loaded);
  const [settings] = usePlayerSettings();
  const player = usePlayer(settings);
  const frame = useEngineFrame();

  if (!song) {
    return (
      <div className="app">
        <main className="page">
          <p className="hint">{t('loading')}</p>
        </main>
      </div>
    );
  }

  const { edit, click, songDetail, generator } = editor;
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
        onBack={() => leave(back)}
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
          onRecord={() => leave(recorder)}
        />
        <GeneratorPanel generator={generator} songDetail={songDetail} edit={edit} online={online} />
      </div>
    </div>
  );
}
