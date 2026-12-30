import type { Metadata } from 'next';
import { Display } from '@/components/display/Display';
import { I18nProvider } from '@/lib/i18n';

export const metadata: Metadata = { title: 'ClickTrack Beamer' };

/** The window on the projector ("Beamer display" in docs/guide.md). It works offline: the service worker keeps it. */
export default function DisplayPage() {
  return (
    <I18nProvider>
      <Display />
    </I18nProvider>
  );
}
