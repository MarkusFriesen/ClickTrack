'use client';

import { useState } from 'react';
import { getEngine } from '@/lib/client/usePlayer';
import { useI18n } from '@/lib/i18n';

/**
 * What the audio output reported lately (see ClickEngine.audioLog). For the day a phone stays silent after another
 * app had the sound: the lines say what the phone answered, which no one can see from outside.
 */
export function AudioLogGroup() {
  const { t } = useI18n();
  const [lines, setLines] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const text = getEngine().output.log.lines().join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setLines(getEngine().output.log.lines());
    }
  };
  return (
    <div className="group">
      <span className="group-label">{t('audio_log')}</span>
      <p className="hint">{t('audio_log_hint')}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="btn small"
          onClick={() => {
            setLines(getEngine().output.log.lines());
            setCopied(false);
          }}
        >
          {t(lines ? 'audio_log_refresh' : 'audio_log_show')}
        </button>
        <button className="btn small quiet" onClick={() => void copy()}>
          {t('audio_log_copy')}
        </button>
      </div>
      {copied && (
        <p className="hint" role="status">
          {t('audio_log_copied')}
        </p>
      )}
      {lines && (
        <pre className="audio-log" tabIndex={0}>
          {lines.join('\n')}
        </pre>
      )}
    </div>
  );
}
