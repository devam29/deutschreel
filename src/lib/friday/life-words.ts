/*
 * Words that touch Dev's life. A group is only active while Friday remembers a
 * matching fact: delete the fact on the Me tab and the group goes quiet.
 */

const GROUPS: { fact: RegExp; words: string }[] = [
  {
    fact: /zürich|zurich|\bsbb\b|\btrain|\btram/i,
    words: 'Zug Bahn Bahnhof Haltestelle Tram Bus Gleis Perron Billett Halbtax Fahrkarte Abfahrt Ankunft Verspätung umsteigen einsteigen aussteigen See Franken Velo',
  },
  {
    fact: /\beth\b|student|stud(y|ies)|master|universit/i,
    words: 'Universität Uni studieren Studium Student Studentin Prüfung Seminar Professor Projekt Bibliothek Mensa Semester Kurs Vorlesung Forschung',
  },
  { fact: /satellit|\bspace\b|astronom|raumfahrt/i, words: 'Satellit Himmel Mond Stern Sonne Rakete Weltraum Technik Antenne' },
  { fact: /\bindia|hindi/i, words: 'Indien indisch Heimat Ausland Gewürz scharf Flughafen Reise' },
  {
    fact: /cook|koch|recipe/i,
    words: 'kochen Küche Rezept Gemüse Reis Gewürz braten backen Topf Pfanne Herd Salz Pfeffer Zwiebel scharf Kartoffel',
  },
];

export function lifeWordSet(facts: string[]): Set<string> {
  const out = new Set<string>();
  for (const g of GROUPS) {
    if (facts.some((f) => g.fact.test(f))) for (const w of g.words.split(' ')) out.add(w.toLowerCase());
  }
  return out;
}

export function isLifeWord(german: string, words: Set<string>): boolean {
  return words.has(german.replace(/^(der|die|das|sich)\s+/i, '').trim().toLowerCase());
}
