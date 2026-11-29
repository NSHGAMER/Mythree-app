# Registration launch readiness – 1,000–2,000 members on Supabase Pro

_29 Nov 2026 · tests on the free staging project `mythree-staging` only · production untouched · nothing purchased, upgraded, merged or deployed to production_

## 0. Verdict
> **Superseded schedule (29 Nov 2026, later the same day):** the batch sizes and Auth limits in this report were not consistent with each other. The single binding launch schedule is in `docs/LAUNCH_PLAN_BUDGET.md` §4: **waves of 150 members, each wave spread over 5 minutes, one wave every 10 minutes**, sign-up limit 200 per 5 min per IP, `/token` 500 per 5 min, e-mails 1,200 per hour.

**2,000 simultaneous registrations are NOT yet supported, and the complete registration flow has not been tested end to end.**
Three blockers sit in front of the database, and **all three are settings, not code**:
1. **E-mail:** Supabase's built-in mailer sends **2 e-mails per hour**, and only to the project's own team. Our very first test sign-up
   was refused with `over_email_send_rate_limit`. Production almost certainly uses the same built-in mailer today (custom SMTP was still on the owner's to-do list on 26 Nov;
   I cannot read that setting), in which case registrations already fail after the second sign-up in an hour. A custom SMTP provider is **mandatory**. Even then Supabase starts at **30 e-mails/hour** until you raise it.
2. **Per-IP Auth limit (college Wi-Fi):** sign-ups and sign-ins are limited to **30 per 5 minutes per IP address** (token bucket, burst 30).
   A whole college behind one Wi-Fi IP can register only **~30 members every 5 minutes** (~360/hour) unless the limit is raised.
3. **Compute:** on the free Nano server, the database side of registration stays **100 % correct** under load, but it is slow at 500–1,000 at once and
   overloaded at 2,000 at once. Pro sizes could not be measured, because creating a paid test project needs your approval.

With **custom SMTP, raised Auth limits, Turnstile, and registration in controlled waves of 150 (see LAUNCH_PLAN_BUDGET.md §4)**, a 2,000-member launch is
realistic on **Pro + Small**. This must be confirmed by the Pro launch test in §8 before launch.

## 1. Can the registration flow handle 2,000 members arriving together?
The real flow is: browser → **Supabase Auth sign-up** (password hashing, confirmation e-mail) → database trigger `handle_new_user`
(profile, validation, pending status) → member confirms the e-mail → signs in → **`registration-order`** (Razorpay order) →
Razorpay Checkout → **`registration-verify`** and the **webhook** (both call `mark_registration_paid`) → member ID assigned.

| Part | What was tested | Result on Free/Nano |
|---|---|---|
| Auth sign-up incl. e-mail | real `/auth/v1/signup` | **blocked**: `.test` addresses rejected as invalid; the first real-looking address got **HTTP 429 `email rate limit exceeded`** – no account half-created (verified) |
| Database work of sign-up (trigger + payment-order row) | `loadtest/registration-burst.mjs`, N sign-ups fired within 5 s through the Data API with real concurrency | 500 at once: **all processed** (p50 21 s, p95 23 s, 18 sign-ups/s). 1,000 at once: **all processed** (p50 26 s, p95 29 s, 31/s). 2,000 at once: **overloaded** – 1,269 created, the rest timed out after 120 s |
| Payment confirmation race (verify + webhook for every order at once) | same script, 2 calls per order | 1,000 calls (500 members): **all OK**, exactly 500 confirmed + 500 "already paid", p95 29 s. 2,000 calls straight after the 1,000 burst: 928 OK, rest timed out |
| Payment-step Edge Functions | `loadtest/edge-burst.mjs`, pending members, calls within 2 s | `registration-status` 50/100/200/500: all OK (p95 5.9 s cold start / 0.6 s / 1.6 s / 15.6 s). `registration-order` 100/200: all OK (p95 0.6 s); **500: 66 % failed** (time-outs and `546 WORKER_RESOURCE_LIMIT`) |
| Razorpay order creation and real checkout | – | **not testable** – no Razorpay test keys yet |

