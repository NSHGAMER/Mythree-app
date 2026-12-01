# Backup and restore – status and drill

_1 Dec 2026 · staging only · the full procedure (nightly backup, decryption, restoring over production) is in `BACKUP_AND_RECOVERY.md`_

## 1. Two different tests – do not confuse them
| | In-database simulation (done 28 Nov) | Real `pg_dump` drill (this document) |
|---|---|---|
| What runs | SQL inside the staging database copies every table into a separate schema and compares | GitHub Actions runs **`pg_dump` 17** against staging, then **`pg_restore`** into a fresh, empty PostgreSQL 17 container on the GitHub runner |
| Proves | rows can be serialised and restored byte-for-byte | the **actual backup file** our nightly workflow makes can be restored on a different server, with data **and** schema |
| Result | 33/33 tables identical (`docs/verification/backup-restore-drill.md`) | **BLOCKED – needs your secret** (see §3) |
| Counts as a real backup test? | **No** | **Yes** |

## 2. What the drill checks (`.github/workflows/db-restore-drill.yml`)
1. Refuses to run unless the secret points at **mythree-staging** (`mxxkpcincouaniqryzfy`); production can never be used by mistake.
2. `pg_dump` of `public`, `auth`, `storage` (same options as the nightly backup). Records dump size and time.
3. Restores into an isolated container (deleted when the job ends; nothing is written to Supabase). Records restore time and the
   expected errors for Supabase-only objects (pg_cron, pgmq, pg_net, vault).
4. **Data:** for every `public` table plus `auth.users` and `auth.identities`, row count **and** a content checksum (md5 over every row) – source vs restored.
5. **Schema (added 1 Dec):** every constraint, index, function, trigger and RLS policy of the `public` schema, by name, source vs restored.
   Staging today has 197 constraints, 102 indexes, 95 functions, 24 triggers, 45 policies (counted 1 Dec with the same query).
6. Fails if any table differs or any object is missing; the run summary shows the tables and the missing objects. Evidence files contain no data and no secrets.

## 3. Owner action to unblock (please do not paste the password in chat)
1. Supabase → **mythree-staging** → **Connect** (or Project Settings → Database) → **Session pooler** → copy the URI and put the staging
   database password into it (Database → *Reset database password* if you do not know it – this is staging, nothing else uses it).
2. GitHub → `NSHGAMER/Mythree-app` → Settings → Secrets and variables → Actions → **New repository secret** →
   name `STAGING_DB_URL`, value = that URI.
3. Tell me "secret added". I re-run the drill by changing `.github/drills/restore-drill.txt` on the branch and report the result here.
   (Or GitHub → Actions → *Database restore drill (staging)* → *Re-run jobs*.)

## 4. Latest run
| Stage | Status (1 Dec 2026) |
|---|---|
| Backup script verified | ✅ workflow reviewed; schema/data comparison query tested on staging |
| Backup generated | ❌ not yet – `STAGING_DB_URL` missing |
| Backup integrity checked | ❌ not yet |
| Actual restore completed | ❌ not yet |
| Actual restore verified | ❌ not yet |
The restore target is a throw-away PostgreSQL container on the GitHub runner, so the active staging database is never overwritten.

**1 Dec 2026: BLOCKED.** The workflow started on push (run 46553686188) and stopped at *Check secret*: `STAGING_DB_URL` is not set. No dump was taken.
The in-database simulation from 28 Nov is **not** a substitute; the real backup path is still unproven until §3 is done.

## 5. Run log
| Date (UTC) | Commit | Result | Notes |
|---|---|---|---|
| 2026-12-01 | 99d3431 | **blocked** (secret missing) | https://github.com/NSHGAMER/Mythree-app/actions/runs/46553686188 – steps after *Check secret* skipped |
| 2026-12-01 | e85186b | **blocked** (secret missing) | https://github.com/NSHGAMER/Mythree-app/actions/runs/46559693687 – re-checked for the demonstration round; steps after *Check secret* skipped |
