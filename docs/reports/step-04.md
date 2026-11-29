# Step 4 report: vocabulary rebuilt from the official lists

Written 29 November 2026. **A1, A2 and the Swiss list are done and in your database. B1 is not added yet** (your decision).

---

## 1. In short

- **1,538 new words** replaced the old imported ones: A1 770, A2 658, Swiss 110.
- **Your progress carried over.** All 148 studied cards are still there: 118 moved to the new words, 30 stay as old-style reviews.
- **A2 goal: 4% → 8%** (now 117 of 1,428 official words).
- **Claude wrote most of the word data**, not Gemini, because Gemini's free limit ran out.
- **Checks:** 70 tests pass, lint passes, build passes, 0 entries fail validation.

---

## 2. What changed

### 2.1 Word lists now live in files (and in git)

`content/vocab/a1.json`, `a2.json`, `ch.json` are the source of truth. The database is filled from them. `b1.json` is empty.

Each word has: a fixed ID, article, plural, word type, level, topics, English, Hindi, Hindi bridge (only if real), German and English example, Swiss note, source.

### 2.2 Where the words came from

| Source | Raw entries | In the app |
|---|---|---|
| Goethe A1 list (alphabetical pages) | 687 | A1: 770 |
| Goethe A2 list (alphabetical pages) | 1,176 | A2: 658 (words already in A1 stay in A1) |
| Word-group pages of both lists (days, months, numbers, colours …), typed by hand | 163 rows | included above |
| Swiss list plus words marked "CH" in the Goethe lists | 103 seed words | Swiss: 110 |
| Goethe B1 list | 3,103 | **0 (1,802 words waiting)** |

**B1 source:** the official "Goethe-Zertifikat B1 Wortliste" downloaded from [goethe.de](https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_B1_Wortliste.pdf). It is extracted and saved in `content/vocab/raw/goethe-b1.json`. The fallback PDF was not needed.

**Examples:** 1,234 are the official Goethe sentences. 304 were written by Claude or Gemini, where the list had none or its sentence was broken or didn't fit.

### 2.3 Who filled in the meanings

| | Words |
|---|---|
| Gemini (`gemini-3.8-flash`), kept as answered | 250 |
| Gemini, then corrected by Claude | 30 |
| Claude | the rest (about 1,260) |

(11 more list entries were dropped as duplicates or broken lines.)

Claude's answers go into the same saved-answers file as Gemini's, marked `"source": "claude"`, so the build and validation work the same way.

### 2.4 The A1.1 / A1.2 and A2.1 / A2.2 split rule

Each Goethe word gets a score; lower means "learn earlier".

1. Start with a 1–5 "how basic is it" rating (1 = first-week survival word).
2. Subtract 1 for small grammar words (pronouns, prepositions, numbers …).
3. Subtract 0.5 for everyday topics (person, family, food, shopping, home, time …).
4. Sort by score (ties keep list order). The lower half is `.1`, the upper half `.2`.

Result: A1.1 385, A1.2 385, A2.1 329, A2.2 329.

The rating in point 1 is a judgement by Claude or Gemini. **No word-frequency database was used.** Swiss words got their level by hand.

### 2.5 In the app

