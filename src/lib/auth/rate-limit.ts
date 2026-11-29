import crypto from 'node:crypto';
import type { DbClient } from '@/db/client';

/*
 * Brakes on password guessing. Counted in the database, because online the app
 * runs on short-lived servers that don't share memory.
 *   - 5 wrong passwords from one address in 15 minutes → wait
 *   - 30 wrong passwords from anywhere in 60 minutes   → everybody waits
 * (Devices that are already logged in are never affected.)
 */

export const PER_ADDRESS = { max: 5, minutes: 15 };
export const OVERALL = { max: 30, minutes: 60 };

/** The address is stored only as a fingerprint. */
export const addressKey = (ip: string) => crypto.createHash('sha256').update(`dr-login:${ip}`).digest('hex').slice(0, 32);

export type Attempt = { allowed: true; id: number } | { allowed: false; retryAfterSeconds: number };

/** Books the attempt as "failed" BEFORE the password is checked, so parallel guesses can't slip past. */
export async function reserveAttempt(db: DbClient, ip: string, now: Date = new Date()): Promise<Attempt> {
  const who = addressKey(ip);
  const since = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  return db.transaction(async (tx) => {
    await tx.query(`SELECT pg_advisory_xact_lock(7001)`);
    await tx.query(`DELETE FROM login_attempts WHERE at < $1`, [since(7 * 24 * 60)]); // old bookkeeping
    for (const limit of [
      { ...PER_ADDRESS, where: 'AND address = $2', params: [who] },
      { ...OVERALL, where: '', params: [] as string[] },
    ]) {
      const r = await tx.query<{ n: number; oldest: string | null }>(
        `SELECT COUNT(*)::int AS n, MIN(at) AS oldest FROM login_attempts WHERE NOT ok AND at > $1 ${limit.where}`,
        [since(limit.minutes), ...limit.params]
      );
      if (Number(r.rows[0].n) >= limit.max) {
        const free = new Date(r.rows[0].oldest!).getTime() + limit.minutes * 60_000;
        return { allowed: false as const, retryAfterSeconds: Math.max(1, Math.ceil((free - now.getTime()) / 1000)) };
      }
    }
    const ins = await tx.query<{ id: number }>(`INSERT INTO login_attempts (address, ok, at) VALUES ($1, FALSE, $2) RETURNING id`, [
      who,
      now.toISOString(),
    ]);
    return { allowed: true as const, id: Number(ins.rows[0].id) };
  });
}

/** Right password: this address starts with a clean sheet again. */
export async function attemptSucceeded(db: DbClient, ip: string): Promise<void> {
  await db.query(`UPDATE login_attempts SET ok = TRUE WHERE address = $1`, [addressKey(ip)]);
}

/** Same time whether the guess is close or not. */
export function samePassword(given: string, real: string): boolean {
  const h = (s: string) => crypto.createHash('sha256').update(s).digest();
  return crypto.timingSafeEqual(h(given), h(real));
}
