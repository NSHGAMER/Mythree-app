# Answer-sheet storage plan (Supabase Free: 1 GB)

_29 Nov 2026 · nothing created or changed_

## 1. The limit (confirmed)
- Supabase pricing page, Free plan: **"1 GB" file storage included**, maximum **50 MB per file**. Pro: 100 GB, then ~$0.021/GB.
- What happens on Free when 1 GB is exceeded is **not stated** in the pages we read. Plan as if **uploads fail**, which would mean a member could not submit an exam.
- Today on staging: answer-sheet files are deleted again after tests (0 bytes kept).

## 2. How big are the answer sheets?
- The app shrinks every photo in the member's browser before upload (`compressImage`: longest side 1,600 px, JPEG quality 0.72). A photographed handwritten
  A4 page at that size is typically **150–350 KB** (estimate; real phone photos must be measured in the first pilot).
- The bucket only accepts images ≤ 6 MB and the exam allows up to 60 pages.

| Assumption | Per sitting | 1 GB holds |
|---|---|---|
| 8 pages × 250 KB | 2 MB | ≈ 500 sittings |
| 12 pages × 300 KB (conservative) | 3.6 MB | ≈ 280 sittings |

With 2,000 members and 50 % choosing online, one exam round is ≈ 1,000 sittings ≈ **2–3.6 GB**, which is **2–4× the Free limit** if kept at the same time.

## 3. Plan A – stay on Free (₹0), required before the first online exam
1. **Run online exams in batches of ≤ 250 sittings per exam window** (the schedule feature already supports one date per batch/member).
2. **Evaluate → download ZIP → "Remove images"** within 7 days of each batch (already built in Admin → Evaluation; removal is only allowed after a result is saved).
3. **Cap pages per sitting at 15** and lower compression to 1,400 px / quality 0.65 (≈ 30 % smaller). *Small code change – not made yet, needs approval.*
4. **Monitor:** Admin → System health shows `storage_bytes`; act at 70 % (700 MB). *An automatic warning banner is a small code change – not made yet.*
5. Keep ZIPs in the organisation's own encrypted drive, with a written retention period (e.g. delete 6 months after results). Answer sheets are personal data under India's DPDP Act.

## 4. Plan B – private storage outside Supabase, still ₹0: Cloudflare R2
- **Free tier:** 10 GB-month storage, 1 million uploads and 10 million downloads per month, **no egress fees** (Cloudflare R2 pricing page).
  Enough for ≈ 3,000–5,000 sittings stored at once.
- **Security model (same rules as today):**
  1. The bucket is **private**; no public URLs.
  2. A new Edge Function `exam-upload-url` checks, with the existing database rules, that the member has an **in-progress session before its deadline**.
     It then returns a **pre-signed PUT URL** valid for 5 minutes, locked to `answer-sheets/<user>/<session>/<page>.jpg` and `image/jpeg`.
  3. `register_exam_page` keeps verifying the file exists (it would call R2 `HEAD` instead of `storage.objects`).
  4. Admins get **pre-signed GET URLs** (≤ 1 hour) for evaluation; ZIP download and purge work as today.
  5. R2 access keys are stored only as Supabase Edge Function secrets.
- **Effort:** one new function, small changes to the upload code and evaluation page, and migration of the `register_exam_page` check.
  About 1–2 days including tests. *Not built yet – needs your approval.*
- R2 needs a Cloudflare account (free tier; a payment method may be requested for R2).

## 5. Plan C – Supabase Pro (100 GB)
No code change. Costs ≈ ₹2,743/month incl. GST, which is over budget (see `LAUNCH_PLAN_BUDGET.md`).

## 6. Recommendation
- **First online exam on Free:** Plan A (batches of ≤ 250, purge within 7 days, page cap). This is cheapest and needs only a small code change.
- **When online sittings per round exceed ~400, or before results are kept longer:** Plan B (R2), still ₹0.
- Never make the answer-sheet bucket public. Never e-mail answer sheets.

## 7. Implemented (29 Nov 2026 – branch + staging only, migration 0011)
| Control | Where | Verified |
|---|---|---|
| Max **15 pages** per sitting, enforced by the database (`TOO_MANY_PAGES`) and the exam room (stops adding pages) | `app_settings.exam_max_pages`, trigger `exam_submission_pages_limit`, `ExamRoom.tsx` | `tests/db/resume_suite.sql`: page 15 accepted, page 16 refused |
| Smaller photos: 1,400 px, JPEG quality 0.65 (≈ 30 % smaller than before) | `src/lib/exam.ts` | unit tests pass; real phone photos to be measured in the first pilot |
| Storage quota and retention period as settings (`storage_quota_mb` = 1024, `answer_sheet_retention_days` = 7) | `app_settings` | migration applied on staging |
| Admin warning on the Overview page when storage ≥ 70 % or evaluated sittings are older than the retention period | `admin_storage_status()`, `Overview.tsx` | typecheck + unit tests; shown only when action is needed |
| Private bucket, members upload only into their own session folder before the deadline, admins read via signed URLs | migration 0007 | database tests (46/46) |

## 8. Retention procedure (organisation)
1. **Within 7 days of an exam batch:** evaluate every sitting (Admin → Evaluation).
2. For each evaluated sitting: **Download ZIP** → store it in the organisation's encrypted drive (folder per batch, access limited to examiners).
3. Press **Remove images**. The database records the purge (`purged_at`) and an audit-log entry. The app only allows this after a result has been saved.
4. The Overview warning disappears when nothing is overdue and storage is below 70 %.
5. **Archive retention:** delete the ZIPs from the drive 6 months after results are published, unless an appeal is open (adjust to the organisation's policy).
6. Never make the bucket public, never e-mail answer sheets, and never upload them anywhere else.
