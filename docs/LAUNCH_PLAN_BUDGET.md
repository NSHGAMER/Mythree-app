# Mythree launch plan within ₹1,000–₹2,500 per month

_29 Nov 2026 · branch `feature/professor-requirements` · nothing upgraded, purchased, configured in production, merged, deployed or deleted_
_Prices: official pages read 29 Nov 2026 · 1 USD = ₹92.97 (x-rates, 29 Nov 05:51 UTC) · "incl. GST" = +18 %_

## 0. Final recommendation (short)
1. **Do not buy Supabase Pro for the registration launch.** Launch on the **current Free plan**, with **custom SMTP**, **raised Auth limits**, **Turnstile**,
   and the **wave schedule in §4**. This fits the budget: about **₹1,100–1,250 in the launch month**, then about **₹100/month**.
2. **Before launch, prove it** with the end-to-end test in §6 on staging. Everything that test needs is free, apart from the domain and e-mail provider you need anyway.
3. Plan for **Pro by the first online exam** (or by the time the database nears 400 MB). Pro does **not** fit ₹2,500/month if 18 % GST is charged
   (minimum ₹2,743/month); it fits only if you can reclaim the GST (₹2,324/month before GST).
4. Production still sends e-mail through Supabase's built-in sender (2 e-mails/hour). **Fix this first**, whatever else you decide.

## 1. Production e-mail check (read-only)
- Production's Auth log for 28 Nov 2026 06:27 UTC shows a confirmation e-mail sent with `mail_from: noreply@mail.app.supabase.io`.
  That is the **built-in sender, so no custom SMTP is configured**. I changed nothing.
- In passing: production now has **2 member accounts** (the second was created on 28 Nov). The sign-up came from a local copy of the app
  (`referer: http://localhost:3000`) pointing at the production database. Using production from a local copy is risky; prefer staging.
  Both accounts are grandfathered (no retroactive fee) under the existing decision.
- Production has **no admin account** yet (admin allow-list is empty).

## 2. Proven vs assumed
| Statement | Status | Evidence |
|---|---|---|
| Built-in Supabase mailer blocks registration (2 e-mails/hour) | **Proven** | staging sign-up → `over_email_send_rate_limit`; Supabase docs |
| Production uses the built-in mailer | **Proven** (read-only log) | §1 |
| Default Auth limit is 30 sign-ups / 5 min **per IP** | **Proven** (docs + our 429s after ~30 sign-ins) | Supabase rate-limit docs; staging runs |
| Database never duplicates IDs, payments or receipts under 500–1,000 simultaneous registrations | **Proven on staging** | `docs/verification/pro-readiness/registration-invariants.md` |
| One open payment order per member (two tabs) | **Proven on staging** | 200 pairs → 0 doubles; index `registration_payments_one_open` on staging; migration 0010 in branch |
| Free/Nano serves 200 members doing full journeys at the same moment without errors | **Proven on staging** | journeys test, 29 Nov |
| Free/Nano handles 2,000 at the same second | **Disproven** (it overloads) | registration-burst 2,000 level |
| Free/Nano handles 2,000 registrations **in the wave schedule** | **Assumption**: each wave is ~1–3 % of measured capacity; **must be proven by §6** | – |
| Real e-mail confirmation, Razorpay test order + checkout, webhook activation at volume | **Not yet tested** (needs SMTP + Razorpay test keys) | script ready: `loadtest/registration-e2e.mjs` |
| Pro + Small would pass a 2,000-at-once test | **Assumption** (not testable without a paid organisation) | – |

## 3. Billing: why a Pro test must not happen in the current organisation (Supabase docs, 29 Nov)
- The plan is **per organisation**. Supabase bills each organisation separately, plans cannot be mixed in one organisation, and upgrading gives
  **all projects in it** the paid plan. Compute is then billed per project, per hour.
- Your only organisation ("NSHGAMER's Org", Free) contains **both production and staging**. **Upgrading it would put production on Pro
  and bill production's compute.**
- The free limit is **2 active free projects** across all organisations you own (you have 2).
- **Safe way to test Pro + Small without touching production:**
  - Option A (cleanest): create a **new organisation**, upgrade only it to Pro, and create a fresh test project there from the repository migrations plus test data.
  - Option B: **transfer `mythree-staging`** into that new Pro organisation (Free → Pro: no downtime), test, then transfer it back. Moving back to Free reduces compute to Nano, restarts it for about a minute, and removes add-ons. *A transfer has no undo.*
  - In both options production stays in the Free organisation, untouched.
- **Cost of a one-off Pro test:** the $25 fee is charged **upfront** when the organisation upgrades. Downgrading returns the unused part as **account credit,
  not a refund**. Compute is per hour (Small $0.0206/h, and the $10 credit covers Micro). One test month ≈ **$25–26 ≈ ₹2,330 (₹2,750 incl. GST)**, which is over the
  monthly budget as a one-off. That is another reason to prove the wave schedule on **Free** first (§6), which costs nothing extra.

