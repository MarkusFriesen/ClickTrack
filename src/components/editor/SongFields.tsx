'use client';

import { SongCountIn } from '@/components/settings/SongCountIn';
import { Toggle } from '@/components/shared/Toggle';
import { appConfig } from '@/lib/app-config';
import type { CountIn } from '@/lib/audio/types';
import { useI18n } from '@/lib/i18n';
import { METERS, type MeterName, parseMeter } from '@/lib/track';
import type { SongDetail } from '@/lib/types';
import type { SongClick } from './useSongClick';
import type { TrackEdit } from './useTrackEdit';

const FULL_WIDTH = { gridColumn: '1 / -1' };

/** The song's own values: tempo and time, 8th notes and count-in. */
export function SongFields({
  edit,
  click,
  detail,
  platesShown,
  playing,
  defaultCountIn,
}: {
  edit: TrackEdit;
  click: SongClick;
  detail: SongDetail | null;
  /** The table shows a tempo and time per section, so the hint says that these are the song's. */
  platesShown: boolean;
  playing: boolean;
  defaultCountIn: CountIn;
}) {
  const { t } = useI18n();
  const { meter } = edit;
  const m = parseMeter(meter);
  let meterHint = t('meter_simple', { meter, beats: m.beats });
  if (m.compound) {
    meterHint = click.eighths
      ? t('meter_compound', { meter, clicks: m.ticks })
      : t('meter_compound_off', { meter, beats: m.beats });
  }
  return (
    <div className="editor-tempo">
      <label className="field">
        <span>{t('tempo')}</span>
        <input
          className="input num big"
          type="number"
          min={appConfig.limits.minBpm}
          max={appConfig.limits.maxBpm}
          step={1}
          value={edit.bpm}
          onChange={(e) => edit.changeBpm(Number(e.target.value))}
          onBlur={edit.settleBpm}
        />
      </label>
      <label className="field">
        <span>{t('meter')}</span>
        <select
          className="select num big"
          value={meter}
          onChange={(e) => edit.changeMeter(e.target.value as MeterName)}
        >
          {METERS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <p className="hint" style={FULL_WIDTH}>
        {meterHint}
        {platesShown ? ` ${t('tt_song_hint')}` : ''}
        {detail?.ctBpm ? ` ${t('ct_has', { bpm: detail.ctBpm, meter: detail.ctMeter ?? '–' })}` : ''}
      </p>
      <div style={FULL_WIDTH}>
        <Toggle label={t('eighths_song')} checked={click.eighths} onChange={(on) => click.changeEighths(on, playing)} />
      </div>
      <div className="field" style={FULL_WIDTH}>
        <span>{t('countIn_song')}</span>
        <SongCountIn value={click.countIn} fallback={defaultCountIn} onChange={click.changeCountIn} />
      </div>
    </div>
  );
}
