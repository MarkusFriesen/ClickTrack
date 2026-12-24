'use client';

import { useState } from 'react';
import { ApiError, api } from '@/lib/client/api';
import { useI18n } from '@/lib/i18n';
import type { SessionUser } from '@/lib/types';

/**
 * Signing in with the ChurchTools account: name and password, then the code of the authenticator app if it asks for
 * one.
 */
export function useLogin(onSignedIn: (user: SessionUser) => void, onCodeStep: () => void) {
  const { t } = useI18n();
  const [step, setStep] = useState<'password' | 'totp'>('password');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorText = (err: unknown) => {
    if (!(err instanceof ApiError)) return t('error_generic');
    if (err.status === 0) return t('error_offline');
    if (err.status === 429) return t('login_tooMany');
    if (err.status === 401) return err.message && err.message !== 'Login failed' ? err.message : t('login_failed');
    return t('error_generic');
  };
  const attempt = async (request: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await request();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return {
    step,
    busy,
    error,
    submitPassword: (username: string, password: string, remember: boolean) =>
      attempt(async () => {
        const res = await api.login(username.trim(), password, remember);
        if (res.status === 'totp') {
          setStep('totp');
          onCodeStep();
        } else onSignedIn(res.user);
      }),
    submitCode: (code: string) =>
      attempt(async () => {
        const res = await api.totp(code.trim());
        if (res.status === 'success') onSignedIn(res.user);
      }),
    backToPassword: () => {
      setStep('password');
      setError(null);
    },
  };
}
