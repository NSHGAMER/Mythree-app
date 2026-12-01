# Traffic management and launch capacity – status

_1 Dec 2026 · staging only_

> **Status: IN PROGRESS.** Traffic management and launch-capacity validation are in progress. Registration batching, rate-limit
> controls, retry protection and recovery mechanisms have been implemented and are undergoing further verification.

**Not claimed:** 2,000 simultaneous registrations. No complete, representative test with real e-mail, real Auth sign-up and real
Razorpay test checkout has been run yet (it needs the owner actions in `REMAINING_OWNER_ACTIONS.md`).

## 1. What is implemented (inspected in the code, 1 Dec)
| # | Protection | Where | Verified by |
|---|---|---|---|
| 1 | Registration waves | operational schedule (§4), **Launch monitor** shows each 10-minute window and tells the admin when to hold the next wave | `src/pages/admin/LaunchMonitor.tsx`, `waveAdvice()` unit test, migration 0014 |
| 2 | Authentication rate limits | Supabase Auth per-IP limits (dashboard setting). Staging is at defaults: the 1 Dec load test hit **429 after 32 sign-ins** from one IP | `docs/verification/demo-readiness/loadtest-500vu-2026-12-01.log`. Raising them is an owner step, **after** Turnstile (`docs/TURNSTILE_SETUP.md`) |
| 3 | Cloudflare Turnstile | login, last registration step, forgot password; off until a site key is set | `src/components/Turnstile.tsx`, e2e `turnstile.spec.ts` (runs with Cloudflare's test key) |
| 4 | Database lock time-outs | `lock_timeout = 3s` on the 4 confirmation functions, so a stuck lock fails fast and is retried instead of piling up | migration 0011; `resume_suite.sql` (re-run 1 Dec: PASS) |
| 5 | Automatic retries | client retries idempotent reads and the registration order/status calls with back-off | `src/lib/api.ts` (`IDEMPOTENT`, `invokeRetry`), `src/lib/cache.ts` + tests |
| 6 | Duplicate-registration protection | one account per e-mail (Auth), one profile per account, one member ID per member, unique receipts | `resume_suite.sql`: second sign-up = unique violation, 1 account |
| 7 | Payment-order concurrency | one open order per member (unique partial index), one paid row per member, idempotency keys | migration 0010; `resume_suite.sql`: second open order = unique violation |
| 8 | Wave 10 slowdown | see §3 | – |
| 9 | Incomplete-registration recovery | "Check payment status", Razorpay webhook, 10-minute reconciliation job, replays are no-ops | `resume_suite.sql` (retry confirms once, replay = already), Launch monitor "Recoverable" |
| 10 | Error logging and failure monitoring | Edge Function logs (`log()` helper, secrets never logged), cron job history, admin notifications, Launch monitor problems list | `supabase/functions/_shared/http.ts`, migration 0014 |

## 2. Load tests run on 1 Dec 2026 (staging, Supabase Free, one machine = one IP)
Run with the **existing** 300 synthetic test members only – no new accounts were created (your demonstration rule).
| Scenario | Result |
|---|---|
| 300 sign-ins at once from one IP | 3 succeeded, **297 refused with 429** – the default per-IP Auth limit. This is the shared-Wi-Fi risk; it is the reason for waves + raised limits + Turnstile |
| `my_dashboard` × 500 at the same instant | run 1: 500/500 OK, **p50 37.7 s**; re-run: 481 OK, **19 × 504 "Timed out acquiring connection from connection pool"**, p50 23.9 s |
| `my_dashboard` × 200 at the same instant | 200/200 OK, p50 6.2 s, p95 8.4 s (28 Nov: p50 0.6 s – large run-to-run variation on the shared Free server) |
| `my_dashboard` inside the database | **12.9 ms** per call (20 calls) – the function itself is fast; the delay is queueing for the API's small connection pool on Free |
| leaderboard × 500 at once | 500/500 OK, p95 13.2 s |
| chapter-test submissions × 320 (duplicates on purpose) | 320/320 OK, idempotent |
| FAQ chatbot answers × 500 at once | 500/500 OK, p95 11.7 s |
| anonymous phone-number check × 500 | all refused (401) – correct, closed on purpose to prevent enumeration |
Conclusion: **500 requests in the same second overload the Free API pool** (slow, and about 4 % time-outs in one run); 200 at once work but slowly. Waves (≈ 150 members spread over 5 minutes, i.e. about one
new member every 2 seconds) are what keeps launch traffic far below that level. The 14-wave simulation of 29 Nov (2,023 of 2,100 activated, 0 duplicates,
77 incomplete and all recoverable) is still the best evidence for the schedule; it used staging helpers for sign-up and payment (see `docs/GO_NO_GO_REPORT.md`).
The full wave simulation was **not** re-run today because it creates about 2,100 new synthetic accounts, which conflicts with today's
"no new member accounts" rule. It can be re-run after the demonstration (it cleans up after itself).

## 3. Wave 10 slowdown (29 Nov) – findings (details in `docs/GO_NO_GO_REPORT.md` §2)
- What happened: 11:00–11:05 UTC our request rate was normal (≈ 300–400/min, like waves 1–9), but Postgres logged row-lock waits of 1.1–5.8 s
  and statement time-outs, Auth logged ~50 "context deadline exceeded", and even a pg_cron job failed to start. Normal again from 11:05;
  waves 11–14 completed 146–150/150.
- Cause: a short slowdown of the shared Free/Nano server (not visible from inside the project). It turned the brief, normal lock wait between
  two simultaneous confirmations of the same payment (browser verify + webhook) into multi-second waits that ended in time-outs.
- Fixes in place: `lock_timeout = 3s` (0011) so waits give up early; automatic retries of `registration-order` / `registration-status`
  (4 tries, 0.8–8 s back-off); replays are no-ops, so a retry confirms exactly once (`resume_suite.sql`, re-run 1 Dec: PASS).
  Their effect during a real stall is **not yet measured** (a stall cannot be produced on demand).
- Database connections: staging allows **60** (`max_connections`, checked 1 Dec; 8 in use at rest). The Launch monitor shows live connections
  against that maximum, so the admin can hold a wave if they climb.
- Remaining: repeat the wave run with real Auth sign-up and Razorpay test checkout once e-mail and keys exist.

## 4. Proposed launch-day schedule (~2,000 members) – a plan, not proven capacity
| Block | Waves | Members | Time |
|---|---|---|---|
| 1 | waves 1–4 (150 each, released over 5 min, 10 min apart) | 600 | 0:00–0:35 |
| recovery | 15 min: clear incomplete registrations, check monitor | – | 0:35–0:50 |
| 2 | waves 5–8 | 600 | 0:50–1:25 |
| recovery | 15 min | – | 1:25–1:40 |
| 3 | waves 9–12 | 600 | 1:40–2:15 |
| recovery | 15 min | – | 2:15–2:30 |
| 4 | waves 13–14 (≈ 100 each) | ≈ 200 | 2:30–2:45 |
Total ≈ 2 h 45 min for ≈ 2,000 members.

**Rules (shown on the Launch monitor):**
- Hold the next wave if payment failures in the last 30 minutes exceed **2 %**, if any paid registration is not confirmed,
  if orders are open for more than 15 minutes, or if a background job failed in the last 30 minutes.
- Before each block: "Recoverable" on the Launch monitor should be falling; ask those members to press **Check payment status**.
- Each wave gets its own link/time slot (e.g. by class or roll-number range) so the 150 members really arrive spread over 5 minutes.

## 5. Remaining capacity-validation work
1. Owner: staging e-mail, Razorpay test keys, Turnstile + raised Auth limits (`REMAINING_OWNER_ACTIONS.md`).
2. Then: R1 shared-IP test at default limits (expect 429 after ~30), R2 one wave of 150 at raised limits, R3 three waves on schedule,
   R4 real checkout success/failure/closed tab, R5 duplicates, R6 recovery by reconciliation – with the Launch monitor open.
3. Repeat the 500-at-once dashboard measurement; if p50 stays above ~10 s, keep waves at 150 or smaller.

## 6. The flaky admin screen test
- Symptom (1 failure in the 1 Dec morning run): "Video lessons" heading not visible within 5 s, desktop, 8 parallel workers; passed 3/3 alone.
- Checked and ruled out:
  - a failed profile read leaving the page on the loading screen – reproduced by failing profile requests on purpose; the app retries and
    recovers (now permanent tests: `tests/e2e/resilience.spec.ts`);
  - slow pages – measured during a full 8-worker run: every admin page appeared in **0.4–1.0 s**.
- Cause: the test reloaded the whole app 5 times in a row (`page.goto` for each page – session restore, token lock and profile read each
  time). One of those cold starts stalled once under parallel load. Admins never do this; they use the menu.
- Fix: the test now navigates through the admin menu like an admin (one start, then in-app navigation) and also checks the URL; no timeout
  was increased and nothing was skipped. Results are in the final report and `docs/verification/demo-readiness/`.
