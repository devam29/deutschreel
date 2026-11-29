'use client';

import { useEffect } from 'react';

/*
 * If a request is refused because the login ran out (or the password changed),
 * go to the login page instead of showing a broken screen.
 */
export function AuthWatch() {
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const res = await original.apply(window, args);
      const url = new URL(args[0] instanceof Request ? args[0].url : String(args[0]), window.location.origin);
      const ours = url.origin === window.location.origin && url.pathname.startsWith('/api/') && url.pathname !== '/api/login';
      if (res.status === 401 && ours && window.location.pathname !== '/login') {
        window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      }
      return res;
    };
    return () => {
      window.fetch = original;
    };
  }, []);
  return null;
}
