'use client';

// One section's own time, tempo and end, in a bottom sheet opened from the section's plates (or its transition line).
// Changes apply at once; which groups the sheet shows is fixed when it opens, so nothing jumps under the thumb.

import { useEffect, useState, type ReactNode } from 'react';
import {
  applyToSameKind, convertBpm, hasOwnValues, MAX_BPM, METERS, MIN_BPM, parseMeter, proposedEndTempo, sameBpm, sameKindSections,
  sectionBpm, sectionMeter, sectionRamp, setSectionRamp, setSectionValues, tempoPairs, transitionTo,
  type MeterName, type Ramp, type RampBars, type TempoPair, type Track,
} from '@/lib/track';
import type { Row } from '@/lib/editor-rows';
import { appConfig } from '@/lib/app-config';
import { useI18n } from '@/lib/i18n';
import { Sheet } from './Sheet';
import { IconMinus, IconPlus } from './Icons';

export type SheetFocus = 'tempo' | 'meter' | 'ramp';

/** The sheet as it opened: for which section, where it starts, and its fixed groups. */
export interface SectionSheetState { index: number; focus: SheetFocus; picks: TempoPair[]; copy: boolean }

export function openSectionSheet(track: Track, index: number, focus: SheetFocus): SectionSheetState {
  const pairs = tempoPairs(track);
  return { index, focus, picks: pairs.length > 1 ? pairs : [], copy: sameKindSections(track, index).targets.length > 0 };
}

const round = Math.round;
const MARK = '\u0001';
/** A translated sentence with one value set as numerals (Barlow Condensed) where its placeholder was. */
function withNum(text: string, num: ReactNode): ReactNode {
  const [a, b = ''] = text.split(MARK);
  return <>{a}<span className="num">{num}</span>{b}</>;
}
const validBpm = (text: string) => {
  const v = Number(text.replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(v) && v >= MIN_BPM && v <= MAX_BPM ? round(v) : null;
};
const clamp = (v: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, v));

