# Step 3 report: the real Today's Mission

**Date:** 2026-11-28
**Result:** Done. Today now opens a real daily mission: reviews, new words, a grammar bite and a listening check. It is saved per day, can be continued after closing, and ends with a "Mission geschafft!" screen. The streak is real now. Lint and build pass, and all **26 automated tests pass**. No word lists were rebuilt; broken words are skipped.

---

## 1. What changed

### The mission (built once per day, Zurich time)
When you open the app, it builds **one mission for today** (Europe/Zurich calendar day) and saves it in the database. Close the app halfway and it continues where you stopped. The steps always come in this order:

1. **Reviews.** Words that are due, **max 20**, most overdue first.
2. **New words: 12 per day.** All A1 words first, then A2. B1 waits until A2 is done. On new A1 words you can tap **"I know this"** before revealing, since you're rusty, not a beginner.
3. **1 grammar bite.** A Grammar Lab topic at your level, with 1–3 quick questions. A topic you got wrong before comes first; otherwise topics take turns.
4. **1 listening check.** Play the audio, pick the meaning. The 4 hand-written listening cards come first, then sentences from words you already know.

The time shown on Today is **calculated from the real mission**: about 20 s per review, 45 s per new word, 1 min for the grammar explanation, 30 s per question, 45 s for listening.

### The session screen (`/mission`)
It follows the "A+B · Session" mockup:
- **Top bar:** ✕ (close; your progress is saved), a progress bar, and a step counter that turns into a "x4 combo" counter.
- **One big card at a time.** For words, you first see only the German side: article chip (colour **and** word), the word, and an audio button. Tap **Show** to see:
  - the plural
  - the English meaning
  - Hindi (only when it is real Devanagari)
  - the example sentence in German and English, with the word highlighted
  - a red **CH** note where Swiss usage differs (e.g. Velo, Billett, Tram, Spital, and "write ss, never ß").
- **Answer buttons Again / Hard / Good / Easy.** Each shows the **real** next review time from `sm2.ts`. For a brand-new word that's **12 h / 1 day / 3 days / 21 days**.

  Note: the mockup showed "1 min / 10 min", but the existing scheduler has no minute-level steps. Its shortest gap is 12 hours, so the app shows the true values. `sm2.ts` itself is unchanged.
- **Grammar:** a short explanation card with the rule, a Hindi bridge and 2 examples with audio. Then the questions, with instant feedback: right answer green ✓, your wrong pick red ✕, plus the explanation.
- **Listening:** a big play button, then 3 meanings to choose from.
- **A Friday line under every card,** picked by simple rules. Examples:
  - "Every -ung word is die. Free point, take it."
  - "-chen makes everything das. Even das Mädchen."
  - "3rd round with der Bahnhof. I'm keeping score, Dev." (once a word has 2+ recorded mistakes)
- The tab bar and the floating orb are hidden during a mission, as in the mockup.

### Mission complete
A big win screen: Friday's orb, **"Mission geschafft!"**, XP earned, streak (+1), words learned, quiz score, a line from Friday, then **Bonus reels** and **Back to Today** buttons.

### Today
The yellow card has 3 states:
- **Not started:** "14 min · 23 steps", the grammar topic name, and 4 chips with the real counts.
- **Started:** "Continue mission (19/23)" with a progress bar. Friday says "You stopped at step 19. I saved your spot."
- **Done:** "Mission geschafft!" with "+380 XP · 12 new words · streak 1". The bonus row then says "all yours today".

### The streak (finally real)
- **+1** when you finish the day's mission, at most once per day.
- **Miss a whole day:** the streak goes back to 0, unless you have a **streak shield**. One shield covers one missed day and is used up automatically.
- **Earning shields:** 1 shield every 7 days of streak (7, 14, 21…), **max 2**. You currently have 2 (the old starting value).
- **Your streak now shows 0.** The old "3 days" was a fake default; the database never had a date for it. After your first finished mission it shows **1**.
- The streak shows on **Today** and **Me**.

### Mistake tracking (for Friday in step 5)
A new `mistakes` table. Each row is one word or grammar topic plus a mistake type (vocab, case, word order, verb, preposition, adjective, listening), with a **count** and **last seen** date. These all add or increase a row:
- every **Again** (in the mission *and* in Reels)
- every wrong grammar answer
- every wrong listening answer

### Cleanup
- The old "Daily 3-Min Mission" box is **removed from Reels**.
- **Technical words replaced with plain English** on 11 screens and in 2 server messages. Examples:

  | Before | After |
  |---|---|
  | "Postgres Memory Engine" | "Your memory" |
  | "SM-2 Due" | "Due for review" |
  | "Adaptive Batch Engine" | "This batch" |
  | "Gemini Voice Coach" | "Speaking practice" |
  | "Ingest PDF & Build Hindi Bridges" | "Import PDF" |
  | "Adaptive 15-Mix" | "Mixed" |
  | "XP persisted in Local Postgres" | "XP earned so far" |
