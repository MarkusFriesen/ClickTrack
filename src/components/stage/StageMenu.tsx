'use client';

import { useState } from 'react';
import { AudioLogGroup } from '@/components/settings/AudioLogGroup';
import { BeamerGroup } from '@/components/settings/BeamerGroup';
import { LanguageGroup } from '@/components/settings/LanguageGroup';
import { HubGroup } from '@/components/settings/HubGroup';
import { SettingsGroup } from '@/components/settings/SettingsGroup';
import { PageCuesGroup } from '@/components/settings/PageCuesGroup';
import { SongCountIn } from '@/components/settings/SongCountIn';
import { VoiceGroup } from '@/components/settings/VoiceGroup';
import { IconEdit, IconRecord, IconRefresh, IconList, IconMetronome, IconSignOut } from '@/components/shared/Icons';
import { Sheet } from '@/components/shared/Sheet';
import type { CountIn } from '@/lib/audio/types';
import { useHubMode } from '@/lib/client/hubMode';
import type { PlayerSettings } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import type { SetlistSong } from '@/lib/types';
import type { EventSongHub } from './useEventSongHub';
import type { Beamer } from './useBeamer';

export function StageMenu({
  onClose,
  settings,
  updateSettings,
  online,
  song,
  onEdit,
  onRecord,
  onRefresh,
  onSignOut,
  onSongCountIn,
  pageCues,
  hub,
  beamer,
}: {
  onClose: () => void;
  settings: PlayerSettings;
  updateSettings: (p: Partial<PlayerSettings>) => void;
  online: boolean;
  song?: SetlistSong;
  onEdit?: () => void;
  /** Opens the recorder for the current song (works offline). */
  onRecord?: () => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  /** Sets the current song's own count-in (null = Standard). */
  onSongCountIn?: (v: CountIn | null) => void;
  /** Turning pages in EventSong; left out when the server is not set up for it. */
  pageCues?: { on: boolean; onChange: (on: boolean) => void };
  hub: EventSongHub;
  beamer: Beamer;
}) {
  const { t } = useI18n();
  /** The page comes from a server in hub mode: no editing, no signing out, and the cues go through that server. */
  const onHub = useHubMode();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <Sheet title={t('menu')} onClose={onClose} closeLabel={t('close')}>
      {song && onSongCountIn && (
        <div className="group">
          <span className="group-label">{t('countIn_song_title', { title: song.title })}</span>
          <SongCountIn value={song.countIn} fallback={settings.countIn} onChange={onSongCountIn} />
          <p className="hint">{t('countIn_song_hint')}</p>
        </div>
      )}
      <SettingsGroup settings={settings} updateSettings={updateSettings} forAllSongs />
      {pageCues && <PageCuesGroup {...pageCues} />}
      {!onHub && (
        <HubGroup
          address={hub.address}
          status={hub.state ? t(`hub_${hub.state}_hint`) : undefined}
          onChange={hub.change}
        />
      )}
      {hub.state && hub.incomplete && <p className="error">{t('hub_incomplete_hint')}</p>}
      <BeamerGroup
        open={beamer.status.open}
        onStart={() => void beamer.show.open()}
        lead={beamer.lead}
        onLead={beamer.setLead}
      />
      <div className="group">
        {onEdit && (
          <button className="menu-item" onClick={onEdit} disabled={!online}>
            <IconEdit />
            {t('editTrack', { title: song?.title ?? '' })}
          </button>
        )}
        {onRecord && (
          <button className="menu-item" onClick={onRecord}>
            <IconRecord />
            {t('recordTrack', { title: song?.title ?? '' })}
          </button>
        )}
        {song?.canEdit === false && !onHub && <p className="hint">{t('edit_notAllowed')}</p>}
        <button
          className="menu-item"
          disabled={!online || refreshing}
          onClick={async () => {
            setRefreshing(true);
            await onRefresh();
            setRefreshing(false);
            onClose();
          }}
        >
          <IconRefresh />
          {refreshing ? t('busy') : t(onHub ? 'refresh_hub' : 'refresh')}
        </button>
        {!online && !onHub && <p className="hint">{t('needsNetwork')}</p>}
        <button className="menu-item" onClick={() => go('#/')}>
          <IconList />
          {t('otherEvent')}
        </button>
        <button className="menu-item" onClick={() => go('#/free')}>
          <IconMetronome />
          {t('free_title')}
        </button>
      </div>
      <VoiceGroup />
      <LanguageGroup />
      <AudioLogGroup />
      {!onHub && (
        <div className="group">
          <button className="menu-item danger" onClick={onSignOut} disabled={!online}>
            <IconSignOut />
            {t('signOut')}
          </button>
        </div>
      )}
    </Sheet>
  );
}
