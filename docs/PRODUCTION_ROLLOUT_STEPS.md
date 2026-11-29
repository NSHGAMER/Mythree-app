# Production rollout steps – migrations 0005–0011, functions, admin account

_29 Nov 2026 · **to be executed only after your explicit approval** · production project `mythree` (yflxqluyvueftocfzqzm)_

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
- **Database, before any real payment:** run `supabase/rollback/20261129000011.down.sql`, `…0010`, then `…0009`, `…0008`, `…0007`, `…0006`, `…0005`.
  These were rehearsed on staging. They delete the new tables' data, and the phone-uniqueness restore fails if members share phones.
- **After real payments: never run the rollback scripts.** Fix forward; restore from the backup only as a last resort.
