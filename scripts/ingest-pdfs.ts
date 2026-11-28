import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { closeDb, ensureDbReady } from '../src/db/client';
import { seedDatabase } from '../src/db/seed';
import { detectCefrFromFilename, ingestPdfBuffer } from '../src/lib/pdf-ingest';

async function main() {
  await ensureDbReady();

  const pdfDir = path.resolve(process.cwd(), 'syllabus_pdfs');
  fs.mkdirSync(pdfDir, { recursive: true });

  const pdfFiles = fs
    .readdirSync(pdfDir)
    .filter((f) => f.toLowerCase().endsWith('.pdf'))
    .sort();

  if (pdfFiles.length === 0) {
    console.log(
      '[ingest-pdfs] ./syllabus_pdfs/ is currently empty. Seeding 216 rich A1.1->B1 starter items...'
    );
    const seeded = await seedDatabase();
    console.log(
      `[ingest-pdfs] Ready! Seeded ${seeded.units} units, ${seeded.grammarCount} grammar patterns, and ${seeded.insertedItems} lexicon items.`
    );
    await closeDb();
    return;
  }

  console.log(`[ingest-pdfs] Found ${pdfFiles.length} PDF(s) in ./syllabus_pdfs/`);
  let totalWords = 0;
  let totalGrammar = 0;
  let totalDupes = 0;

  for (const fileName of pdfFiles) {
    const fullPath = path.join(pdfDir, fileName);
    try {
      const buffer = fs.readFileSync(fullPath);
      const cefrLevel = detectCefrFromFilename(fileName);
      console.log(`\n[ingest-pdfs] Processing "${fileName}" (level: ${cefrLevel})...`);

      const result = await ingestPdfBuffer({
        buffer,
        fileName,
        cefrLevel,
        pagesPerBatch: 3,
        maxPages: 120,
        onProgress: (msg) => console.log(`  -> ${msg}`),
      });

      totalWords += result.wordsInserted;
      totalGrammar += result.grammarInserted;
      totalDupes += result.wordsSkippedDuplicate;
      console.log(
        `[ingest-pdfs] Done "${fileName}" (${result.mode}, ${result.pageCount}p): +${result.wordsInserted} items (${result.wordsSkippedDuplicate} dupes), +${result.grammarInserted} grammar.`
      );
    } catch (err) {
      console.warn(
        `[ingest-pdfs] Warning on "${fileName}": ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const db = await ensureDbReady();
  const [itemsRes, unitsRes, grammarRes] = await Promise.all([
    db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM lexicon_items'),
    db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM curriculum_units'),
    db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM grammar_patterns'),
  ]);

  console.log(
    `\n[ingest-pdfs] Batch complete! Added +${totalWords} new items (${totalDupes} dupes skipped) and +${totalGrammar} grammar patterns.`
  );
  console.log(
    `[ingest-pdfs] Postgres totals -> ${unitsRes.rows[0].cnt} units | ${itemsRes.rows[0].cnt} lexicon items | ${grammarRes.rows[0].cnt} grammar patterns.`
  );
  await closeDb();
}

main().catch(async (err) => {
  console.error('[ingest-pdfs] Fatal error:', err);
  await closeDb();
  process.exit(1);
});
