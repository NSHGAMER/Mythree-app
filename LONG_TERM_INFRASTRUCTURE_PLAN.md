# Long-term infrastructure plan – Supabase Pro launch readiness

_29 Nov 2026 · prepared on branch `feature/professor-requirements` · **nothing has been upgraded, purchased, deployed or migrated**_

Planning inputs from the owner: ~5,000 registrations at launch, peak **1,000–1,500 members simultaneously**, long-term growth to lakhs.
All prices are from supabase.com/pricing and the Supabase docs (*Compute and Disk*, *Manage your usage – Compute*, *Cost control*,
*Billing on Supabase*) read on 29 Nov 2026. All measurements are from the free staging project `mythree-staging` (Nano compute).
**No Pro project was tested** – Pro numbers below are estimates until the test plan in §6 is run with your approval.

---

## 1. Monthly cost – Supabase Pro

### 1.1 Price list (USD, 29 Nov 2026)
| Item | Pro |
|---|---|
| Plan | $25 / month, includes **$10 compute credit** per month (covers one Micro) |
| Micro | $0.01344/h ≈ **$10**/month · shared CPU · 1 GB RAM · 60 direct DB connections · 200 pooler clients |
| Small | $0.0206/h ≈ **$15**/month · shared CPU · 2 GB · 90 / 400 |
| Medium | $0.0822/h ≈ **$60**/month · shared CPU · 4 GB · 120 / 600 |
| Large (reference) | $0.1517/h ≈ **$110**/month · **2 dedicated vCPU** · 8 GB · 160 / 800 |
| Database disk | 8 GB included, then $0.125/GB (gp3) |
| Egress | 250 GB included, then $0.09/GB (cached egress: 250 GB, then $0.03/GB) |
| File storage | 100 GB included, then ~$0.021/GB |
| Monthly active users (Auth) | 100,000 included, then $0.00325/MAU |
| Edge Function invocations | 2 million included, then $2 per million |
| Daily backups | included, kept 7 days |
| Point-in-time recovery (optional) | $100/month per 7 days retention |
| Pausing | paid projects are **not** paused for inactivity |

### 1.2 Monthly totals for Mythree
`Total = $25 plan + compute − $10 credit + overages`

| Scenario | Micro | Small | Medium | Overages expected | Notes |
|---|---|---|---|---|---|
| **Launch: 5,000 members** | **$25** | **$30** | **$75** | **$0** (DB ≈ 1.5 GB of 8, files ≤ 4 GB of 100, egress ≈ 7 GB of 250, MAU 5,000 of 100,000) | + $100 if PITR is wanted |
| 1 lakh members | – | $32 | $77 | disk ≈ +$2 (≈ 25 GB); MAU within 100k if ≤ 1 lakh sign in per month | Large ($125) likely needed for peaks |
| 3 lakh members, all active monthly | – | – | ≈ $733 | MAU +$650; disk +$8; egress within quota | compute above Large probably needed (price not quoted here) |
| 10 lakh members, all active monthly | – | – | – | MAU ≈ **+$2,925**; disk ≈ +$30; egress ≈ +$40 | at this size MAU pricing dominates – see §8 |

Rounded; GST/taxes not included. Compute is billed per hour (partial hours count as full hours) and is **not** limited by the spend cap.

## 2. Storage estimate from the real schema
Measured average row sizes on staging (`pg_column_size`, 29 Nov 2026):
| Table | Bytes/row | Rows per member (180-day programme) |
|---|---|---|
| `auth.users` + `auth.identities` | 527 + 265 | 1 + 1 (+ sessions/refresh tokens ≈ 4 KB) |
| `profiles` | 224 | 1 |
| `test_attempts` (stores answers + review JSON) | **1,562** | ≈ 60 (30 chapters × 2 attempts) |
| `challenge_instances` (daily/weekly, review JSON) | **1,345** | ≈ 103 at 50 % participation (180 daily + 26 weekly possible) |
| `xp_events` | 107 | ≈ 200 |
| `chapter_progress` | 94 | 30 |
| `video_progress` | ≈ 160 | ≈ 30 |
| `registration_payments`, `exam_*`, `exam_results` | 117–219 | ≈ 5 |
| `audit_log`, `leaderboard_snapshot` | 135 / 116 | ≈ 7 |

Per member: **≈ 400 KB** (fully active, incl. ≈ 50 % index overhead), **≈ 30 KB** (registered, little activity). With 60 % active members ≈ **250 KB average**.

| Members | Database | Answer-sheet files per exam cycle (50 % online, ≈ 8 compressed pages ≈ 1.6 MB each) |
|---|---|---|
| 5,000 | **≈ 1.3–2 GB** (8 GB included) | ≈ 4 GB (100 GB included; purge after evaluation) |
| 1 lakh | ≈ 25 GB | ≈ 80 GB → must purge each cycle |
| 5 lakh | ≈ 125 GB | ≈ 400 GB → archive outside Supabase |
| 10 lakh | ≈ 250 GB | ≈ 800 GB → archive outside Supabase |

