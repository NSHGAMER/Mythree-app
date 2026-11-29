# Mythree – launch readiness (Supabase Free, custom SMTP, Turnstile, registration waves)

_29 Nov 2026 · branch `feature/professor-requirements` · staging only · production, billing, `main` and deployments unchanged_
_Prices from official pages read 29 Nov 2026 · 1 USD = ₹92.97 · "incl. GST" = +18 %_

## 1. Status of every requirement
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | 14 waves × 150 members, 10-minute intervals | **Done – 2,023 / 2,100 fully activated (96.3 %)** | §2; `docs/verification/pro-readiness/wave-simulation-1795952658631.json`, `wave-simulation-run.log` |
| 2 | Complete flow incl. real Auth sign-up, e-mail delivery/confirmation, Razorpay test payment, signed webhook | **Partly done** – login, registration functions, payment confirmation path, member-ID activation and dashboard tested for real. **Pending:** real `/signup` + e-mail (needs custom SMTP) and real Razorpay checkout + signed webhook (needs test keys) | script ready: `loadtest/registration-e2e.mjs` |
| 3 | E-mail can sustain 900/hour with retry headroom | **Pending confirmation** – the rate is easily within SES limits (0.25/s needed vs 1/s default), but the **daily quota** must be raised after SES production access; cannot be confirmed before the AWS account/domain exist | `docs/AMAZON_SES_SETUP.md` §5 |
| 4 | Vercel Hobby non-commercial restriction | **Done (assessment)** – a mandatory ₹151 fee is very likely commercial use; budget Vercel Pro (≈ ₹2,194/month incl. GST) or a free host that allows commercial use before the fee goes live | `docs/VERCEL_HOBBY_ASSESSMENT.md` |
| 5 | Amazon SES guide (domain, SPF, DKIM, DMARC, sandbox, limits) | **Done** | `docs/AMAZON_SES_SETUP.md` |
| 6 | 1 GB storage limit + private answer-sheet plan | **Done** – limit confirmed (Free: 1 GB, 50 MB per file); plan: batches ≤ 250 + purge on Free, Cloudflare R2 (10 GB free, private, pre-signed URLs) next | `docs/ANSWER_SHEET_STORAGE_PLAN.md` |
| 7 | Production admin + deployment steps 0005–0010 | **Done (written, not executed)** – production has 0 admins; exact SQL and order; CLI pitfall documented | `docs/PRODUCTION_ROLLOUT_STEPS.md` |
| 8 | Actual backup + restoration test | **BLOCKED** – workflow `.github/workflows/db-restore-drill.yml` is ready (real `pg_dump` → isolated PostgreSQL 17 on GitHub's runner → per-table row count + checksum comparison) but needs the `STAGING_DB_URL` GitHub secret (§5). The earlier in-database drill passed 33/33 tables | `docs/verification/backup-restore-drill.md` |

## 2. 14-wave simulation (staging, Supabase Free / Nano, 29 Nov 2026 09:28–11:44 UTC)
**Schedule:** 14 waves × 150 members, each wave released over 5 minutes, a new wave every 10 minutes, **all traffic from one IP** (like one college Wi-Fi), Auth limits at their **default** values.

**Per member, in order:**
1. Sign-up (staging helper doing the same database work as Auth `/signup`)
2. **Real** password login
3. **Real** `my_registration` → pending
4. **Real** `registration-status`
5. **Real** `registration-order` (staging answers `PAYMENTS_NOT_CONFIGURED`, which is correct without keys)
6. Payment captured: webhook + verify racing (staging helper calling the same `mark_registration_paid` the webhook uses)
7. **Real** `registration-status` → confirmed + member ID
8. **Real** dashboard

| Wave | Fully activated | | Wave | Fully activated |
|---|---|---|---|---|
| 1 | 149/150 | | 8 | 150/150 |
| 2 | 149/150 | | 9 | 150/150 |
| 3 | 150/150 | | **10** | **83/150** |
| 4 | 150/150 | | 11 | 146/150 |
| 5 | 150/150 | | 12 | 150/150 |
| 6 | 148/150 | | 13 | 150/150 |
| 7 | 150/150 | | 14 | 148/150 |

| Step | OK | p50 | p95 | p99 | Failures |
|---|---|---|---|---|---|
| sign-up (DB) | 2,097/2,100 | 62 ms | 4.4 s | 22.8 s | 1 statement time-out, 2 client time-outs |
| login (real Auth) | 2,090/2,097 | 146 ms | 1.8 s | 30.9 s | 7 × 504 |
| registration-order (real function) | 2,057/2,081 | 127 ms | 9.4 s | 55.6 s | 17 time-outs, 7 × 401 |
| payment confirmation (webhook path) | 2,073/2,081 | 63 ms | 4.2 s | 23.3 s | 7 statement time-outs |
| registration-status → confirmed | 2,073/2,081 | 116 ms | 2.3 s | 19.8 s | – |
| dashboard | 2,077/2,081 | 62 ms | 2.2 s | 21.7 s | – |
| HTTP 429 (per-IP Auth limit) | **0** | | | | 2,100 logins in 2 h 16 min stayed under 150 per 5 min |

**Database state afterwards** (checked with SQL):
- 2,098 accounts = 2,098 profiles, so no half-created accounts.
- 2,078 confirmed, 2,078 distinct member IDs (4 needed a collision suffix), 210 English-spelling IDs and 232 minors with a guardian phone.
- 0 paid twice, 0 duplicate receipts, 0 members with two open orders, 0 duplicate member IDs in the whole database.
- 20 members were left *pending*. They can recover with "Check payment status" or by retrying.

**Wave 10 incident:** between 11:00 and 11:04 UTC, Supabase Auth logged ~50 `context deadline exceeded` errors and Postgres logged
statement time-outs, then the server recovered without intervention. The exact cause was not determined; it is consistent with the free
server's shared CPU being throttled after ~90 minutes of continuous load. **This is the main residual risk of launching on Free.**
Mitigations: the launch-day stop rule (pause the next wave if > 2 % of a wave fails), and 15-minute gaps after every 4 waves.

## 3. What is proven, what is assumed, what is pending
| Statement | Status |
|---|---|
| The database keeps registrations, member IDs, payments and receipts consistent through 2,100 registrations in waves (and through 500–1,000 at once) | **Proven** |
| The wave schedule completes ~96 % of members end-to-end on Free with default Auth limits from one IP; every failure left a recoverable state | **Proven** (excluding real sign-up e-mail and Razorpay) |
| A single college IP does not hit the per-IP **login** limit at 150 members per 5 minutes | **Proven** |
| A single college IP stays within the per-IP **sign-up** limit (30 per 5 min default) | **Not tested** – real `/signup` needs SMTP. With 150 sign-ups per 5 min from one IP it **will** exceed the default; it must be raised to 200 (configuration, not code) |
| Custom SMTP delivers 900 confirmation e-mails per hour | **Pending** (needs domain + SES production access with a raised daily quota) |
| Razorpay test checkout + signed webhook activate members | **Pending** (needs test keys) |
| 2,000 registrations at the same second | **Not supported on Free** (earlier tests) |

## 4. Costs and budget (₹1,000–₹2,500 per month)
| Item | ₹/month incl. GST | Needed? |
|---|---|---|
| Supabase Free (production + staging) | 0 | yes |
| Domain (needed for any e-mail provider) | ≈ 50–100 (a few hundred ₹ a year; check your registrar) | yes |
| Amazon SES (≈ 3,000 e-mails in the launch month) | ≈ 35–55 | yes (or the next row) |
| *alternative:* SMTP2GO Starter (launch month only) | ≈ 1,097 | only if SES is not ready in time |
| Cloudflare Turnstile | 0 | yes |
| Cloudflare R2 for answer sheets (≤ 10 GB) | 0 | before larger online exams |
| GitHub Actions backups | 0 | yes |
| **Vercel** | Hobby 0 – **but likely not allowed once the ₹151 fee is live**; Pro ≈ 2,194 | decision needed |
| Razorpay | no monthly fee; per-payment fees are deducted from collections | – |
| **Total with SES + Vercel Pro** | **≈ ₹2,280–2,350** | ✅ inside ₹2,500 |
| Total with SES + a free static host allowing commercial use | ≈ ₹85–155 | ✅ |
| Total with SMTP2GO + Vercel Pro | ≈ ₹3,340–3,390 | ❌ |
| Supabase Pro (Micro) | ≈ 2,743 | ❌ with GST (not needed for registration) |

## 5. Blocked: backup + restore test – what you need to do (no secrets in chat)
1. Supabase dashboard → project **mythree-staging** → **Connect** → **Session pooler** → copy the connection URI.
   If you do not know the staging database password: **Project Settings → Database → Reset database password**, on staging only.
2. GitHub → **NSHGAMER/Mythree-app → Settings → Secrets and variables → Actions → New repository secret**:
   name **`STAGING_DB_URL`**, value = the URI with the password filled in.
3. Tell me in the thread that it is done (not the value). I then push `.github/drills/restore-drill.txt`, which starts the workflow on this branch.
   The workflow refuses to run unless the URI points at staging. The result appears in the GitHub Actions run summary and I copy it into this report.

## 6. Remaining blockers before production (all owner actions; nothing will be done without approval)
1. Domain + SES (production access, daily quota ≥ 5,000) – or another SMTP provider.
2. Razorpay test keys on staging → run `loadtest/registration-e2e.mjs` (real `/signup` + e-mail + checkout + webhook), including the shared-IP run with the default sign-up limit.
3. `STAGING_DB_URL` secret → backup/restore test.
4. Decision on Vercel Hobby vs Pro or another host before the fee goes live.
5. Approval of `docs/PRODUCTION_ROLLOUT_STEPS.md` (migrations 0005–0010, functions, admin account).
