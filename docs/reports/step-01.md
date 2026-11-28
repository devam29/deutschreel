# Step 1 report: safety, cleanup and audit

**Date:** 2026-11-28
**Result:** Done. The app looks and works exactly as before. Lint and build both pass.

---

## 1. How the app is built

DeutschReel is a **Next.js 15** web app (React 19, Tailwind CSS 4). One project holds both the screens and a small server ("API routes" under `src/app/api/`).
Data lives in a **Postgres** database. Locally this is **PGlite**, a mini Postgres stored in the folder `.data/deutschreel-pg` that needs no setup. If `DATABASE_URL` is set it connects to **Neon** (cloud Postgres) instead.
The AI features use **Google Gemini** (`gemini-2.5-flash`, plus a Gemini voice model for audio) through the `@google/genai` library. Every AI feature has a fallback that works without a key.

---

## 2. Content inventory (real counts)

The app has content in **two places**:

- **Code files.** Hand-written, good quality. This is what a fresh install starts with.
- **Your database** (`.data/`). The code content *plus* thousands of items added by the PDF import and the "expand to B1" script. These counts come from a read-only copy of your database.

### 2a. Vocabulary (database, which is what the app actually shows)

| Level | Words | Sentences | Phrases + dialogues | Total |
|---|---|---|---|---|
| A1.1 | 1,081 | 91 | 11 | 1,183 |
| A1.2 | 48 | 3 | 3 | 54 |
| A2.1 | 1,851 | 47 | 5 | 1,903 |
| A2.2 | 31 | 354 | 3 | 388 |
| B1 | 185 | 738 | 4 | 927 |
| **Total** | **3,196** | **1,233** | **26** | **4,455** |

Where it came from (largest sources):

| Source | Items |
|---|---|
| `expand-to-b1` script (template sentences, no AI) | 1,050 |
| Goethe A2 Wortliste PDF | 1,021 |
| "core-bilingual-pack" | 669 |
| Goethe A1 Wortliste PDF | 546 |
| B1 Wortschatz PDF | 193 |
| Other course PDFs (ETH scripts, handouts) | ~760 |
| Hand-written starter items (in code) | 216 |

Compared with the Goethe targets in CLAUDE.md:

| List | Target | Imported from the Goethe PDF |
|---|---|---|
| A1 | ~650 | 546 (all filed under A1.1) |
| A2 | ~1,300 | 1,021 (all filed under A2.1) |
| B1 | ~2,400 | 193 |

Noun completeness (database): of 1,734 nouns, only **541 have a plural**. At A1.1, only 92 of 724 nouns have one.

**Code-only starter vocabulary:** 216 items (A1.1: 54, A1.2: 54, A2.1: 36, A2.2: 36, B1: 36). 178 words, 14 phrases, 12 sentences, 12 dialogues.

### 2b. Grammar

| Level | Grammar Lab topics (code, full lessons + drills) | Grammar patterns (database) |
|---|---|---|
| A1.1 | 7 | 19 |
| A1.2 | 7 | 10 |
| A2.1 | 5 | 7 |
| A2.2 | 4 | 6 |
| B1 | 5 | 8 |
| **Total** | **28 topics, 33 drill questions** | **50** |

### 2c. Units

- **Database:** 42 units (A1.1: 25, A1.2: 3, A2.1: 6, A2.2: 3, B1: 5). A1.1 is large because each imported PDF became its own unit.
- **Code seed:** 12 units (A1.1: 3, A1.2: 3, A2.1: 2, A2.2: 2, B1: 2).
- **Syllabus map nodes** (`curriculum.ts`): 8 topics (2 each for A1.1, A1.2, A2.1, A2.2/B1).

### 2d. Stories, roleplays and writing

- **Reading stories (code):** 3. "First Morning in Berlin" (A1.1), "Five Minutes Late to Platform Seven" (A1.2), "The Quiet Win at Monday Stand-up" (A2.2/B1). The database also holds 1 generated A1.1 story.
- **Speaking roleplays:** 4 (bakery, train delay, rescheduling with a colleague, project stand-up).
- **Writing prompts:** 4 (one per level band).
- **Hover glossary for stories:** 84 words.
- **Hindi bridge dictionary:** 535 + 1,096 extra entries.

### 2e. Card types and games

- **5 reel card types:** listen-feel, hindi-bridge, sentence-lego, workplace-survival, ear-check. There are 25 hand-written starter cards (7 / 4 / 5 / 5 / 4). The rest of the feed is built from the database.
- **2 games (Arcade):** "Articles" (a timed der/die/das game) and "Revival" (a quick review of fading words).
- **8 screens today:** feed, arcade, grammar, vault, speak, read, write, map. There are also 3 themes (editorial, midnight, alpine), which step 2 will remove.

---

## 3. Which features need a Gemini key

No key is set right now (`/api/health` reports `hasGeminiKey: false`), and the app runs fine.

