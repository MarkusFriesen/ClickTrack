'use client';

// Interface language: English base, German translation. Chosen from the browser, switchable in settings.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SectionKind } from './track';
import { en, type Messages } from './messages/en';
import { de } from './messages/de';
import { getPref, setPref } from './client/offline';

export type Lang = 'en' | 'de';
const DICTS: Record<Lang, Messages> = { en, de };

export type MessageKey = keyof Messages;
type Vars = Record<string, string | number>;

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, vars?: Vars) => string;
  /** Display name of a section kind, with its number ("Verse 2"). */
  section: (kind: SectionKind, n?: number) => string;
  /** Plural helper: picks key_one / key_other. */
  plural: (base: string, count: number, vars?: Vars) => string;
  dateTime: (iso: string, opts: Intl.DateTimeFormatOptions) => string;
}

const Ctx = createContext<I18n | null>(null);

function format(template: string, vars?: Vars): string {
  return vars ? template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : template;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  useEffect(() => {
    void getPref<Lang | null>('lang', null).then((stored) => {
      const browser = navigator.languages?.some((l) => l.toLowerCase().startsWith('de')) ? 'de' : 'en';
      setLangState(stored ?? browser);
    });
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    void setPref('lang', l);
  }, []);
  const value = useMemo<I18n>(() => {
    const dict = DICTS[lang];
    const t = (key: MessageKey, vars?: Vars) => format(dict[key] ?? en[key] ?? key, vars);
    return {
      lang,
      setLang,
      t,
      section: (kind, n) => t(`section_${kind}` as MessageKey) + (n ? ` ${n}` : ''),
      plural: (base, count, vars) => t(`${base}_${count === 1 ? 'one' : 'other'}` as MessageKey, { count, ...vars }),
      dateTime: (iso, opts) =>
        iso ? new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', opts).format(new Date(iso)) : '',
    };
  }, [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n outside I18nProvider');
  return ctx;
}
