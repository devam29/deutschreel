# DeutschReel: project brief

Read this fully before every task. It is the source of truth for this project.

## Who this is for
- One user: Dev. Indian, lives in Zürich, Master's student at ETH. Mother tongue Hindi, studies in English.
- Not a developer. Explain decisions in plain language. Never assume he can debug code himself.
- German level: did A2.1 a year ago, rusty. Goal: solid A2 by mid-Feb 2027, then B1 (ideally high B1) about 4 months later.
- Daily time: 15–20 min now, growing to 40–60 min.
- Uses phone more than laptop. The app must be mobile-first and later installable as a PWA.

## Product vision
A personal German tutor app that tells Dev exactly what to do today, keeps him motivated, and never feels messy.

Navigation: exactly 4 tabs.
1. **Today**: one "Today's Mission" (10–20 min), a mix of SRS reviews, new words, 1 grammar bite and 1 listening item. Streak, A2/B1 goal progress. Bonus reels unlock after the mission.
2. **Path**: units A1 → A2 → B1 as a clear map with "you are here".
3. **Practice**: free practice. Vocab, grammar drills, speaking, writing, reading/listening, games. The old Feed/Arcade/Grammar/Vault/Speak/Read/Write views live here as sub-sections.
4. **Me**: progress stats, weak words, settings.

**Friday**: the AI teacher (female persona). A glowing orange orb with a face. Friendly and funny, a bit teasing, warm. Gets stricter when the same mistake repeats (count per mistake type). Remembers facts about Dev and his past mistakes. Uses German more as his level rises. Appears as a floating bubble on every screen, plus a full chat screen (explain, roleplay, writing correction, later voice). Mistakes she spots are added to SRS reviews. The app must still work if no Gemini key is set.

**Language rules**
- Explanations in English.
- Hindi (Devanagari) for word meanings and memory bridges only. Keep a Hindi bridge only when it is real (a cognate or a strong memory hook). Never force one.
- Swiss context: Zürich, SBB, Migros, ETH, landlord, Halbtax. Add "CH" notes where Swiss usage differs.

**Content targets**
- Vocabulary: the full Goethe A1 (~650), A2 (~1,300) and B1 (~2,400) word lists. Source PDFs are in `syllabus_pdfs/`.
- Every noun has an article, plural, English, example sentence (DE + EN), and optionally Hindi.

## Design system (from the approved mockup "Orbit + Sunny")
- Mockup: https://claude.ai/artifact/EeT2PFydaZEFA4skfM12iD (boards "A+B · Today" and "A+B · Session")
- One theme only (dark). Remove the 3-theme switcher.
- Background `#0D0F1E`, surface `#1C1F38`, inner surface `#13152B`, deep shadow `#080A16`
- Text `#F4F1FF`, secondary `#C9C5E6`, muted `#9AA0C4`
- Primary (soft yellow) `#EDC85E`, its pressed shadow `#A8862F`, text on yellow `#1A1030`
- Friday orange: gradient `#FFB37F` → `#FF6B3D`, with a glow
- Cyan accent `#8FE6FF`, streak orange `#FFB37F`
- Articles: der = blue `#7FB2FF`, die = pink `#FF8FAE`, das = green `#7FE0B0`. Always show the article text too, never colour only.
- CH tag: red `#D52B1E`
- Fonts: Fredoka (headings), Nunito (body), Noto Sans Devanagari (Hindi)
- Shapes: big radius (20–28px), "pressable" buttons with a 4–5px solid bottom shadow, soft radial glows in the background
- Touch targets at least 44px. Text contrast at least 4.5:1.

## Working rules for Claude Code
- Work in small steps. Do only the task you are given, then stop and write a short report.
- Never delete user files. Move unused files into `_archive/` instead.
- Commit to git after each finished step with a clear message.
- Never commit secrets (`.env*` except `.env.example`), `.data/`, `node_modules/`, or `syllabus_pdfs/` (too large).
- Keep the existing good parts: SM-2 spaced repetition (`src/db/sm2.ts`), the database schema, the lexicon and grammar data, the Hindi bridge data, and PDF ingest.
- After changes, run `npm run lint` and `npm run build`, and fix any errors before reporting.
- The app is live. All tests run on the Neon **test** branch (`TEST_DATABASE_URL`), never on the main branch (`DATABASE_URL`). Try builds and data changes on the test branch or a copy first.
- Pushing to `main` deploys to the live app. Push only after the tests, lint and build pass.
- The report goes in `docs/reports/step-XX.md`: what changed, what was moved, what still worries you, and how Dev can test it (exact commands, what to click).

## Roadmap
Done:
1. Safety + cleanup + audit
2. Design system + 4-tab shell
3. Today's Mission flow + session cards
4. Vocabulary from the Goethe lists (A1, A2, Swiss; B1 still waiting)
5. Friday v1
6. Online (Vercel + Neon) + phone app (PWA)
7. Grammar track: grammar as an equal pillar next to vocabulary
8. Memory fix (next-day first review, morning check, typed recall, own sentences, hard words) + laptop layout

Next:
9. Fun extras: bonus reels, stories, stats
- January 2027: B1 words
