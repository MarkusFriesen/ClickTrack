import { ApiError } from '@/lib/client/api';
import type { useI18n } from '@/lib/i18n';

/** What to tell the user when a call failed: no network, signed out, no right to change the track, or `other`. */
export function apiErrorText(err: unknown, t: ReturnType<typeof useI18n>['t'], other: string): string {
  if (err instanceof ApiError && err.status === 0) return t('needsNetwork');
  if (err instanceof ApiError && err.status === 401) return t('error_signedOut');
  if (err instanceof ApiError && err.status === 403) return t('edit_notAllowed');
  return other;
}
