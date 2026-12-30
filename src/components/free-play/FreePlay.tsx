'use client';

import { useState } from 'react';
import { AudioLogGroup } from '@/components/settings/AudioLogGroup';
import { LanguageGroup } from '@/components/settings/LanguageGroup';
import { SettingsGroup } from '@/components/settings/SettingsGroup';
import { VoiceGroup } from '@/components/settings/VoiceGroup';
import { BeatPlates } from '@/components/shared/BeatPlates';
import { IconBack, IconEighth, IconMenu } from '@/components/shared/Icons';
import { Segmented } from '@/components/shared/Segmented';
import { Sheet } from '@/components/shared/Sheet';
import { TempoControls } from '@/components/shared/TempoControls';
import { TourButton } from '@/components/shared/TourButton';
import { Transport } from '@/components/shared/Transport';
import { useKeys } from '@/lib/client/useKeys';
import { usePlayerSettings } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import { METERS, type MeterName, SECTION_KINDS } from '@/lib/track';
import { FreeNow } from './FreeNow';
import { useFreeClick } from './useFreeClick';

/** Click without a song: tempo, meter and section cues by hand. */
export function FreePlay() {
  const { t, section } = useI18n();
  const [settings, updateSettings] = usePlayerSettings();
  const [menu, setMenu] = useState(false);
  const click = useFreeClick(settings);
  const { playing, slide, meter, chooseKind } = click;

  // keyboard: Space play/stop, 1-0 sections
  useKeys((e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (playing) click.stop();
      else click.play();
    } else if (/^[0-9]$/.test(e.key)) chooseKind(SECTION_KINDS[(Number(e.key) + 9) % 10]);
  }, menu);

  return (
    <div className="app fixed">
      <header className="topbar">
        <button
          className="icon-btn"
          onClick={() => {
            click.stop();
            go('#/');
          }}
          aria-label={t('back')}
        >
          <IconBack />
        </button>
        <div className="title">
          <b>{t('free_title')}</b>
        </div>
        <button
          className="icon-btn switch-btn"
          aria-pressed={settings.subdivision}
          onClick={() => updateSettings({ subdivision: !settings.subdivision })}
          aria-label={t('eighths_short')}
          title={t('eighths_short')}
        >
          <IconEighth size={22} />
        </button>
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label={t('menu')}>
          <IconMenu />
        </button>
      </header>
      <main style={{ flex: 1, width: '100%', maxWidth: 720, margin: '0 auto' }}>
        {/* while the click runs, a sideways slide across the plates changes the tempo (taps still set the accents) */}
        <div
          className={`slide-zone${settings.slideTempo && playing ? ' on' : ''}${slide.sliding ? ' sliding' : ''}`}
          data-tour="beats"
          {...slide.handlers}
        >
          <BeatPlates
            meter={meter}
            frame={click.live}
            eighths={settings.subdivision}
            clicks={click.clicks}
            onToggle={click.setClicks}
          />
        </div>
        <FreeNow click={click} />
        <TempoControls bpm={click.bpm} setBpm={click.setBpm} />
        <div style={{ padding: '14px var(--gutter) 0' }}>
          <Segmented<MeterName>
            className="meters"
            label={t('meter')}
            value={meter}
            onChange={click.changeMeter}
            options={METERS.map((m) => ({ value: m, label: m }))}
          />
        </div>
        <div className="cue-grid" data-tour="cue-grid" role="group" aria-label={t('sections')}>
          {SECTION_KINDS.map((k) => (
            <button
              key={k}
              className={`${k === click.kind ? 'cur' : ''}${k === click.cued ? ' cued' : ''}`}
              onClick={() => chooseKind(k)}
            >
              {section(k)}
            </button>
          ))}
        </div>
      </main>
      <Transport playing={playing} canPlay onPlay={click.play} onStop={click.stop} />
      {menu && (
        <Sheet title={t('menu')} onClose={() => setMenu(false)} closeLabel={t('close')}>
          <SettingsGroup settings={settings} updateSettings={updateSettings} />
          <VoiceGroup />
          <LanguageGroup />
          <div className="group">
            <TourButton onStart={() => setMenu(false)} />
          </div>
          <AudioLogGroup />
        </Sheet>
      )}
    </div>
  );
}
