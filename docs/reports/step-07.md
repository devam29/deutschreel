# Step 7 report: the grammar track

Written 29 November 2026.

## Your app: **https://deutschreel.vercel.app**

---

## 1. In short

- **43 grammar topics** from A1.1 to B1, each with an explanation, tables, rule, examples, typical mistakes and **20 drills** (860 drills).
- **Two teachers checked them.** Claude wrote everything; Gemini reviewed all of it. Final random check: **0 errors in 100 drills** (details and limits in section 4).
- **Grammar is now about a third of every mission**: one new topic when you are ready, plus review drills between the word cards.
- **Your weak spots come first**: Articles, Akkusativ, Dativ and adjective endings.
- **New screens**: Practice → Grammar, a grammar section on Path, "Why? Ask Friday" on wrong answers, and **Daily time** in Me.
- **Your progress moved over**: your old grammar mistakes now sit on the new topics. XP, streak, level and word cards are unchanged.
- **Weekly backup** of your live data is ready; you need to schedule it once (section 2).

> **Read this one:** with grammar added, a 20-minute day has room for **about 5 to 10 new words, not 12**. See section 8.

---

## 2. Your one job: schedule the weekly backup

The backup copies your live database to `Downloads\deutschreel-backups\neon-YYYY-MM-DD` and keeps the newest 8. It only reads. I ran it by hand; it works.

1. Press the **Windows** key, type **Task Scheduler**, open it.
2. On the right, click **Create Basic Task…**
3. Name: `DeutschReel backup` → **Next**.
4. Choose **Weekly** → **Next**.
5. Pick a day and time when the laptop is usually on (for example Sunday 19:00) → **Next**.
6. Choose **Start a program** → **Next**.
7. In "Program/script" paste: `C:\Users\devsh\Downloads\deutschreel\scripts\backup.cmd` → **Next**.
8. Tick **Open the Properties dialog…** → **Finish**.
9. In the window that opens, go to the **Settings** tab and tick **Run task as soon as possible after a scheduled start is missed** → **OK**.
10. Test it: right-click the task → **Run**. Then open `Downloads\deutschreel-backups\backup.log`; the last lines should say **Backup ok**.

The laptop needs internet when it runs.

---

## 3. Topics and drills

Drill types in the last column: gap / choice / word order / change the sentence / find the mistake / translate.

| # | Level | Topic | Drills | Mix |
| --- | --- | --- | --- | --- |
| 1 | A1.1 | Pronouns with sein and haben | 20 | 7/4/2/2/3/2 |
| 2 | A1.1 | Present tense: regular verbs | 20 | 7/4/2/2/3/2 |
| 3 | A1.1 | Articles and gender: der, die, das | 20 | 7/4/2/2/3/2 |
| 4 | A1.1 | Plurals | 20 | 7/4/2/3/2/2 |
| 5 | A1.1 | Word order: the verb comes second | 20 | 5/4/3/3/3/2 |
| 6 | A1.1 | Questions | 20 | 6/4/3/2/3/2 |
| 7 | A1.1 | Saying no: nicht and kein | 20 | 6/4/2/3/3/2 |
| 8 | A1.1 | Verbs that change their vowel | 20 | 7/4/2/2/3/2 |
| 9 | A1.2 | Akkusativ: the direct object | 20 | 7/4/3/2/2/2 |
| 10 | A1.2 | My, your, his: possessives | 20 | 7/4/2/2/3/2 |
| 11 | A1.2 | Separable verbs | 20 | 6/4/3/2/3/2 |
| 12 | A1.2 | Modal verbs | 20 | 6/4/3/2/3/2 |
| 13 | A1.2 | Imperative | 20 | 6/4/2/3/3/2 |
| 14 | A1.2 | Prepositions with Akkusativ | 20 | 6/4/2/2/3/3 |
| 15 | A1.2 | Saying when: um, am, im, vor, nach | 20 | 7/4/2/2/3/2 |
| 16 | A1.2 | Dativ: to whom? | 20 | 7/4/3/2/2/2 |
| 17 | A1.2 | Prepositions with Dativ | 20 | 7/4/2/2/3/2 |
| 18 | A1.2 | Perfekt with haben | 20 | 7/4/3/2/2/2 |
| 19 | A1.2 | Perfekt with sein | 20 | 6/4/3/2/3/2 |
| 20 | A2.1 | Two-way prepositions | 20 | 7/4/3/2/2/2 |
| 21 | A2.1 | und, aber, denn, deshalb, trotzdem | 20 | 6/4/3/2/3/2 |
| 22 | A2.1 | weil and dass | 20 | 6/4/3/3/2/2 |
| 23 | A2.1 | wenn, als and wann | 20 | 6/4/3/2/3/2 |
| 24 | A2.1 | Past of sein, haben and modals | 20 | 7/4/3/2/2/2 |
| 25 | A2.1 | Reflexive verbs | 20 | 7/4/3/2/2/2 |
| 26 | A2.1 | Comparing | 20 | 7/4/2/2/3/2 |
| 27 | A2.1 | Adjective endings after der, die, das | 20 | 8/4/2/2/2/2 |
| 28 | A2.1 | Adjective endings after ein, kein, mein | 20 | 8/4/2/2/2/2 |
| 29 | A2.2 | Adjective endings without an article | 20 | 7/4/2/2/3/2 |
| 30 | A2.2 | Two objects: who gets what | 20 | 6/4/3/2/3/2 |
| 31 | A2.2 | Verbs with fixed prepositions | 20 | 7/4/2/2/3/2 |
| 32 | A2.2 | Polite German: könnte, würde, hätte | 20 | 7/4/3/2/2/2 |
| 33 | A2.2 | Indirect questions | 20 | 6/4/3/3/2/2 |
| 34 | A2.2 | zu + infinitive | 20 | 6/4/3/2/3/2 |
| 35 | A2.2 | Relative clauses | 20 | 6/4/3/2/3/2 |
| 36 | B1 | Relative clauses with Dativ and prepositions | 20 | 7/4/2/2/3/2 |
| 37 | B1 | um … zu and damit | 20 | 6/4/3/2/3/2 |
| 38 | B1 | obwohl, trotzdem, trotz | 20 | 6/4/2/3/3/2 |
| 39 | B1 | Two-part connectors | 20 | 6/4/3/2/3/2 |
| 40 | B1 | Unreal wishes and conditions | 20 | 6/4/3/2/3/2 |
| 41 | B1 | The simple past of other verbs | 20 | 7/4/2/3/2/2 |
| 42 | B1 | The passive | 20 | 7/4/3/2/2/2 |
| 43 | B1 | Genitiv | 20 | 7/4/2/2/3/2 |

