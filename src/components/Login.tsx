'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { SessionUser } from '@/lib/types';
import { api, ApiError } from '@/lib/client/api';
import { listSavedSetlists, recentSetlists, type SavedSetlist } from '@/lib/client/offline';
import { useI18n } from '@/lib/i18n';
import { go } from './App';
import { EventRow } from './EventRow';
import { IconMetronome } from './Icons';
import { InstallHint, UpdateReady } from './PwaNotices';
import { SignInChurch } from './SignInChurch';

export function Wordmark() {
  return (
    <div className="wordmark" aria-label="ClickTrack">
      {['C', 'T'].map((c, i) => <span key={c} className={`plate${i === 0 ? ' on' : ''}`}>{c}</span>)}
      <span style={{ font: '700 30px/1 var(--font-plate)', marginLeft: 6 }}>ClickTrack</span>
    </div>
  );
}

export function Login({ onSignedIn }: { onSignedIn: (user: SessionUser) => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<'password' | 'totp'>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Services saved on this device stay reachable when the session has expired (they open without signing in).
  const [saved, setSaved] = useState<SavedSetlist[]>([]);
  useEffect(() => { void listSavedSetlists().then((all) => setSaved(recentSetlists(all))); }, []);

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 0) setError(t('error_offline'));
    else if (err instanceof ApiError && err.status === 429) setError(t('login_tooMany'));
    else if (err instanceof ApiError && err.status === 401) setError(err.message && err.message !== 'Login failed' ? err.message : t('login_failed'));
    else setError(t('error_generic'));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (step === 'password') {
        const res = await api.login(username.trim(), password, remember);
        if (res.status === 'totp') { setStep('totp'); setPassword(''); }
        else onSignedIn(res.user);
      } else {
        const res = await api.totp(code.trim());
        if (res.status === 'success') onSignedIn(res.user);
      }
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  return (
    <main className="login">
      <Wordmark />
      <UpdateReady />
      <SignInChurch />
      {step === 'totp' && (
        <div>
          <h1 className="page-title" style={{ fontSize: 32 }}>{t('totp_title')}</h1>
          <p className="hint">{t('totp_sub')}</p>
        </div>
      )}
      <form onSubmit={submit} aria-label={t('login_title')} style={{ display: 'grid', gap: 14 }}>
        {step === 'password' ? (
          <>
            <label className="field"><span>{t('login_username')}</span>
              <input className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
            </label>
            <label className="field"><span>{t('login_password')}</span>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('login_stay')}</label>
          </>
        ) : (
          <label className="field"><span>{t('totp_code')}</span>
            <input className="input num" style={{ fontSize: 24, letterSpacing: '0.1em' }} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6,8}" value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? t('busy') : step === 'password' ? t('login_submit') : t('totp_submit')}</button>
        {step === 'totp' && <button type="button" className="btn quiet" onClick={() => { setStep('password'); setCode(''); setError(null); }}>{t('back')}</button>}
      </form>
      {saved.length > 0 && (
        <div className="group" style={{ marginTop: 8 }}>
          <span className="group-label">{t('login_saved')}</span>
          <nav aria-label={t('login_saved')}>
            {saved.map((s) => <EventRow key={s.event.id} event={s.event} songs={s.songs.length} saved />)}
          </nav>
          <p className="hint">{t('login_saved_hint')}</p>
        </div>
      )}
      <div className="group" style={{ marginTop: 8 }}>
        <button className="menu-item" onClick={() => go('#/free')}><IconMetronome />{t('free_title')}</button>
        <p className="hint">{t('free_sub')}</p>
      </div>
      <InstallHint />
    </main>
  );
}