## 4. The single launch schedule (replaces all earlier batch numbers)
| Setting | Value | Why |
|---|---|---|
| Wave size | **150 members** | below the 200 that Free/Nano served with 0 errors at the same moment |
| Wave length | members start within **5 minutes** (coordinator releases the link, students fill the form at their own pace) | ≈ 0.5 sign-ups/s, about 2–3 % of the measured database capacity (18–31 registrations/s) |
| Gap | a new wave every **10 minutes** | the 5-minute Auth window has fully refilled before the next wave |
| Total | 2,000 members = **14 waves ≈ 2 h 20 min** | – |
| Supabase Auth → Rate limit for **sign-ups/sign-ins** (per IP, 5 min) | **200** (default 30) | a whole wave of 150 may share one college IP, with headroom for retries and resends |
| Rate limit for **token** (login + refresh, per IP, 5 min) | **500** (default 150) | 150 logins + refreshes from earlier waves on the same Wi-Fi |
| Rate limit for **e-mail verification** (per IP, 5 min) | **200** (default 30) | link clicks from the same Wi-Fi |
| Rate limit for **sending e-mails** (project, per hour) | **1,200** (default 30 after custom SMTP) | max 6 waves/hour × 150 + resends |
| E-mail provider capacity | ≥ 2,000 on launch day | SES (production access) or SMTP2GO Starter |
| Turnstile | **on** for the launch | compensates for the higher per-IP limits |
| Payment step | members pay right after confirming e-mail; no batching needed | ≤ 150 orders spread over 5–15 minutes = < 1 Edge Function call per second (measured safe: ~200 within 2 s) |
| After launch (+7 days) | restore limits to sign-up 60, token 300, e-mail per hour 300 | keep abuse protection |

## 5. Can each part be done within ₹1,000–₹2,500/month?
| Item | Cost | Within budget? |
|---|---|---|
| Supabase **Free** (production + staging) | ₹0 | ✅ |
| Custom domain for e-mail (needed by every provider) | a few hundred ₹/year (estimate – check registrar) | ✅ |
| **Amazon SES** for launch e-mails | ≈ ₹20–60 for 2,000–3,000 e-mails (needs production access, up to 96 h) | ✅ |
| *or* **SMTP2GO Starter** for the launch month | $10 ≈ ₹930 (₹1,097 incl. GST); free plan (1,000/month) afterwards | ✅ |
| Cloudflare Turnstile | ₹0 | ✅ |
| Razorpay | no monthly fee; per-payment fees are deducted from collections (check your Razorpay agreement) | ✅ (not from budget) |
| Nightly backups (GitHub Actions) | ₹0 | ✅ |
| Vercel Hobby | ₹0 – **but Vercel's Hobby plan is for non-commercial personal use**. A site that collects fees may need **Vercel Pro ($20 ≈ ₹2,194/month incl. GST)**. Please check Vercel's terms for your case. | ✅ now / ⚠ possible |
| Supabase Pro + Micro | $25 ≈ ₹2,324 (₹2,743 incl. GST) | ❌ with GST, ✅ only without GST |
| Supabase Pro + Small | ₹2,789 (₹3,291 incl. GST) | ❌ |
| One-off Pro launch test (separate organisation) | ≈ ₹2,750 incl. GST (credit, not refund, on downgrade) | ❌ in the same month as other costs |
| **Recommended launch month total** | **≈ ₹1,100–1,250** (SMTP2GO + domain), or **≈ ₹100–150** with SES | ✅ |

**What the Free plan cannot do for long** (Supabase docs for Free: 500 MB database, 1 GB files, 5 GB egress, 50,000 MAU, pause after 1 week without activity,
1-day logs, no daily backups):
- **Files:** answer-sheet photos for an online exam of 1,000 members take ≈ 1.6 GB, which is over the **1 GB** limit. Before the first online exam:
  purge sheets after evaluation and run exams in smaller batches, or move to Pro.
- **Database:** ≈ 0.1 GB at launch, growing to ≈ 0.6 GB if all 2,000 members complete every test and challenge. That passes **500 MB**
  within months. Trim the stored answer reviews (planned optimisation) or move to Pro.
- **Backups:** Free has no daily backups. The GitHub backup workflow must be switched on (needs your two secrets).

## 6. End-to-end launch test on staging (free) – prepared, not yet run
**Prerequisites, all on staging, all free (domain and SMTP excepted):**
1. Custom SMTP on staging (`docs/SMTP_SETUP.md`). SMTP2GO's free 1,000 e-mails/month is enough for these tests.
2. Razorpay **test** keys and webhook secret in staging's function secrets (`docs/RAZORPAY_TEST_MODE.md`).
3. Staging Auth rate limits first at their **defaults** (test R1), then at the §4 launch values.
4. A test Gmail inbox you own (sign-ups use `you+mythree-e2e-…@gmail.com`, so all mail lands with you and nothing bounces).
5. I seed the `e2e-runner@mythree.test` account and apply `scripts/staging_e2e_helpers.sql` (staging only; it lets the script read the confirmation token,
   because opening 600 e-mails by hand is impractical). The confirmation itself goes through the real `/auth/v1/verify`.

