import type { MetadataRoute } from 'next';

/* Tells the phone how to install the app. Served at /manifest.webmanifest (public). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'DeutschReel',
    short_name: 'Deutsch',
    description: 'Your personal German tutor: one clear mission a day.',
    start_url: '/',
    scope: '/',
    display: 'standalone', // full screen, without browser bars
    orientation: 'portrait',
    background_color: '#0D0F1E',
    theme_color: '#0D0F1E',
    lang: 'en',
    categories: ['education'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
