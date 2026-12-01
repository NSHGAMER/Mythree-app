# Chapter Learning Materials

_1 Dec 2026 · branch `feature/professor-requirements` · migration `20261201000012_chapter_materials.sql` · applied and tested on **staging only**_

## 1. What it does
Admins attach videos, images, PDFs and web links to a chapter. Confirmed members see them on the chapter page in a
**"Chapter Learning Materials"** section, placed after the chapter information and **before** the test. The test, pass mark, XP,
attempts and everything else on the chapter page are unchanged.

| Who | Can |
|---|---|
| Admin (`/admin/materials` → "Learning materials") | pick a chapter; add a resource (Video / Image / PDF / External link) with title, short description, file or URL; **Save as draft** or **Publish**; edit; delete (with confirmation, the stored file is removed too); move up/down; publish/unpublish; enable/disable; open the file |
| Confirmed member | see only **published + enabled** materials of **published** chapters; watch videos, view images, open PDFs, open links |
| Pending (unpaid) member | nothing – the list call returns `REGISTRATION_PENDING`, the file policy refuses |
| Visitor / another site | nothing – no anonymous access to the table, the RPC or the files |
| Any member | **cannot upload, change or delete** anything |

How members see each type:
- **Video file** (MP4/WebM): built-in player with a signed link valid for 1 hour.
- **Video link**: YouTube links play embedded via `youtube-nocookie.com`. Other links open in a new tab.
- **Image**: preview with a signed link valid for 1 hour.
- **PDF**: an "Open PDF" button that makes a fresh signed link valid for 10 minutes.
- **External link**: opens in a new tab with `noopener`. Only `https://` links are accepted.

## 2. Rules enforced on the server (not only in the browser)
| Check | Where |
|---|---|
| Only admins can insert/update/delete rows | RLS policy `chapter_materials_admin` (`is_admin()`); anon has no grants |
| Only admins can upload/replace/delete files | storage policy `chapter_materials_files_admin` |
| Members read a file only if its row is published, enabled, its chapter is published and the member is `confirmed` | storage policy `chapter_materials_files_member_read` → `can_read_chapter_material()` |
| The file must already exist in the private bucket and its path must start with the chapter's id | trigger `validate_chapter_material` (`UPLOAD_NOT_FOUND`, `INVALID_PATH`) |
| Type, extension, MIME and size must match | same trigger, using the **storage metadata**, not what the browser claims (`INVALID_FILE`) |
| One of file / link, never both; links must be `https://`; images and PDFs must be files | table check constraints |
| Bucket limit 50 MB and allowed MIME list | bucket settings (`chapter-materials`, private) |

Limits per type: image JPEG/PNG/WebP ≤ 5 MB · PDF ≤ 20 MB · video MP4/WebM ≤ 50 MB (Supabase Free's maximum file size).
No service key is used in the browser; uploads go straight to Storage with the admin's own session, and RLS decides.

## 3. Storage – read this before uploading videos
Supabase Free includes **1 GB of files** and **5 GB of egress per month** (shared with answer sheets, see `docs/ANSWER_SHEET_STORAGE_PLAN.md`).
- A 30 MB video watched by 2,000 members = **60 GB of egress** – far beyond Free. **Put videos on YouTube (unlisted) or another video host and add them as a link.**
  This costs ₹0 and loads faster for members on mobile data.
- PDFs: a 2 MB PDF opened by 2,000 members ≈ 4 GB. Keep PDFs small (compress scans; 300–800 KB is typical), or host very popular ones externally.
- Images: compress to WebP (≤ 300 KB).
- **Admin → Storage status** (from 0011) shows usage; keep chapter files under ~300 MB in total on Free.

**Cloudflare R2 (considered, not built):** 10 GB free storage and no egress fees, so it is the right next step if many uploaded videos are needed.
It needs an Edge Function that checks the member's permission and returns a presigned R2 link, plus an R2 account (free, card on file).
Not implemented now because external video links solve the cost problem at ₹0 and keep everything on one platform.
Signed links can be shared by a member while valid (1 h / 10 min). This is the same limit as any signed-URL scheme; it is acceptable for course notes.

## 4. Tests (staging, 1 Dec 2026)
| Test | Result |
|---|---|
| `src/lib/materials.test.ts` – type/size/extension rules, URL check, YouTube embed, paths | 5/5 |
| `tests/db/features.test.ts` – admin create per type, draft/disabled hidden, pending member refused, outsider refused, member cannot insert/upload/delete, forged path, wrong MIME, oversized, reorder, delete | all pass (14/14 in the file) |
| Upload of a 51 MB file | refused with 413 (`docs/verification/pro-readiness/materials-oversize-upload.log`) |
| `tests/e2e/features.spec.ts` – member sees published link and not the draft; chapter info still shown; no sideways scroll on phone/tablet/desktop; admin uploads a PDF with progress, publishes, deletes | pass |
| Full regression (unit 113, DB 60, screen 108 + 1 known flaky) | see `docs/GO_NO_GO_REPORT.md` |

## 5. Rollback
`supabase/rollback/20261201000012.down.sql` (after 0013's rollback). It drops the table, functions, policies and type. Uploaded files are kept;
empty the `chapter-materials` bucket in the dashboard if they should go too. Rehearsed on staging inside an aborted transaction.