| Level | Topics | Drills |
| --- | --- | --- |
| A1.1 | 8 | 160 |
| A1.2 | 11 | 220 |
| A2.1 | 9 | 180 |
| A2.2 | 7 | 140 |
| B1 | 8 | 160 |
| **All** | **43** | **860** |

855 of the 860 drills use words from your A1/A2 lists. All 28 old Grammar Lab topics map onto a new topic. The topics are in `content/grammar/topics/`, one readable text file each.

---

## 4. Quality: the two teachers

### Gemini's review

| | Topics | "Error" flags | "Minor" flags |
| --- | --- | --- | --- |
| Round 1: everything | 43 (860 drills) | 39 | 79 |
| Round 2: topics with rewritten sentences | 11 | 6 | 13 |

**Round 1, the 39 errors:** 37 were real, 2 were Gemini's mistake.

- 23: a correct answer would have been marked wrong (mostly another valid word order).
- 8: wrong or unnatural German, a wrong answer accepted, or a "mistake" drill without a mistake.
- 6: explanation, translation or level misleading.

Examples:

- *Wir besuchen unsere Onkel in Bern* was shown as a mistake to find. It is correct German (plural).
- *Im 2027* was called wrong. It is correct Swiss German.
- *Komm hier!* was given as correct. It is *Komm her!*
- **Gemini wrong:** it said *mit welchen ich arbeite* is not possible. It is correct (formal).

**Round 2:** 4 of the 6 errors were real and small; 2 were already handled by the app.

All fixed. Every decision is written down in `content/grammar/reviews/resolutions.md`.

### Claude's own random check

| Random 100 drills | Errors |
| --- | --- |
| First sample, after Gemini's fixes | **3** (above the 2 % target) |
| Then: every "find the mistake" and "change the sentence" drill re-checked | |
| New sample | **0**, plus 1 minor |

**How much to trust this:** the second number is the author checking their own work, so treat it as optimistic. Gemini is the independent check. Expect that now and then a correct sentence in an unusual word order is marked wrong. If you see one, tell me the topic and what you typed.

### Cost of the Gemini checks

| | US$ |
| --- | --- |
| 56 completed review calls (incl. 2 trial calls) | **3.32** |
| 6 calls cut off by network drops, logged at the reserved maximum (may not be billed) | 0.64 |
| **In your cost log** | **3.96** of your $8 for November |

This was well above my first guess of under $1: the first trial showed that a cheap setting barely checked anything, so I used the thorough one. The month's budget resets on 1 December. In Google AI Studio you can see what was really billed.

