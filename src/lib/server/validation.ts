import { HttpError } from './http';

/** ChurchTools ids must be positive integers (they are interpolated into ChurchTools URLs). */
export function parseId(raw: string, what = 'id'): number {
  if (!/^\d{1,9}$/.test(raw) || Number(raw) <= 0) throw new HttpError(400, `Invalid ${what}`);
  return Number(raw);
}

export const parseEventId = (raw: string): number => parseId(raw, 'event id');