Raw files: `docs/verification/pro-readiness/registration-burst-*.json`, `edge-burst-*.json`, `registration-invariants.md`.

**Answer:** not as "2,000 at the same moment" on Free, and unproven on Pro. Spread over **10–30 minutes in batches**, the measured
database throughput (18–31 registrations/s on the smallest server, i.e. 2,000 in about 2 minutes of pure work) is more than enough.
The real limits are e-mail and per-IP Auth limits.

## 2. Will Auth rate limits affect members on the same college Wi-Fi?
**Yes.** Supabase documents these defaults, all changeable under *Authentication → Rate Limits*:
| Operation | Default | Counted per |
|---|---|---|
| Sign-up, sign-in, password reset, resend | **30 per 5 min** (burst 30) | **IP address** |
| `/token` (password login, token refresh) | 150 per 5 min (burst 30) | IP address |
| E-mail verification links | 30 per 5 min | IP address |
| E-mails sent | built-in: **2 per hour**; custom SMTP: **30 per hour** to start, raisable | project |
| Confirmation / reset for the same user | 1 per 60 s | user |

A college Wi-Fi or a mobile operator's shared IP puts hundreds of students in one bucket. We measured it: after ~30 sign-ins in a test
window the next sign-ins got HTTP 429. The app shows "Too many requests. Please wait a little and try again." and keeps the
registration form (draft saved), so nothing is lost, but members are blocked for minutes.
**For launch:** see the binding values in `docs/LAUNCH_PLAN_BUDGET.md` §4 (sign-up 200 per 5 min, `/token` 500 per 5 min, e-mails 1,200 per hour),
and switch on **Turnstile** (already built, off until a key is added) so the higher limits are not abused. Restore stricter limits after launch.

## 3. Can the schema and queries handle the burst?
**Yes for correctness, and the database is not the first bottleneck.**
- One sign-up costs a few milliseconds of SQL: trigger validation, one profile row, plus one advisory lock and a unique-index check when the ID is assigned.
- During the bursts, connections peaked at **41 of 60**. Active queries were ≤ 21 and there were **0 lock waits** (2-second sampler, `db-connection-samples.json`).
- Inside Postgres, `my_dashboard` takes 2.6 ms.
- The slowness comes from the shared CPU of the small server, which runs Auth, the Data API and Postgres together. The sampler job itself fell behind.
- **Data integrity after every burst** (`registration-invariants.md`): 2,789 auth users = 2,789 profiles (no half-created accounts) ·
  **0 duplicate member IDs** (997 IDs needed a collision suffix such as `RAVI0399-4`) · **0 members paid twice** · **0 paid but unconfirmed** ·
  **0 duplicate receipt numbers**. Requests that timed out left clean, retryable *pending* registrations.

## 4. Are payment order creation and webhook processing safe under high traffic?
- **Webhook vs browser verification racing:** safe. `mark_registration_paid` locks the payment row. The first call confirms, the second
  answers "already paid". Tested 500/500 pairs.
- **A second captured payment** (member pays two different orders): it is never confirmed twice. It is recorded as
  `DUPLICATE_PAYMENT_REFUND_REQUIRED` and the admin is notified (registration suite).
- **Gap found and fixed (staging + branch):** two tabs pressing *Pay* at the same instant could each create a Razorpay order, because the
  "re-use the open order" check was not atomic. Migration **0010** now allows only **one open order per member** (unique index), and
  `registration-order` returns the existing order, or `ORDER_IN_PROGRESS` (retry in a few seconds). Tested: 200 members × 2 simultaneous
  order creations → 199 got exactly one order, 0 got two, and 1 correctly got none because it already had an open order.
- **Webhook delivery under load:** Razorpay retries any non-2xx response, and the 10-minute reconciliation job confirms captured
  payments that were missed. A slow server therefore delays confirmation but does not lose it.
- **Not yet tested:** real Razorpay order creation at volume. Razorpay has its own API rate limits, which you can ask Razorpay for.
  This needs test keys.