- The Today mission card now opens **/mission** instead of Reels.

### Under the hood
- The SM-2 review code moved into one shared place (`src/lib/review.ts`), so Reels and the mission update words in exactly the same way.
- **Double-tap safety:** an answer first "claims" its step in the database, so two quick taps can never count twice. Tested with two answers sent at the same moment: XP counted once.

**New files:**
- `src/lib/mission/` (builder, quality filter, store, Friday lines, types)
- `src/lib/streak.ts`, `src/lib/zurich-date.ts`, `src/lib/sm2-preview.ts`, `src/lib/review.ts`, `src/lib/mistakes.ts`
- `src/app/api/mission/route.ts`, `src/app/api/mission/answer/route.ts`
- `src/app/mission/page.tsx`
- `src/components/mission/` (session, step cards, complete screen)
- `src/components/app/ShellChrome.tsx`
- `tests/` (3 test files + a helper)

**Database:** 2 new tables (`missions`, `mistakes`) and 1 new column (`user_stats.last_streak_date`). They are added automatically the first time the app starts. Nothing existing is changed or deleted.

---

## 2. Your real mission today

I built today's mission from a fresh copy of your database (made just now), not your real one. Your real app will build the same mission when you open it today:

| | |
|---|---|
| Total steps | **23** |
| Reviews | **7** (all 7 due words; none skipped) |
| New words | **12**: der Kaffee, das Wasser, das Brot, die Brezel, die Rechnung, der Tee, die Milch, der Zucker, trinken, essen, lecker, zum Mitnehmen (all A1.1, all can be fast-tracked) |
| Grammar | **Personal Pronouns, sein & haben**: 1 explanation + **2 questions** (A1.1 has 7 topics; this is the first in rotation, since you have no grammar mistakes yet) |
| Listening | **"Kann ich mit Karte zahlen?"** (hand-written card) |
| Estimated time | **14 min** |

The first 12 new words are the hand-written starter words, so **none had to be skipped today**. The filter starts working once those run out (see below).

---

## 3. Skipped items (quality filter)

**New words** are skipped if any of these is true:
- the Hindi field contains English letters (placeholder text)
- the word comes from the `expand-to-b1` template script
- the meaning is broken ("Sg.", "Course vocabulary: …")
- the example is filler ("— official Goethe example", "From xyz.pdf", "I need the Sg. today")
- the example sentence does not contain the word

Across the **whole word list** (3,210 words and phrases), the filter would skip:

| Reason | Items |
|---|---|
| Filler example sentence | 1,173 |
| Hindi with placeholder text | 960 |
| Example doesn't contain the word | 101 |
| Broken meaning ("Sg.", etc.) | 38 |
| **Usable** | **938** |

The `expand-to-b1` template items don't appear in this table because they are all sentences, not words, so missions never offer them as new words anyway.

Usable items per level:

| Level | Usable |
|---|---|
| A1.1 | 118 |
| A1.2 | 44 |
| A2.1 | 708 |
| A2.2 | 29 |
| B1 | 39 |

**What this means for you:** after the ~31 A1 words you already studied, there are only about **130 clean A1 words** left. At 12 a day, the mission moves on to A2 in about **11 days**. That fits your goal, but **step 4 (rebuilding the word list) is important**. Many real Goethe words are hidden right now only because their example or Hindi is broken.

**Reviews are treated more gently.** You're already learning those words, and a skipped review would stay "due" forever. So reviews are only skipped when truly broken (template script or broken meaning). Smaller problems are simply **hidden on the card** instead: placeholder Hindi, filler examples. Today: 0 reviews skipped.

**Known limit:** the "example contains the word" check is strict. Irregular forms (sein → *ist*) and split verbs (anrufen → *rufe … an*) don't match, so a few good verbs get skipped too.

---

## 4. Test results

### Automated tests: `npm test` → 26 / 26 pass
- **Quality filter (8 tests):** each skip rule, the gentler review rules, plural shorthand ("-n" on Toilette becomes "die Toiletten"; umlaut plurals are shown as stored, never guessed), and that Hindi only shows when real.
- **Mission builder (on a real in-memory database):**
  - 25 due words → exactly 20 reviews, most overdue first
  - exactly 12 new words, all A1 before A2, never B1
  - bad items placed first get skipped and counted
  - 1 grammar topic with 1–3 questions
  - listening comes last
- **Mission flow:**
  - one mission per day
  - reopening continues at the same step
  - repeating an answer changes nothing
  - finishing gives streak 1
  - "Again" and wrong answers land in the mistakes table
- **Listening:** the right answer is no longer always in the same place. The 4 hand-written cards all listed it first, which I found while testing; it's now fixed.
- **Streak (8 tests):**
  - first time
  - same day (counts once)
  - next day (+1)
  - missed day without a shield (reset)
  - missed day with a shield (saved)
  - 3 missed days with only 2 shields (reset)
  - a shield every 7 days, max 2
  - Zurich midnight and summer-time edge cases
