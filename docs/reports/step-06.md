# Step 6 report: online, and installable on your phone

Written 29 November 2026.

## Your app: **https://deutschreel.vercel.app**

Log in with your app password. Install it on your phone with section 4.

---

## 1. In short

- **Online and checked.** Login is required on every page and every server route.
- **One database for laptop and phone.** All **10,852 rows in 17 tables** moved to Neon, every row identical.
- **Cost for hosting: US$0.** Only Gemini costs money, as before.
- **Strictness now fades** (last 30 days, and 3 right answers in a row cool it down).
- **Checks:** 130 tests pass (110 before), lint and build pass, deployment succeeded.
- **Not tested by me:** a real phone, sound and microphone.

---

## 2. What is where

| Service | What it does | Your address there |
|---|---|---|
| **GitHub** (private) | Keeps the app's code and its history | [github.com/devam29/deutschreel](https://github.com/devam29/deutschreel) |
| **Vercel** (Hobby, free) | Runs the app online, in Frankfurt | [vercel.com](https://vercel.com) → project `deutschreel` |
| **Neon** (Free) | Your database: progress, reviews, missions, mistakes, Friday's memory, cost log | [console.neon.tech](https://console.neon.tech) → project `deutschreel` |
| **Google AI Studio** | Friday's brain (Gemini) and its billing | [aistudio.google.com](https://aistudio.google.com) |
| **Your laptop** | The code, and `.env.local` with the keys and password | `Downloads\deutschreel` |

**How an update reaches your phone:** code is pushed to the `main` branch on GitHub → Vercel builds it, updates the database tables and words, and switches over. It takes a few minutes.

**Settings stored in Vercel** (never in GitHub): `GEMINI_API_KEY`, `GEMINI_FLASH_MODEL`, `DATABASE_URL`, `APP_PASSWORD`, `FRIDAY_MONTHLY_BUDGET_USD`.

---

## 3. Monthly cost

| | Cost | Free limit | You use |
|---|---|---|---|
| GitHub | $0 | private repositories included | — |
| Vercel Hobby | $0 | personal, non-commercial use only; requests up to 4.5 MB and 300 s ([limits](https://vercel.com/docs/functions/limitations)) | one user |
| Neon Free | $0 | 1 GB storage, 100 compute hours a month ([limits](https://neon.com/faqs/free-plan-limits-and-quotas)) | 15 MB |
| **Hosting total** | **$0** | | |
| Gemini | about $1.30 now, about $2.10 from January (estimate from step 5) | your cap: $8 | — |

Step 6 testing cost under US$0.01 of Gemini. Two of those calls were on the live app, so your Me tab counts them.

---

## 4. Install on your phone

### Android (Chrome)

1. Open **Chrome** and go to `https://deutschreel.vercel.app`.
2. Type your password and tap **Log in**.
3. Tap the **⋮** menu (top right).
4. Tap **Add to Home screen** (or **Install app**), then **Install**.
5. Open **Deutsch** from your home screen. Friday's orange orb is the icon.

### iPhone (Safari)

1. Open **Safari** and go to `https://deutschreel.vercel.app`.
2. Tap the **Share** button (a square with an arrow; on some versions it is behind **⋯**).
3. Tap **Add to Home Screen**. If you see **Open as Web App**, leave it on.
4. Tap **Add**.
5. Open **Deutsch** from your home screen and **log in once more** (the installed app keeps its own login).

### Microphone

- **Android:** the mic button works. Allow the microphone when asked.
- **iPhone, installed app:** Apple's speech recognition is unreliable there ([known bug](https://bugs.webkit.org/show_bug.cgi?id=225298)). The mic button is hidden in Friday's chat. Use the **microphone key on your keyboard** instead (add a German keyboard to dictate German).

---

## 5. Change the password

1. Open the settings file: `notepad C:\Users\devsh\Downloads\deutschreel\.env.local`. Change `APP_PASSWORD` (at least 12 characters: letters, numbers, dashes) and save.
2. On Vercel: project **deutschreel** → **Settings** → **Environment Variables** → `APP_PASSWORD` → **Edit** → paste the new one → **Save**.
3. Go to **Deployments**, open the **⋯** menu of the top one and click **Redeploy**.
4. Log in again on each device. Changing the password logs every device out.

**Lost your phone?** Do exactly these steps. The old phone is then logged out.

---

## 6. If something breaks

| What you see | What to do |
|---|---|
| "Too many wrong tries" | Wait the minutes shown (usually 15), then type carefully |
| "APP_PASSWORD is not set" | The setting is missing on Vercel: add it, then redeploy |
| "The online database is empty" | `DATABASE_URL` points to the wrong Neon branch. It must be the main branch, not `test` |
| First page of the day is slow | Normal: the free database sleeps after 5 minutes and wakes up in a moment |
| Friday only gives short fixed lines | Check **Me → Friday's budget** (cap reached?), then Google AI Studio billing |
| A new version is broken | Vercel → **Deployments** → the last good one → **⋯** → **Instant Rollback** (the free plan usually allows only the one before). Then tell me |
| Deployment failed, error mentions `next/font` | Click **Redeploy** (a font download that sometimes fails) |
| "Deployment was blocked" | The free plan only deploys commits made under your own GitHub account. This project is now set up for that (see section 12) |
| Deployment failed otherwise | Copy the last 15 lines of the build log to me |
| Data looks wrong or was lost | **Act within 6 hours:** Neon → **Restore** can go back that far on the free plan ([details](https://neon.com/docs/postgres/backup-restore/history-window)). Tell me first if you are unsure |
| The app is offline everywhere | Check [vercel-status.com](https://www.vercel-status.com) and [neonstatus.com](https://neonstatus.com) |

---

## 7. What changed

### 7.1 Friday's strictness (part 0)

- Only mistakes from the **last 30 days** count.
- A word or mistake type **cools down** after **3 right answers in a row**. "Right" means: a spaced review rated Hard, Good or Easy; a grammar drill or listening card; or correct use that Friday notices in roleplay or writing.
- Your older mistakes were converted once. Your earlier "case" mistakes still count until they cool down or turn 30 days old.

### 7.2 Security (part 1)

- One password, one cookie per device, valid 90 days and renewed while you keep using the app.
- Two locks: a gatekeeper before every page and route, and a second check inside each route.
- Login brake: 5 wrong tries per address in 15 minutes; 30 wrong tries from anywhere in an hour.
- The Gemini key stays on the server. Every build searches the browser files for your keys and password and **stops** if it finds one.
- Before uploading, I searched the whole code history for your secrets: none found.
- Library check: 4 known weaknesses before, **0 now**.

### 7.3 Online database (part 2)

- Rehearsed on the Neon `test` branch first, then moved for real in one all-or-nothing step.
- Tests can **never** open your real database: the app refuses.
- Online, the app never creates demo data by itself.

### 7.4 Hosting (part 3)

- Content files (words, Friday's character, prices) travel with the deployment.
- Slow AI features got longer time limits.
- **PDF import is hidden online** with a note: your course PDFs are 13–64 MB and the free server accepts 4.5 MB. On the laptop it works and writes to the same database.
- Preview copies from other branches cannot use the database.

### 7.5 Phone app (part 4)

- Name "DeutschReel", short name "Deutsch", icons drawn from Friday's orb.
- Opens full screen, stays clear of the notch and home bar.
- Offline: a friendly screen instead of a browser error. Only app files are stored on the phone, never your data.

---

## 8. Checks on the live app

| Check | Result |
|---|---|
| Server routes without login | 24 of 24 refused |
| Pages without login | 16 of 16 sent to the login |
| Forged cookie and a known bypass trick | refused |
| Wrong / right password | refused / accepted; cookie protected, 90 days |
| Mission, words, Practice data | load, most in under 0.25 s |
| Mission answering | route works. I sent only an outdated answer, so your progress is unchanged. Real answering was tested on the Neon `test` branch |
| Friday | answered in 3 s (`gemini-3.8-flash`) |
| Studio voice | plays (2 s) |
| Costs | both calls logged |
| Secrets in downloaded files | none |
| Install requirements (Chrome) | met, no errors |
| Offline screen | shown |
| Laptop and online | same database: a change on the laptop appeared online (then put back) |

---

## 9. What was moved

- Your data: **copied** to Neon. The folder `.data` on the laptop is untouched and kept. **It no longer receives new progress.**
- Backups in `..\deutschreel-backups\`: `data-before-step6` and `data-before-neon`.
- The code branch was renamed from `master` to `main`.
- Nothing went to `_archive/`.

---

## 10. What still worries me

1. **Backups.** Neon keeps only 6 hours of history on the free plan. The laptop copy stops at today. I suggest a small weekly backup to your laptop as a next step.
2. **Your laptop now changes real data.** Anything you do in `npm run dev` is the same as on your phone.
3. **Your password is the only lock.** Use it nowhere else. Someone hammering the login could stop *new* logins for up to an hour; devices already logged in keep working.
4. **A second copy of your data** sits in the Neon `test` branch (plus some test entries). It is useful for rehearsals; you can delete that branch in Neon if you prefer.
5. **Clipboard:** if Windows clipboard history is on, your settings may still be in it. Clear it under Settings → System → Clipboard.
6. **Free plans can change.** If a limit is hit, Neon pauses the database until the next month.
7. **Google's bill is separate** from the app's estimate. A budget alert in Google billing is still a good idea.
8. **Cool-down in chat depends on Friday** noticing correct use. It may be generous or miss some.
9. Still open from step 5: two manual scripts (`build-content --gemini`, `expand:b1`) are outside the spending cap.

---

## 11. Commits

| Commit | What |
|---|---|
| `c107791` | Part 0: strictness fades |
| `018d357` | Part 1: login and security |
| `208d3ac` | Part 2: Neon support |
| `2a7c1b4` | Part 3: ready for Vercel |
| `d2aebdf` | Part 4: phone app |
| `e5b4035` | Preview protection, settings copy helper |
| `4935bdb` | Step 6 report |
| (latest) | Fix: blocked deployment |

---

## 12. One problem after the first upload, and its fix

The report's first upload was **blocked** by Vercel. The live app kept running on the previous version.

- **Cause:** commits were signed with an email address that GitHub could not link to your account. The free Vercel plan only deploys the account owner's commits. The very first deployment worked because you started it yourself on Vercel.
- **Fix:** this project (only this one) now signs commits with your GitHub "no-reply" address. Your global git settings are unchanged.
- **If you ever commit from another computer,** set the same address there, or add your email under GitHub → Settings → Emails.