- Missions and the level check use only the new words.
- Old words are switched off, **not deleted**.
- The A2 goal counts the official A1 + A2 words (Swiss words don't count towards it).
- B1 shows as "not added yet": a note on Path, a note on Me if you pick B1, the goal stays on A2, and the level check asks no B1 words (it still asks B1 grammar).
- Verbs like *sich freuen* now show "freut sich, hat sich gefreut".
- A new command, `scripts/claude-enrich.ts`, adds words in batches and can stop and resume at any point.
- `build-content.ts` now calls Gemini only if you add `--gemini`, and stops if the quota is used up.

---

## 3. Quality check

### 3.1 Teacher review (random samples of 100 words)

| Round | Errors | What happened |
|---|---|---|
| 1 | **5%** (over your 3% limit) | Fixed each type of error across the whole set |
| 2 (new sample) | 2% | Fixed both, then checked every Hindi bridge |
| 3 (after adding word groups) | 1% | Fixed |
| 4 (final set of 1,538) | no clear errors found | — |

**Errors found, with examples:**

- **Reflexive verbs without "sich":** *sich duschen* showed "hat geduscht" with a non-reflexive example.
- **Example didn't match the meaning:** *der Artikel* was "newspaper article" but the sentence was about der/die/das.
- **Example used the female word:** *der Arzt* with "bei meiner Ärztin".
- **Hindi word type:** *selbstständig* got a noun instead of an adjective.
- **Confusing Hindi bridge:** *gehen* → "गा", which means "sing". I removed 11 weak bridges.
- **Translation:** "Vor Weihnachten" was translated as "At Christmas".

**Problems found by automatic sweeps and by reading entries (also fixed):**

- Text from the next PDF column in verb forms (*probieren*: "probiert, das Projekt").
- Wrong forms on *sein* ("ist einverstanden").
- Typos in the official PDF ("Zur dieser Hochzeit", "SInd Sie Ausländerin?").
- Cut-off sentences and plurals like "Kontoen" and "Praxisen".

**Be aware:** Claude reviewed its own work. This is **not** an independent check by a native-speaker teacher.

### 3.2 Three mistakes of mine in reading the PDFs

The random reviews could not catch these, because they were **missing** words.

| Mistake | Effect | Fixed |
|---|---|---|
| Word-group pages were skipped | No Montag, Wochenende, rot, numbers | Yes |
| Bottom rows of A2 pages (and the last row of A1 pages) were cut off | No Wohnzimmer, Büro, Apotheke, vergessen, gesund and others | Yes |
| Umlauts were ignored when comparing words | *schön* and *drücken* disappeared into *schon* and *drucken* | Yes |

I found them by comparing with your old cards and with the PDFs. All three are fixed, but this is why I would not promise the lists are 100% complete.

---

## 4. Your database

### 4.1 Order of work

Each change ran on a **copy** first. The first two real runs gave exactly the same numbers as their copy runs.

1. First migration (1,478 words).
2. Second migration after the PDF fixes (1,538 words).
3. One correction: the first run had put your **"Schön"** progress on *schon*. I moved it to *schön*.

### 4.2 Counts per level

| Level | Before (old items) | After: new words (of which Swiss) | After: old cards kept | After: total active |
|---|---|---|---|---|
| A1.1 | 1,183 | 394 (9) | 24 | 418 |
| A1.2 | 54 | 401 (16) | 1 | 402 |
| A2.1 | 1,903 | 362 (33) | 1 | 363 |
| A2.2 | 388 | 381 (52) | 1 | 382 |
| B1 | 927 | 0 | 3 | 3 |
| **Total** | **4,455** | **1,538 (110)** | **30** | **1,568** |

4,425 old items are now inactive (still stored).

### 4.3 Migration numbers

| | |
|---|---|
| Old cards you had studied | 148 |
| Moved to a new word (first run 112, second run 6) | 118 |
| Kept as old-style reviews (no match) | 30 |
| Lost | **0** |
| Moved to a weaker state | 0 |
| Merged | 1 ("Entschuldigung" and "die Entschuldigung") |
| Mistake records | 3 before, 3 after |
| XP, streak, level, level check | unchanged (1,055 XP, 1 day, A1.2, done) |
| After: fast-tracked / learning / mastered | 139 / 3 / 5 |

**A2 goal:** before 143 of 3,528 = **4%**. Now 117 of 1,428 = **8%**. Fewer "learned" cards count now because some of yours are not on the official lists. They are still in your reviews.

### 4.4 The 30 unmatched cards (all still active as reviews)

- **Phrases and words not on the A1/A2 lists:** Stimmt so!, Guten Morgen, Wie geht es Ihnen?, Freut mich, Sie kennenzulernen., Auf Wiedersehen, "Hallo! Ich heiße Dev …", die Brezel, lecker, zum Mitnehmen, mit Karte bezahlen, vegetarisch, halb acht, letzte Woche, der Zeitplan, Meiner Meinung nach, der Kompromiss, das Feuerwerk, Gebraucht.
- **12 broken old cards (wrong German):** der Tasche, der Zeitung, der Bahn, der Post, der Küche, der Kasse, der Stunde, der Haltestelle, der Wohnung, die Zahlen, die Fragen (twice). **Please don't learn "der Tasche"**: it is *die Tasche*. See worry 1.

### 4.5 Backups

In `..\deutschreel-backups\`, each checked file by file:

- `data-before-step4` (the state before this whole step)
- `data-before-step4-sync`, `data-before-step4-resync`, `data-before-schoen-fix`

---

## 5. Gemini use and cost

- **Model:** `gemini-3.8-flash`, the newest stable Flash model your key listed. It is set as `GEMINI_FLASH_MODEL` in `.env.local`, so the whole app uses it. Gemini 4 Neon and Carbon returned "quota exceeded".
- **Successful calls:** 7 (280 words). Tokens: 23,248 in, 30,904 out.
- **Failed calls:** many "busy" and "quota exceeded" answers overnight. No answers came back from them.
- **Cost:** nothing billed (free tier). At paid prices this would be about **US$0.13**. That uses US$0.75 per million input and US$3.75 per million output tokens, as reported by third-party pages ([apidog](https://apidog.com/blog/gemini-3-8-flash-pricing/), [eesel](https://eesel.ai/blog/gemini-3-8-flash-pricing)) for the introductory rate until 31 December 2026. Check [Google's price page](https://ai.google.dev/pricing) before relying on it.
- **B1 later with paid Gemini:** very roughly US$1 for 1,802 words, about double from January if the reported price rise happens.
- **Claude:** used your Claude plan. I could not measure the tokens.

---

## 6. What still worries me

1. **The 12 broken old cards** will keep coming up in reviews. I kept to your rule (match by German word and article). I can move them onto the correct words in a small follow-up if you agree.
2. **No independent teacher check.** If a card looks wrong, note the word and tell me.
3. **Missing words.** Headwords printed with brackets can get skipped: *tauschen* (printed "(aus)tauschen") is missing, and there may be others. The hand-typed word groups leave out most female job titles and some numbers.
4. **Mission order** goes topic by topic, so early missions lean heavily on one topic. Swiss words, including spoken greetings like *Grüezi*, are mixed in.
5. **Verb forms** mostly show only present and perfect ("holt ab, hat abgeholt"), as the official A2 list does.
6. **Gemini's free limit** is shared with the app's own AI features. This matters for Friday in step 5.
7. **"Import Course PDF"** on Path still exists. Words imported there never appear in missions, and the next word-list update switches off the ones you haven't studied.

---

## 7. How to test (click by click)

1. Open a terminal in the `deutschreel` folder and run `npm run dev`.
2. Open `http://localhost:3000`.
3. **Today:** the top-right pill says **A2 · 8%**.
4. Tap the **play button** on Today's Mission. You should see new everyday words (in my test the first was **legen**). Tap **Show**: meaning, Hindi and example "Legen Sie das Buch auf den Tisch." Tap **×** to leave.
5. Tap **Me**: "A2 goal 8%", "117 of 1,428 items learned".
6. Still on Me, tap **B1** under "Your level": an orange note says B1 words aren't added yet. Tap **A1.2** to go back.
7. Tap **Practice → Vocab vault** and search for **Montag**, **schön**, **Wohnzimmer**, **Velo**. Each should appear with a meaning and an example.
8. Tap **Path** and scroll down: "**B1 words: not added yet**".

---

## 8. Commits

| Commit | What |
|---|---|
| `327686b` | Pipeline groundwork: extract, validate, migrate |
| `f8108dc` | Never write half-finished word files |
| `29b3bde` | A1, A2 and Swiss words filled in by Claude |
| `09fd6bb` | Fixes from the teacher review |
| `24c91b9` | B1 marked as not added; content tests |
| `9faa27a` | Official word groups |
| `61dbcbc` | Word IDs stay fixed; each old card migrates once |
| `5bbd5e8` | Missing page rows and umlaut pairs |
| (this report) | Step 4 report |

**Nothing was moved to `_archive/`.**
