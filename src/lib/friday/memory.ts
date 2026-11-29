import type { DbClient } from '@/db/client';
import { plain } from './diff';
import type { MemoryFact } from './types';

/*
 * What Friday remembers about Dev. Facts are short sentences he can read and
 * delete on the Me tab. Anything that looks private is refused HERE, in code,
 * even if the AI suggests it.
 */

export const MAX_FACTS = 60;
export const MAX_FACT_LENGTH = 140;
export const MAX_NEW_PER_CHAT = 3;

/** Seeded once from the project brief, so she knows the basics. Deletable like any other. */
const STARTER_FACTS = [
  'Lives in Zürich.',
  "Is a Master's student at ETH.",
  'Is from India; mother tongue is Hindi, studies in English.',
  'Wants a solid A2 in German by mid-February 2027, then B1.',
  'Travels with the SBB.',
  'Is interested in satellites.',
  'Likes cooking.',
];

const SENSITIVE: [string, RegExp][] = [
  ['password', /pass ?word|passwort|kennwort|passcode|\bpin\b|\botp\b|\blogin\b|log-in|api.?key|security (question|code)|पासवर्ड/i],
  [
    'money',
    /\bmoney\b|salary|income|wage|savings|\bdebt|\bloan|mortgage|\bbank|\biban\b|credit card|debit card|twint|\brent (is|of|costs)|pays? .*rent|\bearns?\b|\bchf\b|\bfranken\b|\beuros?\b|\brupees?\b|[€$₹£]|\bgehalt\b|\blohn\b|schulden|kredit|\bkonto\b|\bgeld\b|stipend|scholarship amount|\btax(es)?\b|steuer|पैस|वेतन|कर्ज|बैंक/i,
  ],
  [
    'health',
    /health|\bill(ness)?\b|\bsick|disease|diagnos|medic|therap|depress|anxi|stress disorder|\badhd\b|autis|allerg|pregnan|surgery|hospital|doctor|\bpain\b|headache|fever|disab|weight|diet(ing)?\b|mental|krank|\barzt|ärztin|schmerz|fieber|gesundheit|बीमार|दवा|इलाज|डॉक्टर/i,
  ],
  [
    'very private',
    /religio|\bgod\b|pray|caste|politic|\bvot(e|es|ing)\b|sexual|\bsex\b|\bgay\b|lesbian|queer|girlfriend|boyfriend|\bpartner\b|dating|marri|divorc|break.?up|crush\b|lonely|passport|\bvisa\b|residence permit|\bpermit (number|no)|ausweis|aufenthalt|\bahv\b|criminal|police|lawsuit|address|adresse|\b\w*(strasse|straße|gasse|weg) ?\d+|phone number|telefonnummer|date of birth|birthday|born on|नौकरी से निकाल|धर्म|शादी/i,
  ],
  ['number or contact', /\d{5,}|\d[\d .\/-]{6,}\d|@[a-z0-9.-]+\.[a-z]{2,}|https?:\/\//i],
];

/** Why a fact may not be stored, or null if it is fine. */
export function sensitiveReason(fact: string): string | null {
  for (const [why, re] of SENSITIVE) if (re.test(fact)) return why;
  return null;
}

export async function seedMemoryOnce(db: DbClient): Promise<void> {
  const claim = await db.query<{ key: string }>(
    `INSERT INTO friday_state (key, value) VALUES ('memory_seeded', '1') ON CONFLICT (key) DO NOTHING RETURNING key`
  );
  if (claim.rows.length === 0) return;
  for (const fact of STARTER_FACTS) {
    await db.query(`INSERT INTO friday_memory (fact, source) VALUES ($1, 'brief')`, [fact]);
  }
}

export async function listFacts(db: DbClient): Promise<MemoryFact[]> {
  await seedMemoryOnce(db);
  const r = await db.query<{ id: number; fact: string; source: string; created_at: string }>(
    `SELECT id, fact, source, created_at::text AS created_at FROM friday_memory ORDER BY id DESC`
  );
  return r.rows.map((x) => ({ id: Number(x.id), fact: x.fact, source: x.source, createdAt: x.created_at }));
}

/** Saves the facts that pass the filter and are new. Returns what was saved. */
export async function addFacts(db: DbClient, facts: unknown[], source: 'chat' | 'brief' = 'chat'): Promise<string[]> {
  const existing = await listFacts(db);
  const known = new Set(existing.map((f) => plain(f.fact)));
  const saved: string[] = [];
  for (const raw of facts) {
    if (saved.length >= MAX_NEW_PER_CHAT || existing.length + saved.length >= MAX_FACTS) break;
    if (typeof raw !== 'string') continue;
    const fact = raw.replace(/\s+/g, ' ').trim();
    if (fact.length < 8 || fact.length > MAX_FACT_LENGTH) continue;
    if (sensitiveReason(fact) || known.has(plain(fact))) continue;
    await db.query(`INSERT INTO friday_memory (fact, source) VALUES ($1, $2)`, [fact, source]);
    known.add(plain(fact));
    saved.push(fact);
  }
  return saved;
}

/** Dev asked Friday to forget this: the row is really removed. */
export async function forgetFact(db: DbClient, id: number): Promise<boolean> {
  const r = await db.query<{ id: number }>(`DELETE FROM friday_memory WHERE id = $1 RETURNING id`, [id]);
  return r.rows.length > 0;
}