| Feature | With key | Without key (current state) |
|---|---|---|
| Speak (roleplay) | Gemini replies in character and corrects you | Simple built-in reply and basic correction |
| Write (journal check) | Gemini rewrites your text naturally and explains | Small built-in rule checker; gives much less feedback |
| Read (new graded story) | Gemini writes a new story from your known words | Builds a template "My Berlin Day" story from database sentences |
| Audio (TTS) | Gemini studio voice | Your phone's or browser's built-in German voice |
| PDF import | Gemini reads every page, including scanned ones | Local text parser. Scanned PDFs with no text layer give 0 words |
| `expand:b1` script | Gemini writes sentences | Fills German sentence templates (see risk #1) |

Feed, vault, grammar lab, arcade, map, memory checks and spaced repetition never need a key.

---

## 4. What was moved to `_archive/` and why it was safe

The folder structure is kept. Nothing was deleted.

| File | Why it is unused (the proof) |
|---|---|
| `index.html` | Entry page for the old **Vite** version. It loads `/src/main.tsx`. Next.js does not use `index.html`. |
| `vite.config.ts` | Vite settings. `vite` is not in `package.json`, and no script calls it. |
| `src/main.tsx` | Old Vite starting point. It is only referenced by `index.html`. |
| `src/App.tsx` | Old Vite app. It is only imported by `main.tsx`. The real app is `src/components/DeutschReelApp.tsx`. |
| `src/index.css` | Only imported by `main.tsx`. Next.js uses `src/app/globals.css` and `themes.css`. |
| `src/utils/storage.ts` | Only imported by the old `App.tsx`. |
| `server.ts` | Old Express + Vite server. `express` and `vite` are not even installed, so it could not run, and no script uses it. |
| `metadata.json` | Google AI Studio settings file. Nothing reads it. |
| `bun.lock` | Lockfile for the Bun package manager. We use **npm only** (`package-lock.json`). |
| `src/assets/images/*` (3 photos) | Byte-for-byte copies (same checksums) of `public/images/*`. The app loads `/images/...`, which comes from `public/`. |
| `.aistudio/` | Screenshots that AI Studio saved. Nothing reads them. |
| `deutschreel-app.zip` (3 MB) | An export of the old Vite version. It is kept in `_archive/` but not in git (`.gitignore` excludes zips). |

Besides the build, I started the production server after the move and checked the home page, a story image, `/api/health`, `/api/stats` and `/api/feed`. All returned OK.

**Left in place on purpose:**

- `src/utils/engine.ts` is used by 7 screens.
- `src/utils/engine.test.ts` is an old test file that nothing runs. Two of its tests fail because they check functions that no longer exist. I kept it because it tests code we are keeping (see risk #5).
- `README.md` still says "AI Studio app". That is wrong but harmless. It can be rewritten later.

---

## 5. Lint and build results

- `npm install`: OK. npm reported **4 security warnings in dependencies** (postcss, tar and two others; 1 critical, 2 high, 1 moderate). These are not build errors, so per the rules I did not change them. A careful `npm audit fix` is worth doing later as its own step.
- `npm run lint` (type check): **0 errors**, before and after the cleanup.
- `npm run build`: **0 errors**, before and after. After the cleanup I also deleted the build cache to confirm a fresh build passes.
- **Nothing had to be fixed.**

One thing to know: `npm run lint` only runs the TypeScript type checker. There is no style or code-quality linter (ESLint) yet.

---

## 6. Top 5 risks for the redesign (step 2 and beyond)

1. **The database content has real quality problems.** Random samples found:
   - Wrong German from the template script: "ein Update zu **die** Apotheke" (should be *zur Apotheke*). 1,050 such sentences were made from fill-in templates, mostly filed as B1 and A2.2.
   - Broken entries: "der Reis" has the English meaning "Sg."; "der April" has the example sentence "Ich lerne der April aus meinem Kurs."
   - Example sentences that don't match the word: "der Mund" has "Bring/Wirf sie bitte in den Müll!"
   - **960 "Hindi" fields contain Latin letters** (placeholders like "April — संदर्भ में सीखें").
   - Nearly every word has an automatic "Memory hook: X = Y" line. That breaks the rule "keep a Hindi bridge only when it is real".

   Step 4 (content pipeline) should rebuild this content, not reuse it.
2. **Levels are mis-filed.** The whole Goethe A1 list sits under A1.1 and the whole A2 list under A2.1, so A1.2 (54 items) and A2.2 (31 words) are almost empty. The Path map and "you are here" in step 2/6 depend on clean levels.
3. **One very large main file.** `DeutschReelApp.tsx` controls all 8 screens and the theme switcher. Reshaping it into 4 tabs means touching almost everything at once. We should move views under Practice in small, testable pieces.
4. **Your progress is mixed in with the content.** The database holds your XP (545), a 3-day streak and 31 reviewed words, in the same place as the messy content. If step 4 rebuilds the word list, word IDs will change, and the SRS progress would need to be carried over by matching the words. Back up `.data/` before step 4.
5. **No safety net of tests.** No working tests run automatically, and the "lint" check only checks types. When step 2 changes many screens, a broken button would only show up when someone clicks it. A few basic checks (a fixed `engine.test.ts` plus a smoke test of the API routes) would make each later step safer.

Smaller notes: there are 4 dependency security warnings (above), and on Windows `npm install` skipped the setup scripts of 3 packages (esbuild, protobufjs, @google/genai). Everything still worked.

---

## 7. How to start the app

Open a terminal in the project folder and run:

```
cd C:\Users\devsh\Downloads\deutschreel
npm install
npm run dev
```

When it says **Ready**, open **http://localhost:3000** in your browser.

To check from your phone on the same Wi-Fi, use `http://<your-laptop-IP>:3000`. You can find your IP with `ipconfig`.

**What to check (everything should look the same as before):**

1. The feed loads and you can swipe through cards.
2. Open Arcade, Grammar, Vault, Speak, Read, Write and Map from the bottom menu. Each one opens.
3. In Read, the story pictures show (this confirms the moved image copies were not needed).
4. Your XP and streak are unchanged.

Stop the app with **Ctrl + C** in the terminal.

---

## 8. Git commits

- `7f9d410`: baseline: original AI Studio version
- `8576277`: step 1: move unused Vite/AI Studio leftovers to _archive
- This report is committed right after, as "step 1: audit report". Its hash is in the chat message, because a commit cannot contain its own hash.
