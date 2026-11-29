"""
Extracts the official Goethe A1 / A2 Wortliste PDFs into raw JSON
(content/vocab/raw/goethe-a1.json, goethe-a2.json, goethe-b1.json).

Uses WORD POSITIONS from PyMuPDF: the plain text layer is misaligned on some
pages, so "headword next to its sentence" can't be trusted from text order.

  A1: one column per page; headword at x≈143, example sentences at x≈237.
  A2: two columns per page; headword x≈36 / 305, example x≈107 / 376.
      Verbs take up to 3 lines: "bleiben, / bleibt, / ist geblieben".

Each printed row is split into (head part, example part) by x position.
Rows are then merged into entries; wrapped headwords are glued back together:
  "die Lebens-" + "mittel (Pl.)"     → "die Lebensmittel (Pl.)"
  "der/die" + "Bekannte, -n"         → "der/die Bekannte, -n"
  "der Bescheid" + "(bekommen/" + …  → "der Bescheid (bekommen/geben/sagen)"
  "ist erkältet" + "gewesen"         → verb form "ist erkältet gewesen"

Output per entry: { head, forms, examples[], page }.
"head" is the headword as printed (e.g. "der Arzt, -ä, e", "(sich) anmelden");
normalising (article, plural, lemma) happens in scripts/build-content.ts.
Run:  python scripts/extract-goethe.py
"""
import json
import os
import re
import sys

import fitz  # PyMuPDF

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF_DIR = os.path.join(ROOT, 'syllabus_pdfs')
OUT_DIR = os.path.join(ROOT, 'content', 'vocab', 'raw')

SENT_END = ('.', '!', '?', '…', '"', '“', '”', ':')
NOUN_RE = re.compile(r'^(der|die|das|de)(/(der|die|das))?\s')


def clean(t):
    return re.sub(r'\s+', ' ', t.replace('­', '')).strip()


def join_example_lines(lines):
    """Wrapped lines → sentences. A line continues the previous one if the previous
    didn't end a sentence, or if it is a dialogue answer ("– Nein, …")."""
    out = []
    for raw in lines:
        t = clean(raw)
        if not t:
            continue
        if out and (not out[-1].endswith(SENT_END) or t[:1] in '–-'):
            out[-1] = f'{out[-1]} {t}'
        else:
            out.append(t)
    return out


def page_rows(page, columns, y_min, y_max):
    """[(head_text, example_text)] in reading order, column by column."""
    words = page.get_text('words')
    out = []
    for head_x, ex_x, col_end in columns:
        # Words within 3pt vertically are one printed row (in the B1 list the example
        # font sits 2pt higher than the headword on the same line).
        col = sorted((round(w[1]), w[0], w[4]) for w in words
                     if head_x - 4 <= w[0] < col_end and y_min <= round(w[1]) <= y_max)
        rows = {}
        row_y = None
        for y, x, t in col:
            if row_y is None or y - row_y > 3:
                row_y = y
            rows.setdefault(row_y, []).append((x, t))
        for y in sorted(rows):
            ws = sorted(rows[y])
            head = clean(' '.join(t for x, t in ws if x < ex_x - 4))
            ex = clean(' '.join(t for x, t in ws if x >= ex_x - 4))
            out.append((head, ex))
    return out


def unbalanced(s):
    return s.count('(') > s.count(')')


def should_glue(prev_head, head):
    """Is `head` the wrapped rest of `prev_head`?"""
    if re.fullmatch(r'\((Sg|Pl|Sing)\.?\)', head):
        return True
    # An open bracket or "/" continues on the next line, but never for more than 3 lines
    # (a stray "(" in "da(r) (Bsp. darauf, …" must not swallow the rest of the list).
    if (unbalanced(prev_head) or prev_head.endswith('/')) and prev_head.count(' ') < 6 and not NOUN_RE.match(head):
        return True
    if prev_head.endswith('→') or prev_head.endswith(':') or prev_head.endswith(';'):
        return True  # "die Abwartin, -nen (CH) →" + "Hauswartin" (regional variant notes)
    if prev_head in ('der/die', 'der/das', 'die/das'):
        return True
    # "die Lebens-" + "mittel": a compound broken at a hyphen (not stems like "all-")
    if re.search(r'[A-Za-zäöüß]-$', prev_head) and NOUN_RE.match(prev_head) and head[:1].islower() and not NOUN_RE.match(head):
        return True
    return False


def glue(prev_head, head):
    if prev_head.endswith('-') and head[:1].islower():
        return prev_head[:-1] + head
    return f'{prev_head} {head}'


