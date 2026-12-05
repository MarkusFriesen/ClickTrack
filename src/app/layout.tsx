import type { Metadata, Viewport } from 'next';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './globals.css';
import startup from '@/lib/startup-images.json';

// iOS launch images, drawn by scripts/make-icons.mjs (device-width/height are the portrait CSS size on iOS)
const startupImage = startup.screens.flatMap(({ w, h, dpr, landscape }) => {
  const media = (o: string) => `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: ${o})`;
  const portrait = { url: `/splash/apple-splash-${w * dpr}x${h * dpr}.png`, media: media('portrait') };
  return landscape ? [portrait, { url: `/splash/apple-splash-${h * dpr}x${w * dpr}.png`, media: media('landscape') }] : [portrait];
});

export const metadata: Metadata = {
  title: 'ClickTrack',
  description: 'Click tracks with spoken count-in and section cues for the songs of a ChurchTools service.',
  applicationName: 'ClickTrack',
  appleWebApp: { capable: true, title: 'ClickTrack', statusBarStyle: 'black-translucent', startupImage },
  formatDetection: { telephone: false },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
  // Next writes only mobile-web-app-capable; older iOS versions need the apple- name for a full-screen launch
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  themeColor: '#1c1712',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// Chrome offers installing once per page load, possibly before the app has started: keep the offer for the
// install button (src/lib/client/pwa.ts).
const keepInstallOffer = "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__ctInstall=e});";
// Older iOS versions report a home-screen app only through navigator.standalone (globals.css: html[data-standalone]).
const markStandalone = "if(navigator.standalone)document.documentElement.setAttribute('data-standalone','');";

/**
 * The first paint, before any script runs: oak with the mark, exactly like the launch screens (the iOS launch
 * images are drawn with the mark at this size). The app hides it once it knows what to show (html[data-ready]).
 */
function Splash() {
  return (
    <div id="splash" aria-hidden="true">
      <svg viewBox="0 0 512 512" width="160" height="160">
        <rect x="106" y="64" width="300" height="356" rx="18" fill="#efe9dc" />
        <rect x="240" y="154" width="52" height="210" rx="3" fill="#1c1712" />
        <path d="M194 176 266 154" stroke="#1c1712" strokeWidth="52" strokeLinecap="round" />
        <rect x="182" y="346" width="156" height="36" rx="3" fill="#1c1712" />
        <path d="M134 86l28 18-28 18" fill="none" stroke="#8a6a2a" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="66" y="443" width="380" height="18" rx="2" fill="#c9a45c" />
      </svg>
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: keepInstallOffer + markStandalone }} />
        <noscript><style>{'#splash{display:none}'}</style></noscript>
      </head>
      <body>
        <Splash />
        {children}
      </body>
    </html>
  );
}
