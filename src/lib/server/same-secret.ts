import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** How long the check takes tells nothing about the secret, nor about its length. */
export const sameSecret = (sent: string, secret: string): boolean => timingSafeEqual(digest(sent), digest(secret));
