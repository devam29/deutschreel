# Step 2 report: design system + 4-tab shell

**Date:** 2026-11-28
**Result:** Done. The app now has one dark theme, 4 tabs (Today / Path / Practice / Me) with real page addresses, and Friday's bubble on every page. All the old screens still work inside Practice. Lint and build pass. No word lists or database content were changed. One setting was changed: low-battery mode is now off (see section 6).

---

## 0. Backup

Before any change, I copied `.data/` to `C:\Users\devsh\Downloads\deutschreel-backups\data-2026-11-28\`, outside the project folder.
Both folders have **34,002,345 bytes in 1,038 files**, and every file's checksum matches. To restore, close the app and copy that folder back to `.data/`.

---

## 1. What changed

### The look
- **One dark theme** with the exact colours from CLAUDE.md. The 3-theme switcher is gone.
- **Fonts:** Fredoka for headings, Nunito for body text, Noto Sans Devanagari for Hindi. They are bundled into the app, so they load even without a connection to Google.
- **Old screens got the dark look in two ways:**
  - Screens that used colour variables (Reels, Games, Grammar, Vault) now get the new colours automatically.
  - Screens with fixed light colours (Speak, Read, Write, Path, the two pop-ups) get a "translation" file. It swaps each light colour for its dark equivalent without touching how the screens work.
- **Low-battery mode** still exists in the code, but its buttons are hidden.

### Navigation
- **4 tabs in a floating bar:** Today, Path, Practice, Me. Each one is a real page address (`/`, `/path`, `/practice`, `/me`), so **the phone's back button works**.
- **Practice** shows 7 tiles: Reels, Games, Grammar, Vocab vault, Speak, Read & listen, Write. Each opens the old screen at `/practice/<name>`, with a back arrow at the top.
- **Gone:** the old top bar with 8 items and the desktop status strip.
- **On a laptop,** the app is a centred phone-width column (max 480px). Old screens always use their phone layout, even on a big screen.

### Friday
- A small glowing orange orb floats on every page, above the tab bar.
- Tapping it opens a sheet: "Hi Dev, I'm Friday. My full brain arrives in step 5." There are no AI calls yet.

### Under the hood (why this matters later)
- The old single 470-line component that ran everything is split up. A shared "app state" now holds your stats, your combo and the loaded reels, and stays alive while you switch pages.
- **The Today page is faster:** 128 kB to download instead of 212 kB, because the heavy practice screens only load when you open them.

### New files

| File | What it is |
|---|---|
| `src/app/tokens.css` | All design colours, sizes and shadows; old variable names mapped to the new colours |
| `src/app/legacy-dark.css` | Dark "translation" for old screens with fixed light colours (was `themes.css`) |
| `src/components/ui/PressButton.tsx` | Yellow / dark button with the pressable bottom shadow |
| `src/components/ui/Card.tsx` | Rounded dark card |
| `src/components/ui/Pill.tsx` | Small rounded label (streak, level, CH) |
| `src/components/ui/ProgressBar.tsx` | Progress bar (screen-reader friendly) |
| `src/components/ui/ArticleTag.tsx` | der / die / das chip: colour **and** word |
| `src/components/ui/FridayOrb.tsx` | Friday's orb with her face, 3 sizes |
| `src/components/ui/BottomNav.tsx` | The floating 4-tab bar |
| `src/components/ui/index.ts` | One place to import all of the above |
| `src/components/app/AppStateProvider.tsx` | Shared app state and actions (replaces the old big component) |
| `src/components/app/AppShell.tsx` | The page frame: column, tab bar, Friday |
| `src/components/app/FridayBubble.tsx` | Floating orb + bottom sheet |
| `src/components/app/TodayScreen.tsx` | Today tab |
| `src/components/app/PathScreen.tsx` | Path tab |
| `src/components/app/PracticeGrid.tsx` | Practice tiles |
| `src/components/app/PracticeSection.tsx` | Opens each old screen with a back button |
| `src/components/app/MeScreen.tsx` | Me tab |
| `src/components/app/practice-sections.ts` | List of the 7 practice sections |
| `src/components/app/progress.ts` | Calculations for goal %, words reviewed and the mission preview |
| `src/app/path/page.tsx`, `src/app/practice/page.tsx`, `src/app/practice/[section]/page.tsx`, `src/app/me/page.tsx` | The new page addresses |

**Moved to `_archive/src/components/`:** `DeutschReelApp.tsx`, `TopBar.tsx` and the old 8-item `BottomNav.tsx`. Nothing imports them any more.

---

## 2. Today: which numbers are real

| On screen | Real or placeholder | Where it comes from |
|---|---|---|
| Streak "3 days" | **Real from the database, but see the warning** | `streak_days`. **Nothing in the app ever increases it.** It is the database's starting value (3). It will stay 3 until a later step adds streak logic. |
| "A2 · 1%" | **Real** | Mastered + fast-tracked items ÷ all items at A1.1 to A2.2 (24 of 3,528). It looks low because the database holds ~3,500 imported items (see the step 1 report). |
| Friday's line ("7 words are waiting…") | **Real** | Based on due reviews and how many words you have reviewed |
| Mission chip "review" | **Real** | Due reviews right now (7), capped at 20 per mission |
| Mission chip "new" (8) | **Placeholder** | A planned 8 new words per day (or fewer if fewer are left). Step 3 decides the real rule. |
| Mission chips "1 bite grammar", "1 clip listen" | **Placeholder** | Step 3 picks the real grammar topic and listening item |
| "13 min · 4 steps" | **Placeholder estimate** | About 20 s per review, 45 s per new word, 3 min grammar, 2 min listening, kept between 10 and 20 min |
| Mission button | Temporary | Opens Reels until step 3 builds the real mission |
| Bonus reels (3 tiles) | Real links | Open Reels, the 60-second der/die/das game, and the story "First Morning in Berlin". **They are not locked yet**; the label says "best after your mission". Locking comes with step 6. |
| Me: XP 545, words reviewed 31, due 7 | **Real** | From the database |

---

## 3. What still looks a bit wrong (on dark)

Nothing is unreadable, and there are no white boxes left. I checked every screen in a phone-sized browser. Smaller things remain, all cosmetic:

1. **Friday's orb can cover a button.** It floats bottom-right, so on some screens (for example "Check & Compare" on Write) it sits over a button until you scroll a little. Step 5 can move it or hide it while typing.
2. **Old screens have their own big headings** under the new page title, for example "Path" and then "Your German Rebuild Map". Reels also still shows its own old "Daily 3-Min Mission" box, which competes with the new Today mission. Step 3 should remove it.
3. **Technical words visible to you:** "Postgres", "SM-2 Queue", "Adaptive Batch Engine", "Gemini Voice Coach" and similar. These were there before. I left the text alone (this step was colours only).
4. **Monospace text** (numbers like "0.75x", "01 / 15") now uses your system's monospace font (Consolas), because the old JetBrains Mono font was not part of the new design.
5. **Old screens use smaller corners and smaller text** (11–12px labels) than the new design. They will look fully native once each screen is rebuilt with the new parts.
6. In the "Import PDF" pop-up, the selected level chip (e.g. A1.2) is only slightly highlighted.

**Phone limitation to know:** on your phone over Wi-Fi the app runs on plain `http://`. Phone browsers block the **microphone** on plain-http pages, so voice input in **Speak** may not work on the phone until step 7 (online with https). Typing works, and it works on the laptop.

