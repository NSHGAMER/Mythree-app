# Mythree – progress demonstration guide

_Prepared 1 Dec 2026 · everything below runs on **staging** with synthetic data · production is not touched_

## Before the demonstration (10 minutes)
1. **Start the staging site on your computer** (the staging site is not hosted on the internet – deploying is out of scope).
   In PowerShell, in the project folder:
   ```powershell
   Get-Content .env.staging | ForEach-Object { if ($_ -match '^(\w+)=(.*)$') { Set-Item "env:$($matches[1])" $matches[2] } }; $env:VITE_SUPABASE_URL=$env:SUPABASE_URL; $env:VITE_SUPABASE_PUBLISHABLE_KEY=$env:SUPABASE_KEY; npm run build; npx vite preview --port 4173 --host 127.0.0.1
   ```
   Leave that PowerShell window open – the site runs only while it is open. When it shows `http://127.0.0.1:4173/`, open
   **http://localhost:4173/login** (or http://127.0.0.1:4173/login). "ERR_CONNECTION_REFUSED" means the command is not running.
2. **Administrator login:** your own staging admin account `subramanyaharithas33@gmail.com` (admin since 1 Dec 2026, member ID SUBR0000). Use a private browser window.
3. **Member login (for the member-side steps):** the demonstration rule says no new member accounts. The safe option is an **existing
   synthetic staging test member**: `loadtest+1@mythree.test` (member ID LOAD0001, all 12 chapters done, 1,800 XP, 8 badges),
   `loadtest+7@mythree.test` (LOAD0007, online final exam approved, not started) and `pending+2@mythree.test` (not yet paid).
   Running the automated test suites can change these accounts' progress, so check them the day before. Their shared test password is in your git-ignored `.env.staging` (`LOADTEST_PASSWORD`). They contain no real personal data.
   If you prefer not to use them, show the member steps with the screenshots in `docs/verification/` instead.
4. Use a second browser window for the member so you can switch between roles.

**Legend:** ✅ fully working · 🧪 working, shown with safe demo data · ⏳ depends on external configuration (in progress)

## Walkthrough
| # | Step | Role | Where / what to click | Expected result | Status |
|---|---|---|---|---|---|
| 1 | Public landing page | visitor | `/` | splash with the logo, then the home page: Sanskrit heading, programme summary, Guru Dakshina, light/dark toggle; scales to phone width | ✅ |
| 2 | Programme page | visitor | top menu → **Programme** | 180-day journey, "Recommended / Finish sooner / Or take longer", then **Our programmes**: "Sanskrit Learning Programme" (₹151 one-time registration, **Register now**) and the demo "Spoken Sanskrit – Weekend Batch" (₹251 shown for information, **Registration closed**) | ✅ 🧪 |
| 3 | Registration journey | visitor | **Register now** → fill the steps (name, date of birth, phone/guardian, address, exam preference) | step-by-step validation; a Kannada/Devanagari name asks for the English spelling; minors need a guardian phone. **Do not submit** (it would create an account; e-mail confirmation on staging needs configuration) | ✅ form · ⏳ e-mail confirmation |
| 4 | Member dashboard | member (`loadtest+1`) | log in → `/app` | member ID LOAD0001, registration confirmed, progress, streak, XP/level, videos %, exam card | 🧪 |
| 5 | Chapter learning materials | member | **Learn** → chapter 1 "The Sanskrit Alphabet" | **Chapter Learning Materials** above the test: vowel chart image, "Open PDF" (study notes), Devanāgarī link. The draft and the disabled item are **not** shown | ✅ 🧪 |
| 6 | Chapter tests | member | chapter 1 → **Start test** → answer → submit | score, pass/fail against the pass mark, XP awarded once, retake allowed | ✅ |
| 7 | Daily challenges | member | **Challenges** → Daily | short timed set, result and XP | ✅ |
| 8 | Weekly challenges | member | **Challenges** → Weekly | longer set, result and XP | ✅ |
| 9 | Leaderboard and achievements | member | **Leaderboard** (week / all time), **Achievements** | ranked list of synthetic members; earned and locked badges | 🧪 |
| 10 | Final examination | member (`loadtest+7`) | **Final exam** | scheduled date and countdown, online/offline choice; online: START → 3-hour timer → paper → photo upload of answer sheets (max 15 pages) → SUBMIT | ✅ 🧪 (staging exam schedule) |
| 11 | Guru Dakshina | member | **Guru Dakshina** | explanation that it is optional and separate from the ₹151 fee; "Online contributions are being set up" (no test keys yet) | ⏳ payment |
| 12 | Pending member (fee gate) | member (`pending+2`) | log in | sent to the **₹151 registration** page; learning pages are blocked; "Pay ₹151 securely" button (needs test keys) | ✅ gate · ⏳ payment |
| 13 | Admin dashboard | admin | log in → `/admin` | overview: members, activity, tests, Guru Dakshina, charts | ✅ |
| 14 | Learning-material management | admin | **Learning materials** → chapter 1 | list with Published/Draft/Disabled; **Add material** (upload an image or PDF, or paste a link), **Save as draft** / **Publish**, move up/down, enable/disable, edit, delete with confirmation. Then refresh the member window: the change appears | ✅ |
| 15 | Programme management | admin | **Programme Management** | edit a programme, open/close registration, publish/unpublish, archive; the public Programme page reflects it within a minute. Fee type "Separate" is display-only (info box explains why) | ✅ |
| 16 | Member management | admin | **Members** → search → open a member | member table with progress; member detail; CSV export | 🧪 |
| 17 | Examination management | admin | **Final exam & dispatch**, **Exam schedules** | readiness requests, postal dispatch, schedules with dates | 🧪 |
| 18 | Results and evaluation | admin | **Evaluation & results** | answer-sheet viewer, marks/remarks, Excel template + dry-run import, publish | 🧪 |
| 19 | Payment records | admin | **Registrations & UIDs**, **Guru Dakshina** | registration status, receipt numbers, UIDs (synthetic, from the staging tests); manual cash confirmation with reference | 🧪 (no real payments) |
| 20 | Traffic-control preparation | admin | **Launch monitor** | completed / pending / recoverable registrations, current wave, 10-minute windows, failure rate with the 2 % pause rule, jobs, DB size and connections. Say: *"Traffic management and launch-capacity validation are in progress. Registration batching, rate-limit controls, retry protection and recovery mechanisms have been implemented and are undergoing further verification."* | ⏳ in progress |
| 21 | Payment-integration preparation | admin | **Registrations & UIDs**; show `docs/PAYMENT_INTEGRATION_STATUS.md` | order, verification, webhook, duplicate and recovery design. Say: *"Razorpay integration is prepared. Test-mode checkout, webhook verification and payment recovery are undergoing integration and validation."* | ⏳ in progress |

## Things not to show as working
- Real e-mail confirmation and password-reset e-mails (staging e-mail not configured).
- Any Razorpay checkout (no test keys yet) – show the gate and the "being set up" messages instead.
- Capacity numbers for 2,000 members – show the plan and the monitor, not a claim.
- Chapter content: the 12 chapters are starter placeholders; the real textbook content is entered by the organisation.

## After the demonstration
- Anything you created during the demo (materials, programmes) can stay or be deleted from the admin screens.
- Re-run `node scripts/seed_demo_materials.mjs` (with the staging variables) to reset the demo materials.