`test_attempts` and `challenge_instances` are ≈ 85 % of the per-member size because every attempt keeps the full review.
**Recommendation (before lakhs):** keep the review only for the latest attempt per chapter/period and archive older answer JSON
after 90 days → ≈ 60–70 % smaller database. Videos are on YouTube, so they cost no Supabase storage or egress.

## 3. Connection pooling, indexes, caching and database performance
| Finding | Evidence | Action |
|---|---|---|
| The app opens **no direct Postgres connections**. Browser and Edge Functions use the Data API (PostgREST), Auth and Storage services, which keep their own small pools. | `pg_stat_activity` sampled every 2 s during the journey test: PostgREST used **11** connections, Storage ≤ 16, total ≤ **41 of 60** even at 2,000 virtual users; ≤ 21 active; **0 lock waits** | Pooler client limits (200–800) matter only for future direct tools (BI, migrations, backups). No change needed. |
| The database itself is fast. | Inside Postgres: `my_dashboard` **2.6 ms**, `my_exam` 0.5 ms, `my_videos` 0.2 ms, `leaderboard` 0.7 ms per call | The limit under load is the CPU of the shared instance (Data API + Auth + Postgres), not SQL. |
| Bottleneck under bursts = shared CPU (Nano). | The 2-second sampler job itself fell behind (13 of 17 expected samples at 200 users, 142 of 222 at 1,000) while connections stayed low | Bigger compute; **dedicated CPU starts at Large**. |
| Edge Functions are the slowest step (p95 ≈ 16 s at 200 users). | each call does an Auth lookup (`auth.getUser`) plus 2–4 Data API calls | Verify the JWT locally in functions (the gateway already validated it) and merge DB calls into one RPC → fewer internal requests. |
| Leaderboard refresh grows with members. | 27.6 ms for 306 members → ≈ 9 s at 1 lakh, every 5 min | incremental refresh (only members with new XP) before ~50k members |
| 6 foreign keys without an index (`challenge_instances.set_id`, `leaderboard_snapshot.user_id`, `profiles.exam_schedule_id`, `result_imports.schedule_id`, `video_lessons.chapter_id`, `video_progress.video_id`). | Supabase performance advisor | add the 6 indexes in a small migration (not created yet – needs your go-ahead) |
| 14 "unused" indexes (admin search, FAQ search). | advisor | expected on a test project; keep (admin search needs them) |
| Response sizes are small. | dashboard 7.8 KB, leaderboard 6.5 KB, others < 1 KB (uncompressed; gzip on) | keep the 30–60 s browser cache already in `src/lib/cache.ts` |
| Caching in the app. | shared request cache, in-flight de-dup, settings/FAQ cache, snapshot leaderboard | for exam day: pre-load the paper URL and pause leaderboard/challenge refresh |

## 4. Member-journey test on the free staging project (29 Nov 2026, 01:04–01:43 UTC)
Script `loadtest/journeys.mjs`, raw results `docs/verification/pro-readiness/journeys-1795916684722.json`, connection samples
`docs/verification/pro-readiness/db-connection-samples.json`.

**What each virtual member did** (0.5–1.5 s between steps): dashboard → registration status (RPC + `registration-status` function) →
payment step (`registration-order` function) → exam room → **exam START** → **answer-sheet upload** (≈150 KB to Storage) + page registration.
"N simultaneous users" = N members **all starting within 10 seconds** and active together (much harsher than "N per minute").
Uploaded test files were deleted afterwards (4,524 removed).

| Simultaneous users | Requests | OK | Error rate | p50 | p95 | p99 | Throughput | Peak in flight | Max DB connections |
|---|---|---|---|---|---|---|---|---|---|
| **200** | 1,600 | **1,600** | **0 %** | 95 ms | 5.8 s | 15.7 s | 45.7 req/s | 81 | 34 / 60 |
| 500 | 4,000 | 3,010 | 24.8 % | 41 s | 60 s (timeout) | 60 s | 12.9 req/s | 500 | 40 / 60 |
| 1,000 | 7,628 | 753 | 90 % | 60 s | 60 s | 60 s | 17.2 req/s | 1,000 | 41 / 60 |
| 1,500 | 11,983 | 1,531 | 87 % | 60 s | 60 s | 60 s | 27.1 req/s | 1,500 | 33 / 60 |
| 2,000 | 15,713 | 1,749 | 89 % | 60 s | 60 s | 60 s | 35.1 req/s | 2,000 | 40 / 60 |

