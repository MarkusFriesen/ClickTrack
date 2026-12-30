'use client';

import { useState, useRef, useEffect } from 'react';
import { IconVoice } from '@/components/shared/Icons';
import { VOICE_WORDS } from '@/lib/audio/voices';
import { getEngine } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';

export function VoiceGroup() {
  const { t, plural } = useI18n();
  const [own, setOwn] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void getEngine().voices.ownWords().then(setOwn);
  }, []);

  const load = async (files: File[]) => {
    const engine = getEngine();
    await engine.unlock().catch(() => undefined);
    await engine.voices.ready();
    const { added, skipped } = await engine.voices.addRecordings(files);
    setOwn(await engine.voices.ownWords());
    setNote(
      [
        added.length ? plural('voices_added', added.length) : '',
        skipped.length ? t('voices_skipped', { files: skipped.join(', ') }) : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  };

  return (
    <div className="group">
      <span className="group-label">{t('voices')}</span>
      {own && own.length > 0 && (
        <p className="hint">{t('voices_own', { count: own.length, total: VOICE_WORDS.length })}</p>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={() => input.current?.click()}>
          <IconVoice size={20} />
          {t('voices_load')}
        </button>
        {own && own.length > 0 && (
          <button
            className="btn small quiet"
            onClick={async () => {
              await getEngine().voices.removeRecordings();
              setOwn([]);
              setNote(null);
            }}
          >
            {t('voices_reset')}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(e) => {
          void load([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {note && (
        <p className="hint" role="status">
          {note}
        </p>
      )}
      <details className="more">
        <summary>{t('voices_names')}</summary>
        <p>{t('voices_hint')}</p>
      </details>
    </div>
  );
}
