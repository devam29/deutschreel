/*
 * Word-by-word comparison for the Write mode: which words of the corrected text
 * are new or changed. Done in code (not by the AI), so the highlighting always
 * matches the two texts.
 */

export interface DiffPart {
  text: string;
  kind: 'same' | 'added' | 'removed';
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

export function diffWords(before: string, after: string): DiffPart[] {
  const a = words(before);
  const b = words(after);
  // Longest common subsequence (texts are a few sentences, so the table stays small).
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffPart[] = [];
  const push = (text: string, kind: DiffPart['kind']) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += ` ${text}`;
    else out.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push(b[j], 'same');
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || lcs[i + 1][j] >= lcs[i][j + 1])) {
      push(a[i], 'removed');
      i++;
    } else {
      push(b[j], 'added');
      j++;
    }
  }
  return out;
}

/** Lowercase, single spaces, no punctuation: for "did he type it correctly?" and for matching quotes. */
export function plain(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:"'„“”‚‘’()…–—-]/g, ' ')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Typed answer check: capital letters matter in German, punctuation and ß/ss do not. */
export function typedCorrectly(typed: string, expected: string): boolean {
  const norm = (s: string) =>
    s
      .replace(/[.,!?;:"'„“”‚‘’()…]/g, ' ')
      .replace(/ß/g, 'ss')
      .replace(/\s+/g, ' ')
      .trim();
  return norm(typed) === norm(expected);
}
