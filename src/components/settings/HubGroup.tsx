'use client';

import { useState } from 'react';
import { parseHubAddress } from '@/lib/eventsong-hub';
import { useI18n } from '@/lib/i18n';

/** The address of an EventSong hub on this computer; empty = none. Enter or leaving the field applies it. */
export function HubGroup({
  address,
  status,
  onChange,
}: {
  address: string;
  /** How the hub is, in words. */
  status?: string;
  onChange: (address: string) => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(address);
  const [wrong, setWrong] = useState(false);
  const apply = () => {
    const next = text.trim() ? parseHubAddress(text) : '';
    setWrong(next === null);
    if (next === null) return;
    setText(next);
    if (next !== address) onChange(next);
  };
  return (
    <div className="group">
      <label className="field">
        <span>{t('hub_address')}</span>
        <input
          className="input"
          type="url"
          value={text}
          placeholder="http://localhost:3000"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={wrong}
          onChange={(e) => setText(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => e.key === 'Enter' && apply()}
        />
      </label>
      {wrong && (
        <p className="error" role="alert">
          {t('hub_wrong')}
        </p>
      )}
      {!wrong && status && <p>{status}</p>}
      <p className="hint">{t('hub_hint')}</p>
    </div>
  );
}