/** A tempo field that applies every valid value while typing and shows the stored one again when left. */
function TempoField({ value, dim, disabled, label, onValue }: { value: number; dim?: boolean; disabled?: boolean; label: string; onValue: (bpm: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input className={`input num big sh-tempo${dim ? ' dim' : ''}`} type="number" inputMode="numeric" pattern="[0-9]*" enterKeyHint="done"
      min={MIN_BPM} max={MAX_BPM} value={text ?? String(round(value))} disabled={disabled} aria-label={label}
      onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      onChange={(e) => { setText(e.target.value); const v = validBpm(e.target.value); if (v !== null) onValue(v); }} />
  );
}

export function SectionSheet({ track, rows, sheet, onTrack, onEndRamp, onClose }: {
  /** The track as played (minimal); rows: as edited, for the end tempo that may still equal the section's. */
  track: Track; rows: readonly Row[]; sheet: SectionSheetState;
  /** A new track; close: the choice finishes the job. */
  onTrack: (next: Track, close?: boolean) => void;
  /** The last section's gradual change as set, also when it would change nothing yet (null: none). */
  onEndRamp: (ramp: Ramp | null) => void;
  onClose: () => void;
}) {
  const { t, section, plural } = useI18n();
  const i = sheet.index;
  const s = track.sections[i];

  // opened from the transition line: start at "Transition" / "Ending"
  useEffect(() => {
    if (sheet.focus !== 'ramp') return;
    const g = document.getElementById('sh-ramp');
    const panel = g?.closest('.sheet');
    if (g && panel) panel.scrollTop = g.offsetTop - 56;
  }, [sheet.focus]);

  if (!s) return null;
  const meter = sectionMeter(track, i);
  const bpm = sectionBpm(track, i);
  const ownBpm = s.bpm !== undefined, ownMeter = s.meter !== undefined;
  const inherited = convertBpm(track.bpm, track.meter, meter);
  const eighthUnit = (m: MeterName) => parseMeter(m).ticksPerTempo === 1;
  const unit8 = eighthUnit(meter);
  const otherFamily = unit8 !== eighthUnit(track.meter);
  const last = i === track.sections.length - 1;
  const set = (values: { meter?: MeterName | null; bpm?: number | null }, close?: boolean) => onTrack(setSectionValues(track, i, values), close);
  const choices = [0, ...appConfig.limits.rampBarsChoices] as const;
  const barsLabel = (b: number) => plural('bars', b);

  // ---- Schon im Lied
  const picks = sheet.picks.length > 0 && (
    <div className="group">
      <div className="group-label">{t('sh_picks')}</div>
      <div className="seg picks" role="group" aria-label={t('sh_picks_label')}>
        {sheet.picks.map((p, k) => (
          <button key={k} aria-pressed={p.meter === meter && sameBpm(p.bpm, bpm)}
            onClick={() => set(p.song ? { meter: null, bpm: null } : { meter: p.meter, bpm: p.bpm }, true)}>
            {p.song && <span className="pl">{t('sh_as_song')}</span>}{round(p.bpm)} · {p.meter}
          </button>
        ))}
      </div>
    </div>
  );

  // ---- Tempo
  const tempo = (
    <div className="group" id="sh-tempo">
      <div className="group-label">{t('sh_tempo')}</div>
      <div className="sh-tempo-row">
        <div className="seg"><button aria-pressed={!ownBpm} onClick={() => set({ bpm: null })}>{t('sh_as_song')} · {round(inherited)}</button></div>
        <div className="sh-stepper">
          <button className="step" onClick={() => set({ bpm: clamp(round(bpm) - 1) })} aria-label={t('tempo_down')}><IconMinus size={22} /></button>
          <TempoField key={`t-${i}`} value={bpm} dim={!ownBpm} label={t('sh_tempo_field')} onValue={(v) => set({ bpm: v })} />
          <button className="step" onClick={() => set({ bpm: clamp(round(bpm) + 1) })} aria-label={t('tempo_up')}><IconPlus size={22} /></button>
        </div>
      </div>
      <p className="hint">
        {unit8 ? t('sh_unit8') : t('sh_unit4')}
        {otherFamily && ` ${t(unit8 ? 'sh_family8' : 'sh_family4', { bpm: round(inherited), song: round(track.bpm), meter: track.meter })}`}
      </p>
    </div>
  );

  // ---- Takt
  const time = (
    <div className="group" id="sh-meter">
      <div className="group-label">{t('sh_meter')}</div>
      <div className="seg"><button aria-pressed={!ownMeter} onClick={() => set({ meter: null })}>{t('sh_as_song')} · {track.meter}</button></div>
      <div className="seg meters" role="group" aria-label={t('sh_meter')}>
        {METERS.map((x) => <button key={x} aria-pressed={ownMeter && x === meter} onClick={() => set({ meter: x })}>{x}</button>)}
      </div>
    </div>
  );

  // ---- Übergang / Schluss
  let end: ReactNode;
  if (!last) {
    const tr = transitionTo(track, i)!;
    const next = track.sections[i + 1];
    const nextUnit8 = eighthUnit(sectionMeter(track, i + 1));
    const r = sectionRamp(track, i);
    const rb = r ? s.ramp?.bars ?? 0 : 0;
    const result = tr.same ? '' : r
      ? plural(r.faster ? 'sh_result_faster' : 'sh_result_slower', r.bars, { from: round(r.from), to: round(tr.shown) })
      : t('sh_result_jump', { bpm: round(tr.shown) });
    end = (
      <div className="group" id="sh-ramp">
        <div className="group-label">{t('sh_transition')}</div>
        <p className="hint lead">
          {t('sh_next')} <b>{section(next.kind, next.n)}</b> {t('sh_next_at')} <span className="num v">{round(tr.shown)}</span>
          {nextUnit8 !== unit8 && t(nextUnit8 ? 'sh_next_unit8' : 'sh_next_unit4')}
          {tr.same ? t('sh_next_same') : tr.faster ? t('sh_next_faster') : t('sh_next_slower')}
        </p>
        <div className="seg four" role="group" aria-label={t('sh_transition')}>
          {choices.map((b) => (
            <button key={b} aria-pressed={tr.same ? b === 0 : rb === b} disabled={tr.same || b > s.bars}
              onClick={() => onTrack(setSectionRamp(track, i, b ? { bars: b as RampBars } : null))}>{b ? barsLabel(b) : t('sh_now')}</button>
          ))}
        </div>
        <p className="hint result" aria-live="polite">{result}</p>
      </div>
    );
  } else {
    const raw = rows[i]?.ramp;
    const r = sectionRamp(track, i);
    const to = raw?.to ?? proposedEndTempo(track, i);
    const setTo = (v: number) => raw && onEndRamp({ bars: raw.bars, to: clamp(v) });
    const result = !raw ? t('sh_result_end_none') : r
      ? plural(r.faster ? 'sh_result_faster' : 'sh_result_slower', r.bars, { from: round(r.from), to: round(r.to) })
      : t('sh_result_end_same');
    end = (
      <div className="group" id="sh-ramp">
        <div className="group-label">{t('sh_ending')}</div>
        <div className="seg four" role="group" aria-label={t('sh_ending')}>
          {choices.map((b) => (
            <button key={b} aria-pressed={(raw?.bars ?? 0) === b} disabled={b > s.bars}
              onClick={() => onEndRamp(b ? { bars: b as RampBars, to: raw?.to ?? proposedEndTempo(track, i) } : null)}>{b ? barsLabel(b) : t('sh_in_tempo')}</button>
          ))}
        </div>
        <div className="sh-end">
          <span className="hint">{t('sh_end_tempo')}</span>
          <div className="sh-stepper">
            <button className="step" disabled={!raw} onClick={() => setTo(round(to) - 1)} aria-label={t('sh_end_down')}><IconMinus size={22} /></button>
            <TempoField key={`to-${i}`} value={to} dim={!raw} disabled={!raw} label={t('sh_end_tempo')} onValue={setTo} />
            <button className="step" disabled={!raw} onClick={() => setTo(round(to) + 1)} aria-label={t('sh_end_up')}><IconPlus size={22} /></button>
          </div>
        </div>
        <p className="hint result" aria-live="polite">{result}</p>
      </div>
    );
  }

  // ---- Auch für Teil … (only the sections of this kind that still follow the song)
  let copy: ReactNode = null;
  if (sheet.copy) {
    const { targets, kept } = sameKindSections(track, i);
    const others = track.sections.flatMap((x, j) => (j !== i && x.kind === s.kind ? [j] : []));
    const list = (l: number[]) => (l.length === 1
      ? t('sh_list_one', { last: l[0] + 1 })
      : t('sh_list_other', { list: l.slice(0, -1).map((j) => j + 1).join(', '), last: l[l.length - 1] + 1 }));
    const kind = section(s.kind);
    const ready = hasOwnValues(s) && targets.length > 0;
    const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
    copy = (
      <div className="group" id="sh-copy">
        <div><button className="btn" disabled={!ready} onClick={() => onTrack(applyToSameKind(track, i), true)}>
          {t('sh_copy', { list: list(targets.length ? targets : others), kind })}</button></div>
        <p className="hint lead">
          {ready
            ? <>{withNum(plural('sh_copy_hint', targets.length, { values: MARK }), `${round(bpm)} · ${meter}`)}
              {kept.length > 0 && ` ${cap(plural('sh_copy_kept', kept.length, { list: list(kept) }))}`}</>
            : t('sh_copy_first')}
        </p>
      </div>
    );
  }

  return (
    <Sheet title={section(s.kind, s.n)} sub={t('sh_part', { n: i + 1, bars: barsLabel(s.bars) })} onClose={onClose} closeLabel={t('close')}>
      <div className="section-sheet">
        {picks}
        {tempo}
        {time}
        {end}
        {copy}
      </div>
    </Sheet>
  );
}