| Run | What | Pass criteria |
|---|---|---|
| R1 shared Wi-Fi, default limits | 60 sign-ups from one machine (= one IP) in 5 min | first ~30 succeed, then HTTP 429; the app shows "Too many requests…", keeps the form, and succeeds after the window; no half-created accounts |
| R2 one wave, launch limits | `E2E_WAVES=1 E2E_WAVE_SIZE=150` | 150/150 fully activated: sign-up → e-mail → verify → login → Razorpay test order → webhook → member ID; 0 duplicate IDs; every step p95 < 3 s |
| R3 three waves on schedule | `E2E_WAVES=3` (450 members, 10-minute gaps) | as R2, plus e-mail delivery delay p95 < 2 min (provider dashboard) |
| R4 real Checkout | Playwright on the real Razorpay test Checkout, 5 × `success@razorpay`, 2 × `failure@razorpay`, 1 tab closed before verify | 5 confirmed via browser verify, 2 stay pending with a clear message, closed-tab member confirmed by webhook or "Check payment status" |
| R5 duplicates | same e-mail twice, two tabs pressing Pay, webhook delivered twice | one account, one order, one confirmation |
| R6 recovery | stop the webhook (wrong secret) for 5 members | the reconciliation job (≤ 10 min) or "Check payment status" activates them |

Script: `loadtest/registration-e2e.mjs` (webhook mode for R2/R3). Results go to `loadtest/results/` and then into this document.
**Only after R1–R6 pass may we say "2,000 registrations in the launch schedule are supported".** Even then, 2,000 at the same second stays unsupported on Free.

## 7. Launch checklist
**T–14 days**
- [ ] Buy/choose the domain; create the e-mail provider account (SES: request production access now)
- [ ] Add the GitHub backup secrets; confirm one green backup run
- [ ] Add an admin e-mail to the admin allow-list (production has no admin)
- [ ] Approve the production rollout of the branch (`IMPLEMENTATION_REPORT.md` §5), staging first

**T–7 days (staging)**
- [ ] SMTP on staging, Razorpay test keys, Turnstile keys on staging
- [ ] Run R1–R6 (§6); fix anything that fails; I update this document with the results

**T–3 days (production, each step with your approval)**
- [ ] Production rollout (migrations 0005–0010, functions, frontend), maintenance mode during the switch
- [ ] Production SMTP + e-mail templates + Auth URLs; Turnstile keys; Razorpay **live** keys + live webhook
- [ ] One real ₹151 payment by you, then refund it in the Razorpay dashboard (live check)

**Launch day**
- [ ] Raise Auth limits to the §4 values; check the e-mail rate limit is 1,200/hour
- [ ] Warm the functions (open the registration page once, 5 minutes before wave 1)
- [ ] Run the waves: 150 per wave, 5-minute release, one every 10 minutes; a coordinator per college
- [ ] Watch: Supabase Auth logs (429s, mail errors), the provider dashboard (bounces), Admin → Registrations (pending vs confirmed), Admin → system health
- [ ] Stop rule: pause the next wave if > 2 % of a wave fails, or e-mail delay > 5 min

**T+1 to T+7**
- [ ] Contact members still *pending*: "Check payment status" usually completes them; reconciliation runs every 10 minutes
- [ ] Restore Auth limits (§4); review costs; keep the SMTP plan or drop to free tier

## 8. Rollback plan
| Problem during launch | Action | Data impact |
|---|---|---|
| E-mails delayed / failing | pause waves; check the provider dashboard and Supabase Auth logs; switch to the backup SMTP credentials (keep a second provider's free account ready); members use "Resend verification e-mail" | none |
| Many HTTP 429 | slow the waves (e.g. 100 per wave) or raise the limit; Turnstile stays on | none – the form is kept |
| Payments failing | pause; members can pay later ("Check payment status" + reconciliation recover captured payments) | none – never double charged (one open order, one paid row) |
| Website bug after the rollout | Vercel → Deployments → previous production → **Instant Rollback** (seconds) | none |
| Database problem after the rollout, **before** real payments | rollback scripts `supabase/rollback/…0010 → …0005` (rehearsed on staging) | removes new data – only before go-live |
| Database problem **after** real payments | **do not run rollback scripts** (they delete payment records); fix forward; restore from backup only as last resort | – |
| Abort the launch | Admin → Settings → maintenance mode; announce a new date | none |

## 9. Branch verification of migration 0010 (item 8)
- Branch: `supabase/migrations/20261129000010_one_open_registration_order.sql` (after 0009), rollback `supabase/rollback/20261129000010.down.sql`, function change in
  `supabase/functions/registration-order/index.ts` (handles the unique-index conflict → returns the existing order or `ORDER_IN_PROGRESS`).
- Staging: migration history lists `20261129000010_one_open_registration_order`; index `registration_payments_one_open` = `UNIQUE (user_id) WHERE status = 'created'`;
  `registration-order` deployed as version 2. 46/46 database tests passed after it was applied.
- Note: staging's migration history also lists the separate fix-ups applied during testing. Production will apply the **consolidated** branch files 0005–0010 in order,
  which already contain those fixes (as rehearsed on staging on 27 Nov).
