'use client';

import { type FormEvent, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import type { SessionUser } from '@/lib/types';
import { useLogin } from './useLogin';

/** The sign-in form in its two steps: name and password, then the code. */
export function LoginForm({ onSignedIn }: { onSignedIn: (user: SessionUser) => void }) {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [code, setCode] = useState('');
  // the password is not needed any more once the code is asked for
  const { step, busy, error, submitPassword, submitCode, backToPassword } = useLogin(onSignedIn, () => setPassword(''));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void (step === 'password' ? submitPassword(username, password, remember) : submitCode(code));
  };
  const back = () => {
    setCode('');
    backToPassword();
  };
  const label = step === 'password' ? t('login_submit') : t('totp_submit');
  return (
    <>
      {step === 'totp' && (
        <div>
          <h1 className="page-title" style={{ fontSize: 32 }}>
            {t('totp_title')}
          </h1>
          <p className="hint">{t('totp_sub')}</p>
        </div>
      )}
      <form onSubmit={submit} aria-label={t('login_title')} style={{ display: 'grid', gap: 14 }}>
        {step === 'password' ? (
          <>
            <label className="field">
              <span>{t('login_username')}</span>
              <input
                className="input"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
            </label>
            <label className="field">
              <span>{t('login_password')}</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <label className="check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              {t('login_stay')}
            </label>
          </>
        ) : (
          <label className="field">
            <span>{t('totp_code')}</span>
            <input
              className="input num"
              style={{ fontSize: 24, letterSpacing: '0.1em' }}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6,8}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              autoFocus
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? t('busy') : label}
        </button>
        {step === 'totp' && (
          <button type="button" className="btn quiet" onClick={back}>
            {t('back')}
          </button>
        )}
      </form>
    </>
  );
}
