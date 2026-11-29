import { NextRequest, NextResponse } from 'next/server';
import { detectCefrFromFilename, ingestPdfBuffer } from '@/lib/pdf-ingest';
import type { DbCefrLevel } from '@/db/seed-units';
import { requireLogin } from '@/lib/auth/guard';

/** Only used on the laptop (see below). */
export const maxDuration = 300;

const VALID_LEVELS: DbCefrLevel[] = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'];

function normalizeLevel(raw: string | undefined | null, fileName: string): DbCefrLevel {
  if (!raw) return detectCefrFromFilename(fileName);
  if (raw === 'A2.2/B1') return 'B1';
  if (VALID_LEVELS.includes(raw as DbCefrLevel)) return raw as DbCefrLevel;
  return detectCefrFromFilename(fileName);
}

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  // Online, course PDFs are too large (limit 4.5 MB) and too slow for the free server.
  if (process.env.VERCEL) {
    return NextResponse.json(
      { error: 'PDF import works only on your laptop (npm run dev). It uses the same database, so the words appear here too.' },
      { status: 501 }
    );
  }
  try {
    const contentType = req.headers.get('content-type') || '';
    let fileName = 'syllabus.pdf';
    let buffer: Buffer;
    let targetLevelRaw: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      targetLevelRaw = form.get('targetLevel') ? String(form.get('targetLevel')) : null;

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: 'Please attach a German course PDF file.' },
          { status: 400 }
        );
      }
      fileName = file.name || 'syllabus.pdf';
      const arrBuf = await file.arrayBuffer();
      buffer = Buffer.from(arrBuf);
    } else {
      const body = (await req.json()) as {
        fileName?: string;
        base64Pdf?: string;
        targetLevel?: string;
      };
      if (!body.fileName || !body.base64Pdf) {
        return NextResponse.json(
          { error: 'Please upload a valid German course PDF file.' },
          { status: 400 }
        );
      }
      fileName = body.fileName;
      targetLevelRaw = body.targetLevel || null;
      buffer = Buffer.from(body.base64Pdf, 'base64');
    }

    if (buffer.byteLength === 0) {
      return NextResponse.json({ error: 'Uploaded PDF file is empty.' }, { status: 400 });
    }

    const cefrLevel = normalizeLevel(targetLevelRaw, fileName);

    const result = await ingestPdfBuffer({
      buffer,
      fileName,
      cefrLevel,
      pagesPerBatch: 3,
      maxPages: 30,
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Could not ingest PDF syllabus right now.',
      },
      { status: 500 }
    );
  }
}
