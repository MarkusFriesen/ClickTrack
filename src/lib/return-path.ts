/** Only used to resolve the path; `.invalid` never exists. */
const BASE = 'http://app.invalid';

/**
 * Where to go after joining: `next` if it is a page of this app (never another site), else "/". Resolved like the
 * browser does it, which ignores tabs and line breaks and reads "\" as "/": what looks like a path can be another site.
 */
export function safeReturnPath(next: string | null): string {
  if (!next?.startsWith('/') || !URL.canParse(next, BASE)) return '/';
  const url = new URL(next, BASE);
  // "/.//site" resolves to the path "//site", which would again be another site
  if (url.origin !== BASE || url.pathname.startsWith('//')) return '/';
  if (/^\/(join|api)(\/|$)/.test(url.pathname)) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}