---

## 4. Checks I ran

- `npm run lint`: passes. `npm run build`: passes.
- **Every page** returned **200 OK**: `/`, `/path`, `/practice`, `/practice/reels`, `/practice/games`, `/practice/grammar`, `/practice/vault`, `/practice/speak`, `/practice/read`, `/practice/write`, `/me`. An unknown address like `/practice/nope` correctly shows "not found" (404).
- **Read-only API routes** returned **200 OK**: `/api/health`, `/api/stats`, `/api/feed`, `/api/vocab`, `/api/arcade` (both games). `/api/tts` answered correctly.
- **Routes that save data** (`/api/speak`, `/api/write-check`, `/api/graded-story`, `/api/memory/review`, `/api/units/memory-check`, `/api/ingest-pdf`) answered "405: use POST". That proves they are running. I did not send real saves, so your XP and review history were not touched.
- **Visual check:** I took screenshots of all pages in a 390×844 phone-sized browser, plus a laptop-width check, the Friday sheet and both pop-ups. No page scrolls sideways.
- I fixed one real layout bug I found: very long PDF file names on Path pushed the page to 953px wide. They now end with "…".

---

## 5. How Dev can test it

### Start the app (laptop)
```
cd C:\Users\devsh\Downloads\deutschreel
npm run dev
```
Wait for **Ready**, then open **http://localhost:3000**.

