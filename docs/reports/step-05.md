# Step 5 report: Friday v1

Written 29 November 2026. **Friday works**: she comments during missions, chats, explains cards, does roleplays, corrects your writing, and remembers a few things about you. Spending is capped and shown on the Me tab.

---

## 1. In short

- **Key test passed.** `gemini-3.8-flash` answered. Your project looks to be on the **paid tier**.
- **Real cost so far:** all my testing came to about **US$0.13**.
- **Expected cost for you:** about **US$1.30 a month** now, about **US$2.10** from January (prices double). Your cap is $8.
- **Checks:** 110 tests pass (70 before), lint passes, build passes.
- **One thing you will notice:** Friday is **strict about cases from day one**. See worry 1.

---

## 2. Key test (part A)

| Call | Result |
|---|---|
| `gemini-3.8-flash`, one word | Answered ("Hallo"), no errors |
| `gemini-4-neon`, one word (extra check) | Answered. In step 4 this model refused your key with "quota exceeded" |

A single successful call can't tell free from paid, so I made the second call. It strongly suggests the paid tier, but **please confirm it** on the billing page of [Google AI Studio](https://aistudio.google.com/).

---

## 3. Small fixes (part 0)

### 3.1 The 12 broken cards

All 12 moved. Each was "fast-tracked, 21 days", and the stronger state was kept.

| Old card | Now on |
|---|---|
| der Tasche, der Zeitung, der Bahn, der Post, der Küche | die Tasche, die Zeitung, die Bahn, die Post, die Küche |
| der Kasse, der Stunde, der Wohnung | die Kasse, die Stunde, die Wohnung |
| der Haltestelle | die Haltestelle (it already had progress; one card now) |
| die Zahlen | die Zahl |
| die Fragen (twice) | die Frage (merged into one) |

- Studied cards: 147 → 145. The difference is the two merges. Nothing was lost.
- A2 goal: **8% → 9%** (127 of 1,455).
- Old-style cards left: 30 → 18. They are phrases that are not on the official lists.

### 3.2 Mixed topics

- At most **3 new words per topic** in a mission. The limit only gives way if no other topic has words left.
- My first version let Swiss words flood the missions. They are now spread out, about 1 or 2 per mission.

### 3.3 Words printed with brackets

You asked about "tauschen". There were **27** such words missing:

tauschen, austauschen, die Kreditkarte, das Rad, die Mail, der Feierabend, gefährlich, geehrt, mitspielen, mitfahren, wegbringen, wegfahren, weggehen, weglaufen, wegmachen, wegnehmen, wegwerfen, weitermachen, weiterhelfen, zurückfahren, zurückgeben, zurückgehen, zurückkommen, zurücklaufen, darauf, dabei, darüber.

One existing word moved level: *laut* (A1.2 → A1.1). Claude wrote the new word data, not Gemini.

---

## 4. What changed

### 4.1 Cost control

