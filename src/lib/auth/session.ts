/*
 * The login cookie. It holds only "valid until <time>" plus a signature.
 * The signing key is derived from APP_PASSWORD, so:
 *   - nobody can make a cookie without knowing the password, and
 *   - changing the password logs out every device.
 * Uses Web Crypto only, so it runs in the middleware and in routes.
 */

export const SESSION_COOKIE = 'dr_session';
export const SESSION_DAYS = 90;
/** A cookie older than this is quietly replaced, so a device in regular use stays logged in. */
export const RENEW_AFTER_DAYS = 7;
export const SESSION_SECONDS = SESSION_DAYS * 86_400;
/** Slow on purpose: makes guessing the password from a stolen cookie expensive. */
const KEY_ROUNDS = 150_000;

export function appPassword(): string | null {
  return process.env.APP_PASSWORD?.trim() || null;
}

const keys = new Map<string, Promise<CryptoKey>>();

function signingKey(password: string): Promise<CryptoKey> {
  let key = keys.get(password);
  if (!key) {
    key = (async () => {
      const enc = new TextEncoder();
      const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('deutschreel-session-v1'), iterations: KEY_ROUNDS },
        base,
        { name: 'HMAC', hash: 'SHA-256', length: 256 },
        false,
        ['sign', 'verify']
      );
    })();
    keys.clear(); // only the current password is worth remembering
    keys.set(password, key);
  }
  return key;
}

const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));

export async function createSession(password: string, now: number = Date.now()): Promise<string> {
  const body = `v1.${now + SESSION_SECONDS * 1000}`;
  const sig = await crypto.subtle.sign('HMAC', await signingKey(password), new TextEncoder().encode(body));
  return `${body}.${toHex(sig)}`;
}

/** null = no valid session. */
export async function readSession(
  token: string | undefined | null,
  password: string,
  now: number = Date.now()
): Promise<{ expires: number; renew: boolean } | null> {
  const m = /^(v1\.(\d{10,16}))\.([0-9a-f]{64})$/.exec(token ?? '');
  if (!m) return null;
  const expires = Number(m[2]);
  if (expires <= now) return null;
  // verify() compares in constant time.
  const ok = await crypto.subtle.verify('HMAC', await signingKey(password), fromHex(m[3]), new TextEncoder().encode(m[1]));
  if (!ok) return null;
  return { expires, renew: expires - now < (SESSION_DAYS - RENEW_AFTER_DAYS) * 86_400_000 };
}

export function cookieSettings(maxAge: number = SESSION_SECONDS) {
  return {
    httpOnly: true, // page scripts cannot read it
    secure: process.env.NODE_ENV === 'production', // https only when deployed
    sameSite: 'lax' as const, // not sent with requests other websites make
    path: '/',
    maxAge,
  };
}
