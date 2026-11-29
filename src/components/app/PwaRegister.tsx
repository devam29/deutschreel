'use client';

import { useEffect } from 'react';

/* Switches on the service worker (public/sw.js) in the built app. */
export function PwaRegister() {
  useEffect(() => {
    // Not while developing: stored files would hide your changes.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // The app works without it; only the offline screen is missing.
    });
  }, []);
  return null;
}
