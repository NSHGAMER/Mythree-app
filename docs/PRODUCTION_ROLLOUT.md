# Production rollout – migrations 0005–0015, functions, admin account

_29 Nov 2026, reviewed again 1 Dec 2026 (0012 learning materials, 0013 programmes added) · **to be executed only after your explicit approval** · production project `mythree` (yflxqluyvueftocfzqzm)_

## 0. Current production state (read-only check, 29 Nov 2026)
- Migrations: 0001–0004 only. Edge Functions: the 8 v1 functions (version 1). `main` = `56c3dd1` (tag `v1.0.0-baseline`).
- **2 member accounts, 0 admins, empty admin allow-list.**
- E-mail: Supabase built-in sender (no custom SMTP).

## 1. Admin account (needed before launch)
The app makes an account admin in one of two ways:
- **New account:** add the e-mail to `admin_allowlist` *before* that person signs up. The sign-up trigger then makes them admin, confirmed, with no fee.
- **Existing account:** change its role once.

SQL to run in the Supabase SQL editor of **production** (after approval; replace the address):
```sql
-- A) future sign-up becomes admin
insert into public.admin_allowlist (email) values (lower('admin@your-domain')) on conflict do nothing;
-- B) or promote an existing account
update public.profiles set role = 'admin' where email = lower('existing@address') returning id, email, role;
```
Check: sign in → you land on `/admin`. Keep at least **two** admins (one spare). The app refuses to delete the last admin.

## 2. Pre-flight (day before)
1. Approve this plan. Pick a quiet hour (e.g. 02:00 IST). Announce 30 minutes of maintenance.
2. **Backup:** add the `SUPABASE_DB_URL` (production) and `BACKUP_PASSPHRASE` secrets, then run the backup workflow (once it is on `main`), or take a manual dump.
   Keep the encrypted file. The restore procedure is in `BACKUP_AND_RECOVERY.md`.
3. Supabase → Edge Functions → **Secrets** on production: `ALLOWED_ORIGINS`, Razorpay live keys + webhook secret (or leave payments off until ready),
   `OTP_PEPPER`, and optional `RESEND_API_KEY`/`ADMIN_NOTIFY_EMAILS`. Set them yourself; never in chat.

## 3. Database (in this order; each file is one transaction)
| Step | File (branch `feature/professor-requirements`) | Expected result |
|---|---|---|
| 1 | Admin → Settings → **Maintenance mode ON** (app) | members see the maintenance page |
| 2 | `supabase/migrations/20261127000005_registration.sql` | existing members → `confirmed` (grandfathered, no fee) |
| 3 | `20261127000006_videos_challenges.sql` | – |
| 4 | `20261127000007_examinations.sql` | 2 private storage buckets created |
| 5 | `20261127000008_performance_jobs.sql` | extensions pg_cron/pg_net/pgmq, Vault secret |
| 6 | `20261127000009_english_name_uid.sql` | existing confirmed members receive their member ID |
| 7 | `20261129000010_one_open_registration_order.sql` | one open payment order per member |
| 7b | `20261129000011_recovery_and_storage.sql` | lock time-outs, 15-page cap, storage settings |
| 7c | `20261201000012_chapter_materials.sql` | `chapter_materials` table, private bucket `chapter-materials`, 2 RPCs; members see nothing until an admin publishes |
| 7d | `20261201000013_programmes.sql` | `programmes` table, public bucket `programme-banners`, one published programme "Sanskrit Learning Programme" (fee shown = live ₹151 setting) |
| 7e | `20261201000014_launch_monitor.sql` | read-only function `admin_launch_monitor` (Admin → Launch monitor) |
| 7f | `20261201000015_same_order_duplicate_payment.sql` | table `registration_payment_extras`; `mark_registration_paid` also flags a second payment on the same order (lock_timeout kept) |
| 8 | `select public.schedule_mythree_jobs('https://yflxqluyvueftocfzqzm.supabase.co/functions/v1');` | 4 cron jobs |

How: paste each file into the production **SQL editor**, in order, one at a time, and check each succeeds before the next.
⚠ Do **not** run `supabase db push` as-is. Production's migration history records 0001–0004 under different version numbers
(`20261126143338…`), so the CLI would treat the local 0001–0004 files as new and try to re-apply them. If you prefer the CLI, first mark
them as applied with `supabase migration repair --status applied 20261126000001 20261126000002 20261126000003 20261126000004`.
Do **not** apply the separate "fix" migrations seen in staging's history; the branch files already include them.