Per step at 200 users (p50 / p95): dashboard 61 ms / 119 ms · exam START 62 ms / 6.8 s · upload 160 ms / 402 ms ·
page registration 62 ms / 9.3 s · `registration-status` 117 ms / 15.6 s · `registration-order` 118 ms / 15.7 s.
Errors from 500 users up: client time-outs after 60 s (the Data API stopped answering in time), some 504, HTTP 429 and 544 from Storage at ≥ 1,000.
Notably **Storage uploads kept working** (500/500 at 500 users) while the Data API was saturated.

Not measured (needs the owner – see §6): **CPU and memory utilisation** (requires the service-role metrics endpoint or the dashboard's
*Reports* page; the exact test windows above can be looked up there), real **registration sign-ups** (each would send a real
confirmation e-mail – not done), real **payments** (no Razorpay keys yet). Limits of the test: one client PC, and only 16 real sessions
(Supabase Auth allows ~30 sign-ins per 5 min per IP; the second batch hit that limit), shared by all virtual members.

Earlier, gentler result for comparison (`loadtest/RESULTS.md`): **1,000 members within one minute** – 0 errors, p95 0.07–0.11 s.

### What this means for 1,000–1,500 simultaneous members
- On Free/Nano, Mythree handles ≈ **200 members acting at the same moment** without errors, and ≈ 1,000 members per minute comfortably.
- 1,000–1,500 members *truly at the same moment* (e.g. everyone pressing START at 10:00:00) will **not** work on Nano and is
  **unproven on Micro/Small/Medium** (shared CPU). It needs the Pro test in §6; Large (dedicated CPU) is the likely candidate
  for exam days, with Medium for normal days.
- The cheapest protection is in the design: open the exam entry window for 15–30 minutes instead of one instant (members then
  arrive over minutes, which the per-minute test shows is fine), stagger batches, and reduce Edge-Function work (§3).

## 5. Pro limits, spend cap and what happens at the limits
| Limit | What happens | Spend cap ON (default on Pro) | Spend cap OFF |
|---|---|---|---|
| **Compute (CPU/RAM)** | requests queue, slow down, then time out (as in §4) | **not covered** – no automatic upgrade; you change compute size manually (short restart) | same |
| Direct DB connections (60/90/120/160) | new direct connections refused | not covered | same |
| Database disk (8 GB incl.) | grows beyond 8 GB | disk size is on the covered list: **usage beyond the quota is disallowed** until the next cycle (for a database this can mean writes stop – confirm exact behaviour with Supabase before launch) | billed $0.125/GB |
| Egress (250 GB) | | further egress disallowed until next cycle → API/file downloads fail | billed $0.09/GB |
| File storage (100 GB) | | new uploads disallowed → **answer-sheet uploads would fail** | billed ≈ $0.021/GB |
| MAU (100,000) | | additional members cannot be served by Auth that cycle → **new sign-ins blocked** | billed $0.00325/MAU |
| Edge Function invocations (2 M) | | further calls disallowed → **registration/payment functions stop** | billed $2/million |
| Fair use | consistently exceeding quotas | Supabase may restrict the project | – |
| Not covered by the cap at all | compute, read replicas, branching, custom domain, extra IOPS/throughput, IPv4, log drains, PITR | billed regardless | billed |

**Recommendation:** keep the spend cap **ON at launch** (5,000 members are far inside every quota), set billing alerts, and switch
it **OFF before** MAU approaches 100,000 or file storage 100 GB – otherwise sign-ins or exam uploads could be blocked mid-cycle.

## 6. Load-test plan for Pro (to run only after you approve a Pro staging project)
1. **Environment:** a Pro *staging* project (copy of `mythree-staging`, same region ap-south-1), never production. Run each size for
   ~2 hours: Medium first, then Large if Medium fails; Small only if Medium passes easily. Estimated cost of the test: Pro $25 + a few
   dollars of hourly compute (compute is billed per hour).
2. **Prerequisites:** raise staging Auth sign-in rate limits (Authentication → Rate limits) or pre-create sessions slowly; use 300 test
   accounts; Razorpay **test** keys for the payment step; Turnstile off on staging; give me read access to metrics (Supabase *Reports*
   or the metrics endpoint) so CPU/memory can be recorded.
3. **Load generators:** 3–4 machines/regions (or a cloud runner) so the client is not the bottleneck; same `loadtest/journeys.mjs`
   plus a **sign-up + payment** journey using test-mode keys and a capture-all test mailbox (no real e-mails).
4. **Levels:** 200, 500, 1,000, 1,500, 2,000 simultaneous users (start within 10 s), each held 5 minutes; plus 1,000/2,000/5,000 members
   per minute; plus a 30-minute soak at 1,000 simultaneous; 3-minute pause between levels.
5. **Record:** p50/p95/p99 per step, throughput, error rate by status (429/5xx/time-out), DB connections (sampler), CPU %, memory %, disk
   IO, Data API and Auth latency from Reports.
