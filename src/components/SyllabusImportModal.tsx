'use client';

import { useRef, useState } from 'react';
import { Check, FileText, FileUp, Loader2, X } from 'lucide-react';
import type { CefrLevel, ImportedPdfPack } from '@/types';
import { CEFR_ORDER } from '@/utils/engine';

interface SyllabusImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  importedPacks: ImportedPdfPack[];
  onImportComplete: (summary: string, unitId: number) => void;
}

const MAX_PDF_BYTES = 25 * 1024 * 1024;

export function SyllabusImportModal({
  isOpen,
  onClose,
  importedPacks,
  onImportComplete,
}: SyllabusImportModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetLevel, setTargetLevel] = useState<CefrLevel>('A1.2');
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    fileName: string;
    unitId: number;
    pageCount: number;
    wordsInserted: number;
    grammarInserted: number;
    summary: string;
    sampleItems: {
      id: number;
      german_text: string;
      english_meaning: string;
      hindi_devanagari: string;
      item_type: string;
    }[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (file: File | null) => {
    setErrorMsg(null);
    setResult(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMsg('Please select a .pdf file (German textbook chapter or course notes).');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setErrorMsg('This PDF is larger than 25 MB. Please split it into smaller files and import them one by one.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleExtract = async () => {
    if (!selectedFile) {
      setErrorMsg('Choose a German course PDF file first.');
      return;
    }

    setErrorMsg(null);
    setIsExtracting(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('targetLevel', targetLevel);

      const res = await fetch('/api/ingest-pdf', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Could not read this PDF right now.');
      }

      setResult(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'PDF extraction failed. Please try again.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirm = () => {
    if (!result) return;
    onImportComplete(result.summary, result.unitId);
    setSelectedFile(null);
    setResult(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-modal-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E3DC] p-6 pb-[calc(1.5rem+var(--safe-bottom))] sm:pb-6 space-y-5 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#1D4ED8]">
              Add your course material
            </p>
            <h2
              id="syllabus-modal-title"
              className="mt-1 font-display text-xl font-bold text-[#18181B]"
            >
              Import a course PDF
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close My Syllabus modal"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#71717A] hover:bg-[#F4F4F5] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {process.env.NEXT_PUBLIC_HOSTED === '1' ? (
          <div className="space-y-3 pb-2">
            <p className="text-sm text-[#52525B] leading-relaxed">
              <b>PDF import works only on your laptop.</b> Course PDFs are too large and take too long for the free online server.
            </p>
            <p className="text-sm text-[#52525B] leading-relaxed">
              On the laptop, run <code>npm run dev</code>, open the app and import the PDF there. It uses the same database, so the words appear on your phone too.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-xl bg-[#18181B] text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <>
        <p className="text-sm text-[#52525B] leading-relaxed">
          Reads your German course PDF page by page and adds its words (with der/die/das and plurals), example sentences and grammar to the app, with Hindi hints where they help.
        </p>

        {/* CEFR Level Picker */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#3F3F46]">
            Tag this PDF&rsquo;s CEFR level
          </span>
          <div className="grid grid-cols-5 gap-1.5 p-1 rounded-xl bg-[#F3F2EE]">
            {CEFR_ORDER.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setTargetLevel(lvl)}
                className={`py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  targetLevel === lvl
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* File Dropzone */}
        <div className="space-y-2">
          <label
            htmlFor="syllabus-pdf-input"
            className="block rounded-2xl border-2 border-dashed border-[#D6D3CD] hover:border-[#1D4ED8] bg-[#FAF9F6] p-6 text-center transition-colors cursor-pointer"
          >
            <input
              ref={fileInputRef}
              id="syllabus-pdf-input"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
            <FileUp className="w-7 h-7 mx-auto text-[#1D4ED8] mb-2" aria-hidden="true" />
            {selectedFile ? (
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#18181B]">{selectedFile.name}</p>
                <p className="text-xs font-mono text-[#71717A]">
                  {(selectedFile.size / 1024).toFixed(0)} KB · Ready to import
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#18181B]">
                  Tap to choose a German course PDF
                </p>
                <p className="text-xs text-[#71717A]">
                  Netzwerk, Menschen, Goethe, studio d, or class notes (.pdf up to 25 MB)
                </p>
              </div>
            )}
          </label>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]"
          >
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#15803D]">
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>
                Inserted {result.wordsInserted} items &amp; {result.grammarInserted} grammar patterns ({result.pageCount} pages)
              </span>
            </div>
            <p className="text-xs text-[#166534]">{result.summary}</p>
            {result.sampleItems.length > 0 && (
              <ul className="space-y-1.5 text-xs text-[#18181B]">
                {result.sampleItems.slice(0, 5).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 bg-white/80 rounded-lg px-3 py-2 border border-[#DCFCE7]"
                  >
                    <span className="font-semibold truncate">{item.german_text}</span>
                    <span className="text-[#C2410C] shrink-0 truncate max-w-[160px]">
                      {item.hindi_devanagari || item.english_meaning}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-[#52525B] hover:bg-[#F4F4F5] cursor-pointer"
          >
            Cancel
          </button>

          {result ? (
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] cursor-pointer"
            >
              Open Imported Unit in Feed
            </button>
          ) : (
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => void handleExtract()}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Importing…</span>
                </>
              ) : (
                <span>Import PDF</span>
              )}
            </button>
          )}
        </div>

        {importedPacks.length > 0 && (
          <div className="pt-4 border-t border-[#ECEAE4] space-y-2">
            <p className="text-xs font-semibold text-[#71717A]">
              Imported PDFs ({importedPacks.length})
            </p>
            <div className="space-y-1.5">
              {importedPacks.map((pack) => (
                <div
                  key={pack.id}
                  className="flex items-center justify-between gap-3 text-xs px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#ECEAE4]"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#18181B] truncate">
                    <FileText className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span className="truncate">{pack.fileName}</span>
                  </span>
                  <span className="font-mono text-[#71717A] shrink-0">
                    {pack.level} · {pack.cardCount} items
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