Checks after step 8:
```sql
select count(*) from public.profiles where member_uid is null and registration_status = 'confirmed';   -- expect 0
select jobname, schedule from cron.job where jobname like 'mythree-%';                                  -- expect 4
select indexname from pg_indexes where indexname in ('registration_payments_one_open','registration_payments_one_paid'); -- expect 2
select count(*) from public.chapter_materials;                                                    -- expect 0
select slug, status, fee_mode from public.programmes;                                             -- expect 1 row, published, membership
select id, public from storage.buckets where id in ('chapter-materials','programme-banners');      -- expect false / true
```

## 4. Edge Functions
Deploy from the branch: `registration-order`, `registration-verify`, `registration-status`, `payments-reconcile` (no JWT), `notifications-worker` (no JWT),
and the updated `payments-webhook` (no JWT), `otp-send`, `otp-verify`.
CLI: `supabase functions deploy <name> --project-ref yflxqluyvueftocfzqzm` (the `config.toml` sets `verify_jwt`).

## 5. Frontend
Merge `feature/professor-requirements` into `main` (Vercel deploys production automatically). Optional: set `VITE_TURNSTILE_SITE_KEY` first.
See `docs/VERCEL_HOBBY_ASSESSMENT.md` before charging fees on Hobby.

## 6. Smoke test (15 minutes), then maintenance off
- Existing member: signs in, has a member ID, can learn (not asked to pay).
- New test registration (your own address): lands on the ₹151 page; with live keys, pay ₹151 and refund it in the Razorpay dashboard.
- Admin: Registrations, Videos, Daily & weekly tests, Exam schedules, Evaluation pages load.
- Admin → System health: 4 jobs, last runs succeeded after ~10 minutes.

## 7. Rollback
- **Frontend:** Vercel → Deployments → previous production deployment → *Instant Rollback*.
- **Database, before any real payment:** run `supabase/rollback/20261201000015.down.sql`, `…0014`, `…0013`, `…0012`, `20261129000011.down.sql`, `…0010`, then `…0009`, `…0008`, `…0007`, `…0006`, `…0005`.
  These were rehearsed on staging. They delete the new tables' data, and the phone-uniqueness restore fails if members share phones.
- **After real payments: never run the rollback scripts.** Fix forward; restore from the backup only as a last resort.

## 8. Ordering and rollback review (1 Dec 2026)
| Migration | Depends on | Safe to apply on a live database? | Rollback script | Rollback rehearsed |
|---|---|---|---|---|
| 0005 registration | 0001–0004 | yes – existing members grandfathered as `confirmed` | `20261127000005.down.sql` | staging, 27–28 Nov |
| 0006 videos/challenges | 0005 (`assert_member_active`) | yes | `…0006` | staging |
| 0007 examinations | 0006 | yes – 2 private buckets | `…0007` | staging |
| 0008 performance/jobs | 0005–0007 | yes – needs extensions pg_cron/pg_net/pgmq (available on Free) | `…0008` | staging |
| 0009 English-name UID | 0005 | yes – assigns IDs to confirmed members | `…0009` | staging |
| 0010 one open order | 0005 | yes – unique partial index; fails only if a member already has two open orders (production has none) | `20261129000010.down.sql` | staging |
| 0011 recovery/storage | 0005, 0007 | yes | `…0011` | staging |
| 0012 learning materials | 0001 (`chapters`, `is_admin`), 0005 (`registration_status`) | yes – new objects only | `20261201000012.down.sql` | staging, 1 Dec (inside an aborted transaction, 0 tables left, nothing changed) |
| 0013 programmes | 0005 (`app_settings.registration_fee`, `programme_days`) | yes – new objects + 1 seed row | `20261201000013.down.sql` | staging, 1 Dec (same test) |
| 0014 launch monitor | 0005, 0008 (cron, pgmq), 0010 | yes – one read-only function | `20261201000014.down.sql` | not needed (drop function) |
| 0015 same-order duplicate | 0005, 0011 | yes – replaces one function body, adds one table | `20261201000015.down.sql` (restores the 0005 body + 0011 lock_timeout) | staging, 1 Dec (aborted transaction: lock_timeout kept, service-role grant kept, table dropped; nothing changed) |

Rules:
- Apply strictly in file order. 0012–0014 are independent of each other but are listed in order so history matches staging.
- Roll back in **reverse** order (0015 → 0005). The 0012/0013 rollbacks drop the material and programme rows; export them first (the commands are in each script).
  Files in the two new buckets cannot be deleted by SQL; empty them in Dashboard → Storage.
- **No blind `supabase db push`** (see §3). Paste each file in the SQL editor, or repair the history first.
- No production admin is created and no production SQL is run until you approve this plan in writing.