### Test on your phone (same Wi-Fi)
1. When `npm run dev` starts, it prints a line like `Network: http://192.168.x.x:3000`. Type that address into your phone's browser.
2. If Windows asks whether Node.js may use the network, click **Allow** (private networks only).
3. If the phone can't connect, make sure both devices use the same Wi-Fi (university guest networks often block this).

### Click-by-click (do this on laptop AND phone)
1. **Today:** you see "Hallo Dev!", an orange streak pill and a blue "A2 · 1%" pill, Friday with a speech bubble, and the big yellow mission card.
2. Tap the **yellow mission card**. Reels opens. Tap the **back arrow** (top left), then the **Today** tab.
3. Swipe the **Bonus reels** row sideways and tap **SPEED GAME**. The der/die/das game opens. Press your **phone's back button**: you return to Today.
4. Tap **Path**. The unit map appears, dark. Scroll down: long PDF names end with "…", and the page never moves sideways.
5. On Path, tap **Memory Check** on any unit. A dark pop-up opens. Close it with the ✕.
6. Tap **Practice**. You see 7 coloured tiles. Open each one and check that it works, then use the back arrow:
   - **Reels:** tap Play, then "Got It" / "Next Reel".
   - **Games:** tap der / die / das.
   - **Grammar:** switch a topic chip.
   - **Vocab vault:** type a word in the search box.
   - **Speak:** pick a scene.
   - **Read & listen:** open a story and tap a German word.
   - **Write:** type two sentences and tap "Check & Compare". This saves a journal entry and gives +30 XP.
7. Tap **Me**. You see XP, streak, words reviewed, due reviews and the A2 goal bar. Flip **Sound effects** off and on. Tap **Import a syllabus PDF**: the pop-up opens. Tap Cancel.
8. Tap **Friday's orb** (bottom right) on any page. A sheet slides up: "Hi Dev, I'm Friday…". Close it with the ✕, "Okay, see you soon", or by tapping outside it.
9. **Laptop only:** make the window wide. The app stays a centred phone-width column.

Stop the app with **Ctrl + C**.

---

## 6. One setting I changed (and why)

Your database had **low-battery mode switched ON**. In that mode Reels only shows audio and one-tap cards. This step hides the button that turns it off, so you would have been stuck with it. I switched it **off once** through the app's own settings API. Nothing else changed: XP (545) and streak (3) are the same. The old value is in the backup.

---

## 7. Commits

| Commit | What |
|---|---|
| `cf4a48e` | step 2.1: one dark design-token theme, next/font, remove theme switcher |
| `3e75d65` | step 2.2: reusable UI kit in src/components/ui |
| `37538c5` | step 2.3: 4-tab app shell with real routes and shared state |
| `fe2f97b` | step 2.4: old screens readable on dark inside Practice |
| (this report) | step 2: report. Its hash is in the chat message. |

Note: commit `37538c5` was amended once, right after I made it. My first attempt accidentally recorded only the file moves, which would have left a commit that doesn't build. It was never pushed anywhere.