def build_entries(rows_by_page, split_verbs):
    entries = []
    for pno, rows in rows_by_page:
        for head, ex in rows:
            if head and (re.fullmatch(r'[A-ZÄÖÜ]', head) or head.isupper()):
                continue  # letter header, "ALPHABETISCHER WORTSCHATZ"
            prev = entries[-1] if entries else None
            if not head:
                if prev:
                    prev['_lines'].append(ex)
                continue
            if prev and not prev['_open'] and should_glue(prev['_raw'], head):
                prev['_raw'] = glue(prev['_raw'], head)
                prev['_lines'].append(ex)
                continue
            if prev and prev['_open']:  # next verb form
                prev['forms'].append(head)
                prev['_open'] = head.endswith(',') or head.endswith('/')
                prev['_lines'].append(ex)
                continue
            # A verb's last form wrapped onto the next line:
            #   "ist erkältet" + "gewesen", "hat sich" + "amüsiert", "hat beant-" + "wortet"
            last = prev['forms'][-1] if prev and prev['forms'] else ''
            if last and head[:1].islower() and not NOUN_RE.match(head) and (
                re.fullmatch(r'(\w+ )?gewesen', head)
                or last.endswith('-')
                or re.fullmatch(r'(hat|ist|hat/ist|ist/hat)( sich)?', last)
            ):
                prev['forms'][-1] = last[:-1] + head if last.endswith('-') else f'{last} {head}'
                prev['_lines'].append(ex)
                continue
            if prev and prev['forms'] and re.fullmatch(r'(\w+ )?gewesen', head):
                prev['forms'][-1] = f"{prev['forms'][-1]} {head}".replace('/ ', '/')
                prev['_lines'].append(ex)
                continue
            is_noun = bool(NOUN_RE.match(head))
            raw, forms = head, []
            if split_verbs and not is_noun and ',' in head and not unbalanced(head):
                # "abholen, holt ab," → head "abholen", forms ["holt ab"] (more may follow)
                parts = [p.strip() for p in head.split(',') if p.strip()]
                raw, forms = parts[0], parts[1:]
            entries.append({
                '_raw': raw,
                '_open': split_verbs and not is_noun and head.endswith(','),
                'forms': forms,
                '_lines': [ex],
                'page': pno,
            })
    out = []
    for e in entries:
        raw = e['_raw']
        forms = e['forms']
        if split_verbs and not NOUN_RE.match(raw) and ',' in raw and not unbalanced(raw):
            # "abholen, holt ab," → head "abholen", forms ["holt ab", …]
            parts = [p.strip() for p in raw.split(',') if p.strip()]
            raw, forms = parts[0], parts[1:] + forms
        out.append({
            'head': raw.rstrip(',').strip(),
            'forms': [f.rstrip(',').strip() for f in forms if f.strip(', ')],
            'examples': join_example_lines(e['_lines']),
            'page': e['page'],
        })
    return out


def extract(path, first_page, last_page, columns, y_min, y_max, split_verbs):
    doc = fitz.open(path)
    rows_by_page = [(p + 1, page_rows(doc[p], columns, y_min, y_max)) for p in range(first_page - 1, last_page)]
    return build_entries(rows_by_page, split_verbs)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    a1 = extract(os.path.join(PDF_DIR, 'A1.1_Goethe_A1_Wortliste.pdf'), 9, 27,
                 columns=[(143, 237, 560)], y_min=100, y_max=790, split_verbs=False)
    a2 = extract(os.path.join(PDF_DIR, 'A2.1_Goethe_A2_Wortliste.pdf'), 8, 31,
                 columns=[(36, 107, 300), (305, 376, 580)], y_min=100, y_max=790, split_verbs=True)
    # B1: the official list from goethe.de (saved as syllabus_pdfs/B1_Goethe_B1_Wortliste.pdf).
    # Same layout idea as A2; verbs have 4 forms (… fiel aus, ist ausgefallen).
    b1 = extract(os.path.join(PDF_DIR, 'B1_Goethe_B1_Wortliste.pdf'), 16, 102,
                 columns=[(35, 130, 300), (315, 409, 580)], y_min=60, y_max=785, split_verbs=True)
    for name, data in (('goethe-a1.json', a1), ('goethe-a2.json', a2), ('goethe-b1.json', b1)):
        with open(os.path.join(OUT_DIR, name), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        no_ex = sum(1 for e in data if not e['examples'])
        print(f'{name}: {len(data)} entries, {no_ex} without example', file=sys.stderr)


if __name__ == '__main__':
    main()