---

## 5. Ten sample drills

Picked at random (`npm run grammar:sample -- 10 7`). The right option is in **bold**.

| Type | Question | Answer | One-line reason |
| --- | --- | --- | --- |
| Choice | Ihr ___ gern Pizza. | **macht** / machen / machst | ihr: stem + t. |
| Choice | Wir sehen drei ___ Züge. | **lange** / langen / langer | After a number: -e. |
| Gap | Er hängt die Jacke über ___ Stuhl. (der) | den | Action: Akkusativ. |
| Find the mistake | Der Film, der ich sehe, ist gut. | Der Film, den ich sehe, ist gut. | Object: den. |
| Find the mistake | Der Bus fährt ab um acht Uhr. | Der Bus fährt um acht Uhr ab. / Um acht Uhr fährt der Bus ab. | The prefix belongs at the very end. |
| Choice | Sie plant, am Wochenende ___. | **einzukaufen** / zu einkaufen / einkaufen zu | ein-zu-kaufen. |
| Gap | Er ___ ins Büro gegangen. (haben / sein) | ist | gehen takes sein. |
| Gap | Trotz ___ Lärms schlafe ich gut. (der) | des | trotz + Genitiv: des Lärms. |
| Change the sentence | Das Bier ist kalt. → "Er trinkt …" (no article) | Er trinkt kaltes Bier. (or just *kaltes Bier*) | das → -es. |
| Change the sentence | Du rufst mich an. → Imperative (du). | Ruf mich an! / Rufe mich an! | Drop du and -st; an at the end. |

---

## 6. How it works

**Checking your answer** (done on the server, so the answer is never on your phone beforehand):

- Forgiven: extra spaces, punctuation, a small letter at the start of a sentence.
- ae / oe / ue / ss count for ä / ö / ü / ß, with a gentle note. There are also ä ö ü ß buttons.
- Not forgiven: noun capitals, endings, word order, missing words.
- A translation that matches no listed answer goes to **Friday** to judge. It counts toward your AI limits. If she can't judge, it counts neither for nor against you.

**Spaced repetition per topic:** each topic has a mastery score from 0 to 100. Right answers raise it (harder drills more), wrong ones lower it. A wrong answer brings the topic back tomorrow; as mastery grows the gap becomes 2, 4, 7, then 14 days. "Solid" means 80 or more after at least 8 answers.

**Lessons:** at most one new topic a day, rusty ones first, and only after the topics it builds on reach 40. A weak last lesson delays the next one by up to 3 days, never longer.

**Your starting point** (from your real data):

- Articles 12, Akkusativ 25, Dativ 25, adjective endings 25: marked "Needs work".
- The other 7 A1.1 topics: taken as known (60), reviewed over the next ten days.
- Everything else: not started.

I added Dativ and adjective endings to the weak list because you asked; your level check itself had recorded articles, Akkusativ and Dativ.

### Your mission

A new mission built today on a copy of your data (20 minutes):

- 39 cards, about 19 minutes: 10 new words with 20 quick repeats, **1 lesson (Articles and gender)**, **7 grammar drills**, 1 listening. No word reviews were due.
- Grammar: **36 %** of the time.

