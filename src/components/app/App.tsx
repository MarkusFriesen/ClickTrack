'use client';

import { I18nProvider } from '@/lib/i18n';
import { AudioNotice } from './AudioNotice';
import { Router } from './Router';
import { ServiceWorker } from './ServiceWorker';

export function App() {
  return (
    <I18nProvider>
      <ServiceWorker />
      <AudioNotice />
      <Router />
    </I18nProvider>
  );
}