6. **Pass criteria:** reads p95 < 1 s, writes/START p95 < 2 s, uploads p95 < 5 s, Edge Functions p95 < 3 s, errors < 0.5 %, CPU < 80 % sustained.
7. **Deliverable:** the same tables as §4 per compute size, and the smallest size that passes 1,500 simultaneous users.

## 7. Launch readiness checklist (Pro)
- [ ] Owner approves the Pro plan and compute size (after §6).
- [ ] Upgrade production project to Pro (keeps data, no migration).
- [ ] Apply the approved rollout (`IMPLEMENTATION_REPORT.md` §5).
- [ ] Billing alerts; spend cap ON; PITR decision.
- [ ] Custom SMTP for Auth e-mails (5,000 confirmation e-mails in a few days).
- [ ] Raise Auth rate limits that are per-IP (schools/hostels share one IP).
- [ ] Exam day: entry window ≥ 15 min, staggered batches, temporary compute increase if §6 says so.

## 8. Strategy for eventually moving away from Supabase (no lock-in)
Everything that matters is standard PostgreSQL plus files:
| Data | Where it lives | How it moves |
|---|---|---|
| Members, progress, payments, exam data, results | `public` schema (plain Postgres tables) | `pg_dump`/`pg_restore` (already automated in `.github/workflows/db-backup.yml`) |
| Logins | `auth.users` / `auth.identities` – passwords are **bcrypt** hashes | copy with the dump; any bcrypt-compatible auth (self-hosted Supabase Auth/GoTrue, Keycloak, custom) keeps passwords working; otherwise one password-reset e-mail per member |
| Files (question papers, answer sheets) | Supabase Storage (S3-compatible API) | `rclone`/S3 copy to S3 / Cloudflare R2 / disk; object paths stay the same |
| Payments | Razorpay is the source of truth; our tables keep order/payment IDs | reconcile after the move with the existing reconciliation job |
| Business rules | SQL functions + RLS policies in `supabase/migrations` | run unchanged on any Postgres 15+; they use `auth.uid()` – provide the same helper |
| Jobs | `pg_cron`, `pgmq` (portable extensions); `pg_net` and Vault (Supabase-specific) | replace `pg_net` with an external scheduler calling the functions; Vault secret with an env secret |
| API | PostgREST (open source) | run PostgREST yourself, or keep the frontend calls and swap the URL |

**Options, least to most work:** (A) self-hosted Supabase (Docker) on your own server – same APIs, almost no code change;
(B) managed Postgres (e.g. AWS RDS/Aurora, Google Cloud SQL) + self-hosted PostgREST, Auth and S3 storage;
(C) rewrite the backend as your own API.
**Cut-over procedure:** freeze writes (maintenance mode) → final `pg_dump` → restore → verify **row counts and checksums per table**
(same method as `scripts/backup_restore_drill.sql`) → copy files and compare counts/sizes → switch the frontend environment
variables → smoke tests → keep the old project read-only for 30 days as rollback.
**Do now to stay portable:** keep every schema change in `supabase/migrations`; keep nightly backups; avoid new Supabase-only features
without a documented replacement.

## 9. Recommendation
1. Launch on **Pro + Small** ($30/month) for 5,000 members, everyday use is well within quotas; keep spend cap ON.
2. **Before the first online exam with > 500 members**, run §6 on a Pro staging project and size exam days (Medium $75 or Large $125 per
   month while it is active), and lengthen the exam entry window.
3. Before ~50,000 members: archive old review JSON, incremental leaderboard, local JWT check in Edge Functions, the 6 FK indexes.
4. Before ~1 lakh MAU: decide on spend cap OFF + budget for MAU, or plan option A/B in §8.

_Nothing in this plan has been executed. Upgrades, purchases, Pro test projects and any production change wait for your approval._

## 10. Update 29 Nov 2026 – registration launch readiness (1,000–2,000 members)
Full report: `docs/REGISTRATION_LAUNCH_READINESS.md`. In short:
- The built-in Supabase mailer (2 e-mails/hour) blocks registration – our first real sign-up test got `email rate limit exceeded`. **Custom SMTP is mandatory before any launch.**
- Sign-up/sign-in is limited to **30 per 5 minutes per IP** by default – a college Wi-Fi shares one IP. Raise it for the launch window and turn on Turnstile.
- Database side of registration: 500 and 1,000 at once processed with **0 duplicate IDs, 0 double payments**, but slowly on Free/Nano; 2,000 at once overloaded Nano.
- Fixed: one open payment order per member (migration 0010, staging + branch).
- Smallest realistic launch configuration: **Pro + Small (≈ ₹3,291/month incl. 18 % GST) with batches of ≤ 200** – to be confirmed by a Pro launch test.
