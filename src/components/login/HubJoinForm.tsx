'use client';

import { useState } from 'react';
import { useI18n } from '@/lib/i18n';

/** Signing in to a server in hub mode: the code shown on the computer. GET /join comes back here when it is wrong. */
export function HubJoinForm() {
  const { t } = useI18n();
  const [asked] = useState(() => new URLSearchParams(window.location.search));
  const problem = asked.get('join');
  return (
    <form action="/join" method="get" aria-label={t('login_title')} style={{ display: 'grid', gap: 14 }}>
      <label className="field">
        <span>{t('hub_code')}</span>
        <input
          className="input num"
          style={{ fontSize: 24, letterSpacing: '0.1em' }}
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          autoFocus
        />
      </label>
      <input type="hidden" name="next" value={asked.get('next') ?? `/${window.location.hash}`} />
      {problem && (
        <p className="error" role="alert">
          {t(problem === 'attempts' ? 'login_tooMany' : 'hub_code_wrong')}
        </p>
      )}
      <button className="btn primary" type="submit">
        {t('login_submit')}
      </button>
    </form>
  );
}