- **Interval preview (5 tests):** the button labels match exactly what `sm2.ts` then schedules.

### Full test mission through the app (on a database copy)
I played the whole mission through the same web addresses the app uses, on a copy of your database.

| Check | Result |
|---|---|
| Mission | 23 steps, 14 min (7 reviews, 12 new, 2 questions, 1 listening) |
| My answers | 1 review "Again" + 6 "Good"; new words: 4 "I know this", 4 Good, 4 Easy; grammar: 1 wrong + 1 right; listening right |
| XP | 545 → **925** (+380 = 330 from steps + 50 completion bonus) |
| Streak | 0 → **1** ("first"); shields stay at 2 |
| Words learned | **12** |
| Mistakes table | 2 rows: "das Wohnzimmer" (vocab), "sein & haben" (verb) |
| Two taps at the same moment | counted **once** (XP 10, not 20) |
| Close and reopen mid-mission | continued at the same step; Today showed "Continue mission (19/23)" |
| Wrong answer type sent | rejected (error 400), nothing changed |
| Answer after finishing | ignored, XP unchanged |

### Pages and server
- `npm run lint` and `npm run build`: pass.
- All pages return 200: `/`, `/mission`, `/path`, `/practice`, all 7 `/practice/…` sections and `/me`.
- All reading API routes return 200, including the new `/api/mission`.
- Saving routes answer "use POST" (405).
- No errors in the server log.

I also looked at every mission screen in a phone-sized browser: Today in all 3 states, word card front and back, grammar, a question with feedback, listening, the win screen, and Reels.

---

## 5. How Dev can test it

Start the app:
```
cd C:\Users\devsh\Downloads\deutschreel
npm run dev
```
Open **http://localhost:3000**. On your phone, use the `Network: http://…:3000` address it prints.

**Important:** this is your real data. Doing the mission really changes your XP, streak and review schedule. That's the point; just be aware.

1. **Today:** the yellow card says about "14 min · 23 steps", with "Grammar: Personal Pronouns" and 4 chips (7 review, 12 new, 2 Qs, 1 clip). The streak pill says **0 days** (expected, see section 1).
2. Tap the **yellow card**. The mission opens full-screen with no tab bar.
3. On the first word, tap the **speaker**: you hear it. Tap **Show**: you see the meaning, Hindi and example. Notice the times under **Again / Hard / Good / Easy**. Tap one.
4. Do 3–4 more words. On a new A1 word (e.g. *der Kaffee*), try **"I know this"** without tapping Show.
5. Tap the **✕** (top left). On Today, the card now says **"Continue mission (5/23)"** and Friday says she saved your spot. Tap it again: you continue at the same word.
6. Finish the words. On the **grammar card**, read it and tap **Got it, test me**. Answer a question **wrong on purpose**: it turns red and the right one turns green, with an explanation. Tap **Continue**.
7. **Listening:** tap the big speaker, then choose the meaning.
8. You see **"Mission geschafft!"** with XP, **streak 1 (+1)** and 12 words learned. Tap **Bonus reels**: Reels opens, and the old "Daily 3-Min Mission" box is gone.
9. Go to **Today**: the card says "Mission geschafft!". Go to **Me**: the day streak shows **1**.
10. Open `/mission` again: you see the win screen, not a second mission. **Tomorrow** a new mission is waiting, and if you finish it, the streak becomes 2.

Optional: run the tests yourself with `npm test`. You should see "pass 26, fail 0".

---

## 6. What still worries me

1. **The clean A1 pool is small (~130 words left).** After about 11 days, missions switch to A2 words. Step 4 should rebuild the list so good Goethe A1 words come back.
2. **Again = 12 hours** (from `sm2.ts`). A word you forgot does not come back in the same session. If you want "see it again in 10 minutes" (like Anki), that needs a small change to the scheduler. I left it alone, as CLAUDE.md asks.
3. **The grammar level comes from the database:** `current_active_level` = A1.1. Since you're really "rusty A2", the grammar bites start very easy. A level setting (or a quick placement check) would help.
4. **Only 4 hand-written listening cards.** After 4 days, listening uses sentences from words you already reviewed (with 2 other known sentences as wrong options). That works, but more real listening material belongs in steps 4 and 6.
5. **A mission started before midnight** can't be finished after midnight. The next day's mission loads instead, and the half-done one doesn't count for the streak.

---

## 7. Commits

| Commit | What |
|---|---|
| `5ca36ce` | step 3.1: mission builder, streak, mistakes, API + tests |
| `72445f2` | step 3.2: mission session screen, completion screen, Today wired to the real mission |
| `f6e7e0b` | step 3.3: remove old Reels mission box, plain words instead of tech jargon |
| `5d9dc1c` | step 3.4: shuffle listening answers, plain 'Mixed' filter label |
| (this report) | step 3: report. Its hash is in the chat message. |
