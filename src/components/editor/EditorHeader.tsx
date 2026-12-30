'use client';

import { IconBack } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import type { SetlistSong } from '@/lib/types';

/** The top bar: back, the song, and Save (`unsaved`: there is something to save). */
export function EditorHeader({
  song,
  unsaved,
  saving,
  online,
  onBack,
  onSave,
}: {
  song: SetlistSong;
  unsaved: boolean;
  saving: boolean;
  online: boolean;
  onBack: () => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const label = unsaved ? t('save') : t('saved');
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onBack} aria-label={t('back')}>
        <IconBack />
      </button>
      <div className="title">
        <b>{song.title}</b>
        <span>
          {song.arrangement}
          {song.key ? ` · ${song.key}` : ''}
        </span>
      </div>
      <button className="btn primary small" data-tour="save" onClick={onSave} disabled={saving || !online || !unsaved}>
        {saving ? t('busy') : label}
      </button>
      <span style={{ width: 8 }} />
    </header>
  );
}
