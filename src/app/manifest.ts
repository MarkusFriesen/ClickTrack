import type { MetadataRoute } from 'next';

// Chrome builds its launch screen from name, background_color and the 512 icon; the icon is the mark on the same
// oak, so the launch screen, the page's first paint (components/app/Splash.tsx) and the app share one ground.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'ClickTrack',
    short_name: 'ClickTrack',
    description: 'Click tracks with spoken cues for the songs of a service.',
    lang: 'en',
    dir: 'ltr',
    categories: ['music', 'utilities'],
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#1c1712',
    theme_color: '#1c1712',
    // opening the app again from its icon brings the running window forward instead of reloading it (no song is cut
    // off)
    launch_handler: { client_mode: ['focus-existing', 'auto'] },
    prefer_related_applications: false,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