Expected for **30 November** (it can differ after today's answers):

- 42 cards: 3 word reviews, 10 new words, the Articles lesson with 2 drills, and review drills on Akkusativ, Dativ and adjective endings.

**Today's mission on your phone was already started before this update**, so it stays in the old form. You can finish it normally; the new form begins with your next mission.

---

## 7. How you can test it (on your phone)

If the app looks old, close it fully and open it again.

1. **Me** → **Daily time**: 20 is selected. (Changing it rebuilds a mission you haven't started.)
2. **Path**: the **Grammar** section is on top, with rings and **You are here** on Articles and gender.
3. **All grammar topics** (or **Practice → Grammar**): levels A1.1 to B1. Tap a level to open it.
4. Open **Dativ: to whom?**: explanation, table, examples, Hindi note.
5. Tap **Practise**. Answer one wrong on purpose: you see the right answer and one line why.
6. Tap **Why? Ask Friday**: she explains your mistake. The back arrow returns you to the same drill.
7. Try a word-order drill (tap the words) and a "Say it in German" one.
8. Next day, in **Today's Mission**: a **New grammar** card early on, then drills between the words.

---

## 8. What still worries me

1. **A2 words by mid-February.** About 1,330 A2 words are left and about 78 days: that is **17 a day**. The old 12 a day was already short. Now, when plenty of reviews are due:

   | Daily time | New words a day | Grammar drills |
   | --- | --- | --- |
   | 15 min | about 3 | 5–7 |
   | 20 min | about 5 | 7–8 |
   | 30 min | about 7–8 | 12 |
   | 45 min | about 11–12 | 18–19 |
   | 60 min | about 15–16 | 24–26 |

   With no reviews due it is roughly double. "I know this" on words you already know costs almost no time. **To decide:** go to 30 minutes soon, or let me give words a bigger share, or accept a later A2 date.
2. **Marked wrong although right.** Word order and "change the sentence" drills accept only listed sentences. Friday judges translations only.
3. **"Known" is assumed** for topics below your level. If one is shaky, open it and practise: the score corrects itself quickly.
4. **Friday's judging and "Why?" need the AI budget.** When the limit is reached, translations show "Not checked".
5. **The backup depends on your laptop** being on and online at some point each week.
6. **Not tested by me:** a real phone, its keyboard (auto-correct), sound and microphone.
7. **Older screens:** some buttons on the word map under Path are smaller than 44 px. I left them for a later step.

---

## 9. What changed

- `content/grammar/`: 43 topic files (the source of truth), review records.
- `src/lib/grammar/`: reading the content, checking answers, spaced repetition, Friday's judging, moving old progress.
- `src/lib/mission/`: mission size from daily time, grammar steps, lesson and drill cards.
- `src/components/grammar/`: lesson view, drill card, topic list, practice, Path section. Daily time card in Me.
- Database: two new tables (`grammar_topics_state`, `grammar_answers`) and `daily_minutes`.
- New commands: `npm run grammar:check`, `grammar:review`, `grammar:sample`, `backup`, `restore`.
- Tests now run on the Neon **test** branch. `CLAUDE.md` roadmap and rules updated.
- Backups also work when the database is older than the code (needed for a backup right before an update).

### Moved (nothing deleted)

To `_archive/step7/`: the old Grammar Lab (`grammar-a1.ts`, `grammar-a2b1.ts`, `grammar-curriculum.ts`, `GrammarLabView.tsx`) and the old `enrich-lexicon.ts` script that used it (its `npm run enrich:lexicon` command is gone).

---

## 10. Checks

- **166 tests pass** (130 before this step) on the Neon test branch: answer checking (umlauts, capitals, several right answers), mission mix (grammar 30-40 % at every daily time), topic spaced repetition, daily-time scaling, moving old progress, Friday's judging, login on every new route.
- Lint, build and the secrets check pass.
- **Rehearsed twice** on a copy of your live data in the test branch before touching the real one.
- **Phone-sized click-through** on that copy: grammar screens, practice, "Why?" and back, an old mission finished, a new mission played to the end. No errors.
- **Live app after deployment:** new routes refuse visitors who are not signed in; 43 topics online; "you are here" on Articles and gender; drills arrive without their answers; all pages load.
- **Live data after the update:** XP 1,060, level A1.2, streak and 4,584 word cards unchanged; 3 old grammar mistakes moved; your 2 old grammar answers replayed; today's mission still at card 1 of 39.
- **Test spending:** my click-throughs let Friday comment, explain and judge for real on the test copy. I estimate under US$0.05. It is not in your app's cost log.
- Backup taken right before the update: `deutschreel-backups\neon-2026-11-29`.
- Your test branch now holds a copy of your data (it is your own private Neon project).

---

## 11. Commits

- `95cdcdf` step 7 part 0: weekly backup of the live database
- `850fca4` step 7 part 0: tests run on the Neon test branch; roadmap update
- `c4851ad` step 7: grammar content format, checker and A1.1 topics (1-8)
- `6a6471d` step 7: A1.2 grammar topics (9-19)
- `72d7a66` step 7: A2.1 grammar topics (20-28)
- `1f853d7` step 7: A2.2 grammar topics (29-35)
- `1959cae` step 7: B1 grammar topics (36-43), all 43 topics written
- `e2990bf` step 7: Gemini review script for grammar content
- `76a98c3` step 7: answer-checking and curriculum tests
- `b6b7f34` step 7: Gemini review, first 25 topics
- `5c64afc` step 7: grammar in the daily mission, per-topic spaced repetition, grammar screens, daily time, old progress mapping
- `7b2309e` step 7: archive the old Grammar Lab files
- `5118854` step 7: Gemini review results, remaining topics
- `6cb10b3` step 7: resolve Gemini's flags; accept completions in sentence-completion tasks
- `933705a` step 7: own review round 1: more accepted corrections, two-sentence answers
- `105e824` step 7: rusty topics show their score; review resolutions
- `a077d0c` step 7: second review round resolved
- `be5329d` step 7: clearer plural sentence in the articles lesson
- plus the commit that adds this report