- **One door to Gemini** (`src/lib/ai/gateway.ts`). A test fails if any other code calls Gemini.
- **Every call is logged:** time, mode, model, input tokens, output tokens (thinking included), estimated dollars.
- **Caps:** $8 a month (`FRIDAY_MONTHLY_BUDGET_USD`), 150 calls a day. The cost is reserved *before* a call is sent.
- **Studio voice:** its own limit of 40 plays a day, then the free browser voice.
- **Prices:** `content/friday/pricing.json`, checked today on [Google's price page](https://ai.google.dev/gemini-api/docs/pricing). It already holds the 1 January 2027 prices.
- **When a cap is hit:** Friday says so **once**, then uses short fixed lines. Missions work as before.
- A "day" ends at 03:00 Zurich time, like your streak.
- Speaking, stories, the writing coach, PDF import and the voice also go through this door.

### 4.2 Models

| Use | Model |
|---|---|
| Friday (default) | `gemini-3.8-flash` (`GEMINI_FRIDAY_MODEL`, empty = your Flash model) |
| If that fails or is slow | `gemini-3.5-flash-lite`, then fixed lines |
| Memory notes | `gemini-3.5-flash-lite` (a small job) |
| Studio voice | `gemini-2.5-flash-preview-tts` |

**Thinking:** off for comments and chat, a small budget (512) for roleplay and writing. `gemini-3.8-flash` does not accept the "minimal" level, so I use a budget of 0. Google sometimes thinks a little anyway (see 5.1).

### 4.3 Friday

- **Her character:** `content/friday/persona.md`. **Roleplay scenes:** `content/friday/roleplays.json`. You can edit both.
- **In missions:** she reacts to a repeated mistake, 5 right in a row, 15 seconds of hesitation, words from your life, a return after a break, late nights and the end of the mission.
- **Rules:** at least 4 cards between comments, at most 6 per mission, and sometimes silence. On Me you can choose Normal, Fewer or Off.
- **Third mistake or later:** you type the correct German before going on. "Not now" is always there. This happens even if she commented recently, because it is a drill.
- **Chat** (`/friday`, tap the orb): Ask, Explain this card, Roleplay (6 scenes), Write. Quick buttons, speaker buttons, and a microphone on the laptop.
- **Mistakes from Roleplay and Write** are counted and enter your reviews: either the word's own card, or a new "Say it in German" card. A correction is only saved if the "wrong" words are really in your text.
- **Memory:** a few facts, taken from your Ask and Explain messages only. Passwords, money, health and very private things are refused by a filter in the code. You can delete facts on Me.
- She starts with 7 facts taken from your project brief (for example "Likes cooking", "Is interested in satellites"). Delete any that are wrong.

### 4.4 Faults found while testing, and fixed

| Fault | Fix |
|---|---|
| A hint gave away the meaning ("to lay") | Meaning no longer sent for hints; replies containing the English meaning are dropped |
| The closing line invented "no mistakes" | She now gets the real results and may use only those |
| Hindi written in English letters | Devanagari only |
| `*asterisks*` on screen | Removed |
| Correction cards without an English question | English meaning is now required |
| Third-time typing box blocked by the 4-card rule | It now always appears |
| Speaking tutor, story and writing coach sometimes fell back to offline | Reply format and length limits fixed |
| Studio voice was paid for but **never played** (an old fault) | Audio is now converted so the browser can play it |
| Comments in the database setup file would break the online database later | Fixed |

---

## 5. Real numbers from testing

### 5.1 Tokens and cost per mode

From the call log of 77 real calls through the app. Averages of successful answers. Output includes thinking.

| Mode | Input tokens | Output tokens | Cost per call | Typical wait |
|---|---|---|---|---|
| Comment | 796 | 53 | $0.0008 | 3 s |
| Ask (chat) | 867 | 175 | $0.0013 | 4 s |
| Explain this card | 852 | 178 | $0.0013 | 3 s |
| Roleplay (one message) | 997 | 132 | $0.0012 | 5 s |
| Write check | 951 | 293 (max 509) | $0.0018 (max $0.0026) | 5 s |
| Memory note | 278 | 20 | $0.0001 | 1 s |
| Studio voice (one play) | 5 | 38 | $0.0004 | 2 s |
| Writing coach (Practice) | 218 | 321 | $0.0014 | 5 s |
| Speaking tutor | 736 | 161 | $0.0012 | 7 s |
| Graded story | 449 | 1,440 | $0.0057 | 21 s |
| PDF import (1 page) | 784 | 402 | $0.0021 | 11 s |

- **Thinking when "off":** 9 comments and 1 explanation still used some (up to about 190 tokens, about $0.0004 extra).
- **Failed answers:** one comment timed out (Flash-Lite took over). One speaking, one story and one writing-coach answer were unusable before the fixes; together about $0.03.
- The 77 calls cost $0.11. A few small direct test calls (part A and the thinking settings) are not in them. The total is about $0.13.
- These tests were logged in a **copy** of your database, so your Me tab starts at $0.00.

### 5.2 Projected monthly cost

My assumption for your normal use today (15–20 minutes a day):

| Per day | Calls | Cost |
|---|---|---|
| Mission comments (about 4 shown, about 10 prepared) | 10 | $0.0080 |
| Studio voice | 40 | $0.0160 |
| Ask / Explain | 6 | $0.0078 |
| Roleplay | 8 | $0.0096 |
| Write check | 1 | $0.0018 |
| Memory | 2 | $0.0003 |
| **Total** | **67 of 150** | **$0.043** |

| | Per month |
|---|---|
| Until 31 December 2026 | about **$1.30** |
| From 1 January 2027 (Flash costs double) | about **$2.10** |
| At 40–60 minutes a day | about **$3–5** |

These are estimates. The app counts with the prices in the file; Google's bill is the real figure. Setting a budget alert in Google's billing page too is a good idea.

---

## 6. Five comments Friday really wrote

Copied from the test runs:

1. After 5 right in a row: *"Fünf richtig hintereinander. Look at you, finally remembering that letzte means last."*
2. Repeated grammar mistake: *"Remember, der Arbeitsplatz takes Akkusativ here. So it becomes einen ruhigen Arbeitsplatz."*
3. Third miss on a word: *"Third time with this one, Dev. Type leicht in the box so it finally sticks."*
4. End of a mission: *"Forty-two answers done and twelve new words today, Dev. But Grüezi still tripped you up again, Herr Zürcher."*
5. 5 right in a row: *"Fünf richtig! You'll be throwing 'Sali' around at ETH like a local soon."*

(The "third miss" and "Grüezi" cases used mistakes I planted in the test copy.)

---

## 7. What was moved

- **Nothing went to `_archive/`.**
- The old placeholder pop-up behind the orb is replaced by the chat screen (still in git history).
- Backups in `..\deutschreel-backups\`: `data-before-step5` (before this step) and `data-before-step5-friday` (before the Friday tables were added).
- Your database: 12 cards moved, 27 words added, Friday's tables added. Your XP, level, streak and mistakes are unchanged.

---

## 8. What still worries me

1. **Strictness never fades.** Mistakes are counted per type, forever. You already have **5 "case" mistakes**, so your next one is "no. 6": firm, with the typing box. In Roleplay you can't send the next message until you type it or tap "Not now". If that annoys you, I suggest counting only the last 30 days. **Tell me if you want that.**
2. **Friday can be wrong.** The corrections in my tests were right, but I am not an independent teacher. I also saw a missing comma ("schön dass") and a hint that gave the answer in German ("Wie sagst du Hallo?" for *Grüezi*). My check only catches English give-aways.
3. **Prepared comments cost calls.** She prepares a comment before she knows if it is needed: 10 calls for 4 shown in one test mission. The cost is tiny, but they count towards 150.
4. **The memory filter works on keywords.** It could miss something private, or refuse something harmless. Please look at the list now and then.
5. **What goes to Google:** your chat and writing, level, recent mistakes and Friday's facts about you are sent with requests. The microphone uses your browser's speech service, which may send audio to its maker.
6. **Not tested:** sound (speaker and microphone), and a real phone. I tested on a phone-sized browser window.
7. **Two manual scripts** (`build-content --gemini`, `expand:b1`) are outside the cap. The app never runs them.
8. **For step 7 (online):** the files in `content/friday/` must be included when we deploy.

---

## 9. How to test (click by click)

1. Open a terminal in the `deutschreel` folder and run `npm run dev`. Open `http://localhost:3000`.
2. **Me:** "Friday's budget" shows $0.00 and "0 of 150". "Friday in missions" is **Normal**. Under "What Friday knows about you", delete anything wrong (bin icon, then **Delete**).
3. **Today:** start the mission. On one or two cards, wait 15 seconds without tapping. Answer several cards **Good** in a row. Within a few cards she should say something. It is partly random.
4. In the mission, tap the **small orb** under the card. She explains that card. Tap **Explain in Hindi**. Tap **‹** to go back.
5. Leave the mission, tap the **big orb** → **Ask**: "What is the difference between kennen and wissen?"
6. Tap the speaker on a German line, then **Say it slower**.
7. **Roleplay** → **SBB ticket counter** → type: `Ich möchte ein Billett nach Bern. Ich fahre mit der Zug.`
   You should get a "Small fix" card (*mit dem Zug*), the typing box, and her reply. Type `mit dem Zug` and tap **Check**.
8. **Write** → type: `Gestern ich habe gekocht.` → send. Changes are highlighted, each with one reason.
9. **Me:** the budget has gone up a few cents or less, and the call count too.
10. **Tomorrow:** your mission includes "Say it in German" cards from steps 7 and 8.
11. **Cap check (optional):** add `FRIDAY_DAILY_CALL_CAP="0"` to `.env.local`, restart `npm run dev`, ask her something. She says once that her calls are used up. Then remove the line.

---

## 10. Commits

| Commit | What |
|---|---|
| `18c2d3b` | Part 0: broken cards, topic mix, bracketed words |
| `96f3c7e` | Cost control: one Gemini door, logging, caps, voice fix |
| `943ac10` | Friday's brain, memory, strictness, triggers, tests |
| `7edc6da` | Chat screen, mission comments, Me cards |
| (this report) | Step 5 report |
