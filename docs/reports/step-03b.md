# Step 3b report: learning steps, level check, midnight grace

Three fixes from the worries in `step-03.md` section 6. Word lists were **not** rebuilt (that is step 4).

---

## 1. What changed

### 1.1 Learning steps (Anki-style), on top of `sm2.ts`

`sm2.ts` is unchanged. A new layer, `src/lib/mission/learning.ts`, decides what happens after each button:

| Card | Button | What happens |
|---|---|---|
| **New word** (first look) | Again / Hard / Good | Comes back **in this mission** after 3–5 other cards (check 1), then about 8 cards later (check 2) |
| | "I know this" / Easy | Done: normal SM-2 date right away (21 days) |
| **Repeat card** (check 1 or 2) | Good | Moves on to the next check; after check 2 it **graduates** and SM-2 gives the real date (e.g. 3 days) |
| | Hard | The same check is repeated **once more** |
| | Again | Back to check 1, and counted as a mistake |
| **Old review** | Hard / Good / Easy | Normal SM-2, exactly as before |
| | Again (a "lapse") | `sm2.ts` "again" right away (**ease drops by 0.2**, as before), then checks 1 and 2 in this mission |

- **The buttons show the real next time.** "this session" while the word is still in learning. The real SM-2 time when that tap would graduate it ("3 days", "21 days", "75 days").
- **Repeats are real extra steps.**
  - A new word's 2 checks are planned in when the mission is built.
  - A forgotten word adds its steps when it happens, e.g. **46 → 48** in the test run.
  - The progress bar and "n/total" always use the real total, so progress never looks stuck.
- **If you stop halfway, nothing is lost.**
  - A new word in learning is marked "learning", due again in 12 h, so it shows up as a review tomorrow.
  - It only gets SM-2 progress **once**, when it graduates. Seeing it 3 times in one session does not count as 3 reviews.
- **A word stops after 6 appearances in one mission.** If you keep missing it, its button says "tomorrow" and it comes back in the next mission.
- **"Again" on a brand-new word is no longer a mistake.** You can't forget what you never learned. It still is a mistake on a repeat or an old review.
- **Step 3 missions and review data still work.** An old mission without planned repeats still gets them as you answer.
- **The repeat card has its own label:** "AGAIN · CHECK 1 OF 2" for new words, "RELEARN · CHECK 1 OF 2" for old ones. It also has its own Friday lines.
- **Mission complete** now also shows "2 forgotten words relearned".
- **Switch:** `NEW_WORDS_USE_LEARNING_STEPS` in `learning.ts`. Set it to `false` to only repeat forgotten words (see worry 1).

### 1.2 Placement check ("Quick level check (5 min)")

- **On Today:** a one-time card offers the check, with **Start check** and **Skip**. Skip hides it for good; you can still take it from Me.
- **The check** (`/placement`, full screen, nothing is saved if you leave halfway):
  - **Part 1:** 30 "Do you know this?" words, 6 per level (A1.1, A1.2, A2.1, A2.2, B1). They come only from **clean** items (the step 3 quality filter) that you haven't studied yet.
  - **Honesty check:** the 2nd, 7th, 12th, 17th… "Yes" tap (1 in 5, so 20%) asks "Prove it: what does it mean?" with 4 choices. A wrong pick means that word counts as unknown. It also lowers how much the other unchecked "Yes" taps count. That's smoothed, so one slip doesn't sink everything.
  - **Part 2:** 8 grammar questions: articles, modal verbs, Akkusativ, Dativ, Perfekt (sein/haben), weil/dass word order, adjective endings, relative clauses (B1). Each shows a one-line explanation after you answer.
- **How the result is worked out:**
  - **Your level** is the first level that isn't "solid" yet. Solid means about 60% or more of its words known, mixed 70/30 with the grammar at that level.
  - **Rusty topics** are only the ones you got wrong **at or below** your level. Missing the B1 relative clause is "not learned yet", not rusty.
