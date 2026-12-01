# Go / No-go – Mythree

_Updated 1 Dec 2026, about 08:15 IST · branch `feature/professor-requirements` · staging only · production, billing, `main`, domain and deployments unchanged_

## Decisions (1 Dec 2026, demonstration readiness round)
| Decision | Result |
|---|---|
| **Progress demonstration** | **DEMONSTRATION GO WITH LIMITATIONS** |
| **Production launch** | **PRODUCTION NO-GO** |

**Why "go with limitations" for the demonstration:** all 28 features work on staging and pass their tests (`PROJECT_COMPLETION_STATUS.md`);
demo data is synthetic; admin permissions are verified at the database and on screen. The limitations, all disclosed in
`DEMONSTRATION_GUIDE.md`:
1. Your own admin login needs one 5-minute dashboard step (`REMAINING_OWNER_ACTIONS.md` #1) – until then the demo can use the staging test admin.
2. Member-side steps use existing synthetic test members (no new accounts, per your rule).
3. E-mail confirmation and any Razorpay checkout cannot be shown (no staging e-mail, no test keys).
4. The staging site runs on your laptop (http://localhost:4173); it is not hosted.

**Why production stays NO-GO:** no real e-mail sign-up, no Razorpay test checkout or signed webhook from Razorpay, no real backup/restore,
capacity not validated (500 requests at once overload the Free API pool), official accounts/domain on hold, and the production rollout is not approved.

| Item | Status 1 Dec | Evidence |
|---|---|---|
| Application features (28) | ✅ completed / ready for demonstration | `PROJECT_COMPLETION_STATUS.md` |
| Admin access + permissions | ✅ verified (21 admin functions refused to members, pending members and visitors; 403 on admin URLs; every admin menu page opens) · your login: owner step | `tests/db/admin_access.test.ts`, `tests/e2e/phases.spec.ts`, `REMAINING_OWNER_ACTIONS.md` |
| Regression | ✅ unit 116/116 · database 84/84 · screen 117 passed, 19 skipped by design (Turnstile without key, one desktop-only workflow) · SQL suites 4/4 · build OK · lint 0 errors | `docs/verification/unit-tests.log`, `db-tests.log`, `e2e-all.log`, `demo-readiness/` |
| Flaky admin screen test | ✅ fixed (in-app navigation instead of 5 cold reloads); 16/16 repeated alone; passes in the full run | `TRAFFIC_MANAGEMENT_STATUS.md` §6 |
| Traffic management | ⏳ **in progress** – protections in place, Launch monitor added; full wave run with real sign-up pending | `TRAFFIC_MANAGEMENT_STATUS.md` |
| Payments | ⏳ **in progress** – logic verified, same-order duplicate gap fixed (0015); test-mode checkout pending keys | `PAYMENT_INTEGRATION_STATUS.md` |
| Backup/restore | ⛔ script verified · backup **not generated** · integrity **not checked** · restore **not done** – needs `STAGING_DB_URL` | `BACKUP_RESTORE.md` |
| Staging e-mail, Auth limits, Turnstile | ⛔ owner steps | `REMAINING_OWNER_ACTIONS.md` |

Costs this round: **₹0** (nothing bought, no plan changed).

---
_Earlier entries below._

## Decision on 1 Dec 2026 (earlier round): **still NO-GO.**
The complete real flow (sign-up e-mail → confirmation → Razorpay test payment → member ID → recovery) has **not** run yet, and the real
backup/restore drill is blocked. New features (learning materials, programme management) are built and tested on staging and are **not** blockers.

| Item | 1 Dec status | Evidence |
|---|---|---|
| Chapter learning materials | ✅ built, staging tested | `docs/CHAPTER_LEARNING_MATERIALS.md` |
| Programme management | ✅ built, staging tested; ₹151 and Guru Dakshina unchanged | `docs/PROGRAMME_MANAGEMENT.md` |
| Regression | ✅ unit 113/113, DB 60/60, screen 108 passed + 1 flaky (passes 3/3 alone), lint 0 errors, build OK | `docs/verification/*.log` |
| Rollbacks 0012/0013 | ✅ rehearsed on staging (aborted transaction) | `docs/PRODUCTION_ROLLOUT.md` §8 |
| Invalid webhook signature | ✅ 401 on staging | `docs/RAZORPAY_TEST_MODE.md` §8 T6 |
| E-mail (staging) | ⛔ owner: Gmail SMTP with a separate test Gmail (recommended) or SMTP2GO | `docs/SMTP_SETUP.md` §6 |
| Razorpay test checkout (T1–T5, T7–T9) | ⛔ owner: test keys + webhook secret on staging | `docs/RAZORPAY_TEST_MODE.md` §2–3, §8 |
| Auth limits + Turnstile (staging) | ⛔ owner: record current values, enable Turnstile, then raise limits | `docs/TURNSTILE_SETUP.md` (last section) |
| Real pg_dump restore drill | ⛔ owner: `STAGING_DB_URL` secret (still missing at 08:15 IST); run 46553686188 stopped at *Check secret* | `docs/BACKUP_RESTORE.md` |
| Production admin + 0005–0013 rollout | 📄 instructions ready, nothing run | `docs/PRODUCTION_ROLLOUT.md` |

Costs (INR): nothing new this round – ₹0. The staging e-mail option recommended above is ₹0. For launch see §5/§6 below and `docs/LAUNCH_PLAN_BUDGET.md`.

---
_Report of 29 Nov 2026 follows (still valid)._

_29 Nov 2026, ~18:30 UTC · branch `feature/professor-requirements` · staging only · production, billing, `main` and deployments unchanged_

## Decision: **NO-GO (not yet).**
The database side and the wave schedule are well tested. **The real registration and payment journey has not passed yet** because three owner inputs
are missing: e-mail sending (domain + SMTP), Razorpay test keys, and raised staging Auth limits. A further owner input (`STAGING_DB_URL`)
blocks the backup test. **The 2,000-member launch is not fully verified.**
It becomes **GO** when R1–R6 below pass and the backup/restore drill is green.

## 1. What was tested, and how real it was
| Area | Real integration | Simulation / helper | Result |
|---|---|---|---|
| Password login (Supabase Auth `/token`) | ✅ real | – | 2,090/2,097 OK in the 14-wave run; 0 per-IP blocks |
| Registration status / order Edge Functions | ✅ real functions | Razorpay disabled on staging → `PAYMENTS_NOT_CONFIGURED` | 2,057–2,076 of ~2,081 OK |
| Member dashboard, registration record | ✅ real | – | 2,077/2,081 OK |
| Sign-up (account + profile + validation + pending status) | – | ⚠ staging helper doing the trigger's database work (no `/signup` call, no e-mail) | 2,097/2,100 OK |
| E-mail delivery + confirmation link | ❌ not tested | – | **blocked: no SMTP/domain** |
| Payment confirmation → member ID | – | ⚠ helper calling the same `mark_registration_paid` the webhook uses | 2,073/2,081 OK, 0 doubles |
| Razorpay test checkout + signed webhook | ❌ not tested | – | **blocked: no test keys** |
| Shared Wi-Fi sign-up limit (200 / 5 min) | ❌ not tested | – | **blocked: staging Auth limit must be raised in the dashboard** |
| Duplicate safety (accounts, orders, payments, receipts, IDs) | ✅ real database constraints | bursts via helpers | 0 duplicates in every test |
| Resuming incomplete registrations | ✅ real functions/constraints | – | all scenarios safe (§3) |
| Backup → isolated restore with `pg_dump` | ❌ not run | in-database drill passed earlier (33/33 tables) | **blocked: `STAGING_DB_URL` secret** |

## 2. Wave 10 stall – what happened and what changed
**Evidence (staging logs, 29 Nov 2026):**
- 10:58–11:05 UTC: the request rate was normal for a wave (≈ 300–400 requests/min, like waves 1–9).
- From 11:00:30, Postgres logged repeated *"still waiting for ShareLock on transaction … after 1000 ms"*, acquired after 1.1–5.8 s, and several *"canceling statement due to statement timeout"*.
- Supabase Auth logged ~50 *"unable to fetch records: context deadline exceeded"* at 11:04.
- A pg_cron job **failed to start** (*"job startup timeout"*, 11:04:00). The leaderboard job took 5.5 s instead of 0.3 s (11:05).
- Normal again from 11:05; waves 11–14 completed 146–150/150.

**Conclusion:**
- A ~5-minute slowdown of the shared free server. Even background jobs could not start, while our traffic was unchanged.
- Slow transactions turned the normal, brief row-lock wait between the two simultaneous payment confirmations (browser verify vs. webhook) into multi-second waits.
- Those waits ended in statement time-outs, holding connections and cascading.
- The root cause (CPU throttling or a noisy neighbour on shared hardware) cannot be seen from inside the project. It is a property of the Free/Nano tier.

**Improvements (branch + staging):**
1. **Migration 0011:** 3-second `lock_timeout` on `mark_registration_paid`, `mark_registration_failed`, `confirm_registration` and `assign_member_uid`.
   A waiting confirmation now gives up early instead of holding a connection for 8 s. The webhook answers 500 and Razorpay retries; the app retries.
2. **App:** `registration-order` and `registration-status` are now retried automatically (4 tries, 0.8–8 s backoff with jitter) on overload answers
   (timeouts, 5xx, `ORDER_IN_PROGRESS`, `STATUS_CHECK_FAILED`). Both are idempotent on the server. Unit-tested (108/108).
3. **Launch-day rule (unchanged):** pause the next wave if > 2 % of a wave fails; add a 15-minute gap after every 4 waves.
The improvements are verified for correctness. **Their effect during a real stall is not yet measured** (stalls cannot be produced on demand).

## 3. Resuming the 77 incomplete registrations from the 14-wave run
The run's test accounts were removed from staging after the integrity check, so each kind of incomplete state was recreated and resumed in
`tests/db/resume_suite.sql` (evidence: `docs/verification/pro-readiness/resume-suite.log`):
| Incomplete state seen in the run | Resume action | Result |
|---|---|---|
| Sign-up answer lost (account created, member saw a time-out) – 2–3 cases | member presses "Create account" again | second attempt rejected (unique e-mail) → **1 account**; member logs in and continues |
| Sign-up never reached the server – 2 cases | member signs up again | normal new registration |
| Payment step interrupted (order open) | member presses Pay again | **second open order refused** (0010); the existing order is re-used |
| Confirmation timed out before it was stored | retry / webhook / "Check payment status" | confirmed **once**, member ID assigned |
| Confirmation stored but the member never saw it (most of the 77) | replay by webhook, verify or status check | answered "already paid": **1 paid row, 1 receipt**, same member ID, 0 open orders left |
Final 14-wave database state before cleanup: 2,098 accounts = 2,098 profiles, 0 duplicate IDs, 0 double payments, 0 duplicate receipts, 0 members with two open orders.

## 4. Storage (final implementation)
Free plan = 1 GB of files (confirmed). Implemented on branch + staging (0011):
- 15-page cap enforced by the database and the exam room
- smaller photos (1,400 px, quality 0.65)
- quota and retention settings
- admin Overview warning at ≥ 70 % or when purges are overdue
- private bucket with own-folder uploads before the deadline
The organisation's 6-step retention procedure is in `docs/ANSWER_SHEET_STORAGE_PLAN.md` §8. Cloudflare R2 (10 GB free) remains the next step when sittings exceed ~400 per round.

## 5. Hosting
Vercel Hobby is for non-commercial use, and the ₹151 fee very likely makes Mythree commercial. Options (`docs/HOSTING_ALTERNATIVES.md`):
- **Vercel Pro**: ≈ ₹2,194/month incl. GST. Lowest risk, no changes.
- **Cloudflare Pages free**: lowest cost. Get Cloudflare's written OK on its card-data clause first, or use Razorpay's hosted payment page.
- GitHub Pages and Render free are not suitable.

## 6. What you need to do to reach GO (nothing will be done in production without your approval)
| # | Owner action (no secrets in chat) | Unblocks |
|---|---|---|
| 1 | Domain + SMTP on **staging** (SES guide: `docs/AMAZON_SES_SETUP.md`; for the test alone, SMTP2GO's free 1,000/month is enough) | real sign-up + e-mail confirmation |
| 2 | Razorpay **test** keys + webhook secret in staging's Edge Function secrets (`docs/RAZORPAY_TEST_MODE.md`) | real checkout + signed webhook |
| 3 | Staging → Authentication → Rate Limits: sign-ups/sign-ins **200 per 5 min**, token **500**, verification **200**, e-mails/hour **1,200** | shared-Wi-Fi test at the launch limits |
| 4 | GitHub secret **`STAGING_DB_URL`** (staging session-pooler URI) | backup + isolated restore |
| 5 | A Gmail test inbox for the `+tag` sign-ups (tell me only the address) | e2e script |
Prepared and waiting: `loadtest/registration-e2e.mjs` (real `/signup` → e-mail token → `/verify` → login → Razorpay test order → signed webhook ×2 → member ID),
the e2e runner account and helper on staging, and `.github/workflows/db-restore-drill.yml`.

**Test runs that must pass for GO** (`docs/LAUNCH_PLAN_BUDGET.md` §6):
- R1: shared IP with default limits (expect 429 after ~30)
- R2: one wave of 150 at launch limits, all fully activated
- R3: three waves on the 10-minute schedule
- R4: real Checkout in a browser, with success, failure and a tab closed during payment
- R5: duplicates (same email twice, two tabs, webhook sent twice)
- R6: recovery by reconciliation
- the restore drill, green