## 5. Can the Edge Functions handle the workload?
Up to **~200 calls within 2 seconds: yes** (p95 ≤ 1.6 s once warm). At **500 within 2 seconds**, `registration-order` hit
`WORKER_RESOURCE_LIMIT` and time-outs. Each call also does an Auth lookup and 3–6 Data API calls, which multiply the load on the database server.
Improvements before launch (not yet made): verify the JWT locally instead of calling Auth, and merge the 3–6 reads into one RPC.
The first calls after idle take **3–5 s** (cold start), so warm the functions before a launch wave.
The launch schedule (150 members spread over 5 minutes) means < 1 Edge Function call per second – far inside the measured safe range of ~200 calls within 2 seconds.

## 6. Which compute size is needed – evidence, not assumption
| Evidence (all on Free/Nano: 0.5 GB RAM, shared CPU) | Meaning |
|---|---|
| 200 members doing full journeys at the same moment: 0 errors | Nano already handles 200 at once |
| 500 and 1,000 DB registrations at once: all correct, 18–31/s, p95 23–29 s | throughput is fine, latency under a burst is not |
| 2,000 at once: overloaded | needs more CPU or batching |
| Connections ≤ 41/60, 0 lock waits | connection limits are not the constraint at this scale |

Supabase Pro sizes: **Micro** 1 GB, **Small** 2 GB, **Medium** 4 GB (all shared CPU), **Large** 8 GB with 2 dedicated vCPUs.
- **With batching** (the launch schedule: 150 per wave over 5 minutes, a wave every 10 minutes, 2,000 in about 2 h 20 min): the measured Nano numbers
  already cover each wave, so **Pro + Small is the smallest realistic configuration**. Small is chosen over Micro for headroom against
  Auth password hashing and the Edge Functions.
- **Without batching** (2,000 genuinely at the same second): unproven. Test **Medium**, then **Large**, in the Pro launch test (§8).
These are inferences from Nano measurements plus Supabase's published sizes. The launch test is what proves them.

## 7. Are 8 GB disk and 100 GB file storage enough?
| Item | 2,000 members | Allowance |
|---|---|---|
| Database (measured row sizes ≈ 30 KB per registered member, ≈ 400 KB per fully active member over 180 days) | **≈ 0.1 GB at launch, ≈ 0.6 GB after a full programme** | 8 GB – **ample** |
| Answer-sheet photos (≈ 1.6 MB per online exam, 50 % online) | ≈ 1.6 GB per exam cycle | 100 GB – **ample** (purge after evaluation) |
| Egress (≈ 20 KB per member per day of API data + admin answer-sheet downloads) | ≈ 1–5 GB/month | 250 GB – ample |
| Cached egress | public assets are served by Vercel, not Supabase | 250 GB – ample |
| Monthly active users | ≤ 2,000 | 100,000 – ample |
| Backups | daily, kept 7 days (Pro) + our nightly encrypted GitHub backup (30 days) once its secrets are set | – |
| Logs | 7 days | export important payment/registration incidents within a week |

## 8. Smallest configuration to pass a 2,000-member launch test, and costs in INR
Exchange rate: **1 USD = ₹92.97** (x-rates mid-market, 29 Nov 2026 05:51 UTC). Prices from supabase.com/pricing. **Add 18 % GST if it is
charged to you**, and your card's forex markup (often 2–3.5 %).

| Configuration | USD/month | ₹/month (before GST) | ₹/month incl. 18 % GST |
|---|---|---|---|
| Pro + Micro | $25 | ₹2,324 | ₹2,743 |
| **Pro + Small (recommended minimum, with batching)** | **$30** | **₹2,789** | **₹3,291** |
| Pro + Medium | $75 | ₹6,973 | ₹8,228 |
| Pro + Large (dedicated CPU) | $125 | ₹11,621 | ₹13,713 |
| Launch boost: Medium for 3 days instead of Small | +$4.4 | +₹412 | +₹486 |
| Launch boost: Large for 3 days instead of Small | +$9.4 | +₹877 | +₹1,035 |

(compute is billed per hour; the $10 monthly credit covers Micro; prices exclude PITR.)

**Other costs that the launch needs:** a custom SMTP provider for about 2,000 confirmation e-mails in a short window. Amazon SES is about
$0.10 per 1,000 e-mails (≈ ₹10), but needs a verified domain and production access. Resend's or Brevo's free tiers have daily caps below 2,000,
so they would need a paid tier for launch week. Please confirm current SMTP prices before choosing.