- **What it changes:**
  - Sets your level (`current_active_level`). This drives the grammar bites and the order of new words.
  - Fast-tracks words you know:
    - every sampled "Yes" word that passed (or didn't get) a meaning check
    - plus **all clean words of an A1 level you clearly know** (80% or more)
  - Those fast-tracked words don't vanish. They come back as **reviews spread over 3–28 days**, a few per day, so the app quietly double-checks them.
  - Rusty grammar topics go into the mistakes table, and the next grammar bite starts there.
  - If today's mission hasn't been started, it is **rebuilt** right away for the new level.
- **Result screen:** Friday says it in one line, e.g. *"You're around A1.2. A1 vocab mostly fine, Dativ is rusty."* Below it: a bar per level, the topics to practise, how many words moved to reviews, and the meaning-check score.
- **New-word order:**
  - Words **at your level come first**.
  - Words from **below** your level that you still haven't learned ("gaps") are mixed in, **at most 4 per mission** (pattern: 2 level words, 1 gap, …).
  - Gaps keep the "I know this" button.
- **Grammar bites** may now pick a weak topic from **below** your level (e.g. Dativ while you're at A2.1). Normal rotation stays at your level.
- **Me tab:** a new "Your level" card with 5 buttons (A1.1 … B1) and **Redo the level check**. Changing the level also rebuilds today's mission if it hasn't been started.

### 1.3 Midnight grace

- A **learning day ends at 03:00 Zurich time**, not midnight (`learningDate()` in `zurich-date.ts`).
- Missions, the streak, and the "this mission belongs to another day" check all use it.
- A mission started at 23:40 can be finished at 00:30 and counts for the evening's day. At 03:00 the next day begins.
- This works the same in summer and winter time.

---

## 2. Test results

`npm test`: **48 of 48 pass** (26 old + 22 new). `npm run lint` and `npm run build` pass.

New tests:

| File | What it proves |
|---|---|
| `tests/learning.test.ts` (10) | **Forgotten card repeats in the same mission:** first repeat after 3–5 cards, total grows by 2 |
| | **Graduates after 2 passes:** SM-2 runs once (reps 1, 3 days), not 3 times |
| | **Lapse:** ease 2.5 → 2.3, back to 3 days after graduating, counted in "relearned" |
| | **Hard** adds exactly one repeat; **Easy** on a new word removes its planned repeats |
| | Stopping mid-learning leaves the word "learning", due in about 12 h |
| | **Old review data + a step 3 mission still load and work** (a 30-day word still shows "75 days" on Good) |
| | Button labels and the repeat limit |
| `tests/placement.test.ts` (9) | **Scoring:** a rusty-A2 profile lands at A2.1 with the right Friday line |
| | Beginner → A1.1, everything known → B1 |
| | **Honesty:** failed checks lower the score, one slip doesn't sink it |
| | Exactly 20% of "Yes" taps are checked |
| | Topics above your level aren't "rusty" |
| | is/are grammar in the line |
| | **On a real schema:** 30 clean words + 8 questions; the dirty item is never sampled; level saved; 38 of 40 A1 words fast-tracked (the 2 "No" words stay new); reviews spread over 3–28 days; Dativ recorded; untouched mission rebuilt; next mission puts the level first with 2 gaps mixed in and a **Dativ** grammar bite |
| | Gaps capped at 4 |
| `tests/streak.test.ts` (+3) | 01:30 Zurich = the day before, 03:00 = the new day (summer + winter + New Year) |
| | Streak continues for a mission finished at 01:30 |
| | A real mission started at 23:40 is answered at 00:30, and a 409 comes back after 03:00 |

A real moment of midnight grace showed up while I was working: it passed midnight in Zurich, and an old test that compared against the plain calendar date failed. It now uses the learning day.

---

## 3. Test run on a copy of your database

This ran on a fresh copy of `.data` in the scratchpad, never on your real data, through the app's own API (exactly what the browser calls).

**Before the check:** Today built the mission for the old level (A1.1): **47 steps, about 19 min** (7 reviews, 12 new café words + their 24 planned repeats, 2 grammar questions, 1 listening).

**Level check**, played by a script pretending to be a "rusty A2" learner:
- It knew all 6 A1.1 words, 5 of A1.2, 3 of A2.1, 2 of A2.2 and 1 of B1.
- It got 4 meaning checks out of 17 "Yes" taps, and failed 1 on purpose ("gelesen" → "happened").
- It missed Dativ, adjective endings and relative clauses.

| | Result |
|---|---|
| Level | **A1.2** (was A1.1) |
| Words known, by level | A1.1 88% · A1.2 57% · A2.1 45% · A2.2 29% · B1 17% |
| Friday | *"You're around A1.2. A1 vocab mostly fine, Dativ is rusty."* |
| Rusty | Dativ only (adjective endings + relative clauses are above A1.2, so "not learned yet") |
| Moved to reviews | **108 words**: 16 sampled + 92 A1.1 words (A1.1 was 88%, "clearly known") |
| Meaning checks | 3 of 4 right |

A1.2 landed just under the 60% line, because the one failed check was an A1.2 word. With an honest tap there, this profile would be A2.1. Your real result depends on your taps.

**Mission after the check** (rebuilt, because it wasn't started): **46 steps, about 18 min**.
- New words: 8 at A1.2 first (der Zug, die Verspätung, umsteigen, der Bahnhof, die Haltestelle…). The café words Kaffee/Wasser/Brot are gone: they're now reviews.
- 4 A1.1 gaps mixed in: zum Mitnehmen, mit Karte bezahlen, Stimmt so!, halb acht.
- Grammar bite: **Dativ**.

**Playing it with forgotten cards:**

| When | Steps | Why |
|---|---|---|
| Start | 46 | |
| After step 1 | 46 → 48 | Again on an old review (das Wohnzimmer), a lapse |
| After step 2 | 48 → 50 | Again on a second old review (Meiner Meinung nach) |
| After step 22 | 50 → 51 | Hard on check 1 of "das Gleis" |
| After step 36 | 51 → 53 | Again on check 2 of "die Verspätung" (back to check 1) |
| End | **53**, completed | |

- **Repeats appeared where they should:**
  - das Wohnzimmer came back at step 6 (4 cards later) and step 17. On check 2, "Good" showed **3 days**.
  - New words showed "this session" on check 1 and "3 days" on Good at check 2.
- **Summary:** +420 XP (965 total), streak 0 → 1, **12 words learned**, **2 relearned**, 31 repeat cards done.
- **Memory afterwards:**
  - 0 reviews due
  - 19 words "learning": the 12 new words, now on 3-day reviews, plus the 7 reviewed today (including the 2 lapses). sm2.ts calls a word "learning" until its interval reaches 7 days.
  - 127 fast-tracked
- No errors in either server log.

I also clicked through all the new screens on a phone-sized (390 px) screen: Today's offer card, intro, word card, "Prove it" check, grammar question, result, repeat card in the mission, and the level card in Me. Nothing overflows sideways.

---

## 4. How you can test it (click by click)

This uses your real data, so the level check and the mission really count. If you'd rather try it on a copy first, ask me.

1. In the project folder run `npm run dev`, then open http://localhost:3000 (phone-sized window, or your phone on the same Wi-Fi).
2. **Today:** you should see the **Quick level check (5 min)** card above the yellow mission card.
3. Tap **Start check**, read the intro, tap **Start the check**.
4. **Words:** tap **Yes, I know it** or **No** honestly. On the 2nd "Yes" a **"Prove it"** screen appears; pick the meaning and you'll see green or red.
5. **Grammar (8 questions):** pick an answer, read the one-line explanation, tap **Next**. The last one says **See my level**.
6. **Result:** check the level, Friday's line, the bars, and "N words you know moved to reviews". Tap **Start today's mission**.
7. **Mission:**
   - Your new words should be at your level, with up to 4 lower-level ones mixed in. The grammar bite should be a topic you missed.
   - On the first new word, tap **Show**. All three of Again / Hard / Good should say **"this session"**.
   - Tap **Good**. 3–5 cards later the word comes back as **"AGAIN · CHECK 1 OF 2"**.
   - On an old review, tap **Again**. The step counter at the top grows by 2 (e.g. 7/46 → 7/48), and the word returns as **"RELEARN · CHECK 1 OF 2"**.
   - On a check-2 card, **Good** shows a real time like "3 days".
8. Finish the mission. The end screen shows "… forgotten words relearned" if you pressed Again on old reviews.
9. **Me:** scroll to **Your level**. Tap another level, then go back to Today. If you haven't started today's mission, its new words and grammar change. **Redo the level check** is there too.
10. **Midnight grace:** start a mission late in the evening and finish it after midnight but before 03:00. It should still count for that evening (streak +1, no "another day" message).
11. Optional: `npm test` should print `pass 48`, `fail 0`.

---

## 5. What still worries me

1. **Missions got longer: about 23 → 47 steps, 14 → 19 min.**
   - That's the price of giving every new word its 2 checks: 12 words × 2 = 24 quick repeat cards, which I count as 12 s each.
   - It's still within your 15–20 min, but at the top of it.
   - If it feels too long, there are two simple fixes:
     - (a) set `NEW_WORDS_USE_LEARNING_STEPS = false`, so only forgotten words repeat
     - (b) lower `NEW_PER_DAY` from 12 to 8–10
   - Your call after a few days of real use.
2. **The level check is short, so it's rough.** 6 words per level is quick but noisy: one tap can move a level across the line (it happened in the test run). Gaps, reviews and Redo/Me cover for that. Still, if it puts you too low, just set the level by hand in **Me**.
3. **Fast-tracked words count as "learned" in the A2 goal %.** After the check the goal bar jumps a little. Those words get re-checked as reviews over the next 4 weeks, and a miss sends them back to learning.
4. **Word-list quality shows through:**
   - The check can sample odd items like "gelesen" (a past form saved as its own word).
   - A1 phrases ("Stimmt so!") are not bulk fast-tracked (only single words are), so they show up as gaps.
   - The real fix is the step 4 rebuild.
5. **"Easy" on a new word = 21 days** (sm2.ts treats Easy as a fast-track). It's the same as step 3, but worth knowing: use **Good** unless you're truly sure.
6. **At the very end of a mission**, a forgotten word's two checks can come right after each other, because there are no other cards left to put between them. Anki does the same.

---

## 6. Commits

| Commit | What |
|---|---|
| `e58dab0` | step 3b.1: Anki-style learning steps + 03:00 learning day |
| `8ca2561` | step 3b.2: placement check + level setting |
| (this report) | step 3b: report |
