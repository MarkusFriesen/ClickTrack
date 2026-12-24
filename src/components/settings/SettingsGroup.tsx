'use client';

import { Segmented } from '@/components/shared/Segmented';
import { Toggle } from '@/components/shared/Toggle';
import type { CountIn } from '@/lib/audio/types';
import type { PlayerSettings } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';

/** Player settings of this device. The 8th-note switch is the ♪ button in the top bar (stage and free play). */
export function SettingsGroup({
  settings,
  updateSettings,
  forAllSongs = false,
}: {
  settings: PlayerSettings;
  updateSettings: (p: Partial<PlayerSettings>) => void;
  /** On the stage the count-in here is the standard for all songs (each song can have its own). */
  forAllSongs?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="group">
      <span className="group-label">{forAllSongs ? t('countIn_all') : t('countIn')}</span>
      <Segmented<CountIn>
        label={t('countIn')}
        value={settings.countIn}
        onChange={(v) => updateSettings({ countIn: v })}
        options={[
          { value: 0, label: t('off') },
          { value: 1, label: t('oneBar') },
          { value: 2, label: t('twoBars') },
        ]}
      />
      <p className="hint">{t('countIn_hint')}</p>
      <Toggle label={t('voice')} checked={settings.voice} onChange={(v) => updateSettings({ voice: v })} />
      <Toggle label={t('cues')} checked={settings.cues} onChange={(v) => updateSettings({ cues: v })} />
      {!settings.cues && <p className="hint">{t('cues_hint')}</p>}
      <Toggle
        label={t('slideTempo')}
        checked={settings.slideTempo}
        onChange={(v) => updateSettings({ slideTempo: v })}
      />
      <p className="hint">{t(forAllSongs ? 'slideTempo_hint' : 'slideTempo_hint_free')}</p>
    </div>
  );
}