**Pro launch test (needs your approval, ≈ ₹2,800–3,300 for a month of Pro + a few rupees of hourly compute):** a Pro organisation with a
*staging copy* (production stays as it is). Note that the plan is per organisation, so upgrading the current organisation would also put
production on Pro. Test with custom SMTP into a catch-all test mailbox, raised Auth limits, Razorpay test keys, Turnstile test key,
several load-generator machines; waves of 200/500/1,000/2,000 sign-ups through the **real** `/auth/v1/signup` → confirm → login →
`registration-order` → test payment → verify/webhook. Pass criteria: 0 lost or duplicated registrations, < 0.5 % errors, p95 < 3 s per step.

## 9. Preventing duplicates – what exists, and where it is enforced
| Risk | Protection | Enforced by | Tested |
|---|---|---|---|
| Same e-mail registered twice | unique e-mail in `auth.users`; "account already exists" message | database | 100/100 simultaneous pairs → exactly 1 account |
| Duplicate member ID | permanent `member_uid`, advisory lock per ID base, unique index, suffix `-2…-999` | database | 2,789 sign-ups, 0 duplicates |
| Two payment orders for one member | **one open order per member (0010)** + order re-use + idempotency key | database + function | 200 pairs → 0 doubles |
| Member charged twice | Razorpay allows one capture per order; second captured payment flagged for refund, never confirmed twice | database | registration suite |
| Double confirmation (verify + webhook) | row lock + "already paid" | database | 500 pairs |
| Two paid rows | partial unique index "one paid per member" | database | registration suite |
| Duplicate receipts | sequence-based receipt numbers, unique | database | 0 duplicates |

## 10. Is a registration queue / controlled batches necessary?
**Controlled batches: yes for launch day. A server-side queue: not needed at 2,000.**
- Batches are what make the per-IP limit, the e-mail limit and the shared CPU all comfortable: e.g. one college or class at a time,
  150 per wave spread over 5 minutes, one wave every 10 minutes (see `docs/LAUNCH_PLAN_BUDGET.md` §4), each with a coordinator on site.
- No new software is required: announce slots, share the link per slot, and raise the Auth limits for the launch window.
- A full "waiting room" queue (tokens issued, members admitted in turn) would add complexity and failure points. It is worth building
  only if registrations must open to everyone at one instant, or for lakhs of members.

## 11. Reducing compute safely after launch
1. Watch *Reports → Database* for 3–7 days after the last batch: CPU < 50 % at peak, memory with headroom, no 5xx in the API logs.
2. Downsize at a quiet hour (e.g. 02:00 IST) after announcing a short maintenance window. Changing compute restarts the database:
   expect a few minutes of unavailability. Turn on the app's maintenance mode first.
3. Billing is hourly, so you pay the bigger size only for the hours used.
4. Disk cannot be reduced. Only grow it when needed, and it auto-bills at $0.125/GB beyond 8 GB.
5. Re-run `loadtest/journeys.mjs` at 200 users after downsizing. Restore the stricter Auth rate limits after the launch period.
6. Plan exam days separately: long entry windows, and a temporary size increase only if the Pro test says so.

## 12. What changed in this round (branch only)
- `supabase/migrations/20261129000010_one_open_registration_order.sql` + `registration-order` update + `ORDER_IN_PROGRESS` message
  (applied/deployed on **staging only**).
- Load scripts: `loadtest/registration-burst.mjs`, `loadtest/edge-burst.mjs`. Staging-only helper functions `_lt_*` were used for the burst and removed afterwards.
- Evidence: `docs/verification/pro-readiness/`.

## 13. Decisions and actions for the owner
1. **Now (production is probably affected today):** configure a custom SMTP provider and raise the e-mail rate limit. Without it, new members cannot receive confirmation e-mails.
2. Before launch: raise the per-IP Auth limits for the launch window, add the Turnstile keys, and add the Razorpay test keys to staging.
3. Approve (or not) a Pro launch test as described in §8.
4. Choose a batch schedule for launch day.
