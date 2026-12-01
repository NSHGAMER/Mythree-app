# Programme Management

_1 Dec 2026 · branch `feature/professor-requirements` · migration `20261201000013_programmes.sql` · applied and tested on **staging only**_

## 1. What changed on the public Programme page
The existing design is kept exactly: the **180-day Sanskrit journey** heading, the Sanskrit subtitle, the introduction, the
**Recommended / Finish sooner / Or take longer** cards and the rest of the page. Below them there is a new **"Our programmes"** section
that lists every **published** programme from the database. Each card shows:
- name, short description, and (optional) banner, highlights, detailed description, duration;
- the registration fee;
- a status pill: **Registration open** or **Registration closed**;
- the action: **Register now** (open, membership fee), **Ask about registration** (open, separate fee – goes to Contact), or a disabled **Registration closed**.

Changes made by an admin appear on the public page without a code change or redeploy: the list is read fresh from the database on every visit,
again whenever a visitor returns to the tab or the window regains focus, and every minute while the page is open (1 Dec 2026 change; before, a
browser could keep a copy for up to 60 s and an open page never refreshed). The section shows a loading skeleton, a clear message when no
programme is published, and an error message with **Try again** if the list cannot be loaded (before, it silently disappeared).
One outdated sentence on the page about the final exam was corrected to match the current exam options.

## 2. Admin → Programme Management (`/admin/programmes`)
| Action | Notes |
|---|---|
| New programme / Edit | name, web address name (slug), short description, detailed description, highlights (one per line, max 8), registration fee type, programme fee (₹), duration (days) + note, display order, banner image (≤ 2 MB, JPEG/PNG/WebP), status, registration open |
| Publish / Unpublish | only published programmes are visible to visitors |
| Open / Close registration | closed shows "Registration closed" and no action |
| Archive | hides it, closes registration, keeps the row and its history (`archived_at` set). **Restore as draft** brings it back |
| Delete | **drafts only**. Deleting a published or archived programme is refused by the database (`ARCHIVE_INSTEAD_OF_DELETE`) |

Security: only admins can insert/update/delete (RLS with `is_admin()`); visitors can read published rows only; banners are in the
public bucket `programme-banners` with an admin-only write policy.

## 3. Fees – what is and is not changed
| Fee | Behaviour now |
|---|---|
| **₹151 membership/registration fee** | unchanged. Still the only fee the app collects for registration, still mandatory for new members, still from `app_settings.registration_fee`. A programme with fee type **"Membership registration fee"** simply *displays* that live value – if the setting changes, every card follows. |
| **Guru Dakshina** | unchanged – separate, optional donation after registration. Never shown as a programme fee, never combined. |
| **Programme fee (fee type "Separate programme fee")** | **display only.** The card shows the amount and an "Ask about registration" button. **No payment is collected**, and it never replaces or adds to the ₹151. |
| Free | the card shows "Free"; registration still follows the normal membership flow. |

Verified by tests: a member's registration record still shows the ₹151 fee with programmes in place; changing the setting (151 → 175 → 151) changes the membership card at once; the Guru Dakshina table is untouched.

## 4. Proposal for review – collecting a separate programme fee (NOT implemented)
If a programme fee should be paid online later, it should be a **third payment type**, exactly like Guru Dakshina is separate today:
1. New table `programme_enrolments` (member, programme, status `pending/paid/failed/refunded`, amount snapshot, receipt number) with one paid enrolment per member and programme (unique partial index).
2. Order creation in a new Edge Function `programme-order` that reads the amount **from the database** (never from the browser), requires a `confirmed` member (₹151 already paid), reuses one open order per member+programme.
3. Confirmation via the existing signature-checked `payments-webhook`, extended to route by table (`registration_payments` → registration, `contributions` → Guru Dakshina, `programme_enrolments` → programme), plus `payments-reconcile`.
4. Separate receipt series (e.g. `MYP-2026-…`) so registration receipts and member IDs are never affected.
5. Tests: the same duplicate/close-tab/webhook-twice suite as the registration fee.
This changes live payment behaviour, so it needs your approval and Razorpay test-mode runs first. Estimated work: 1–2 days.

## 5. Tests (staging, 1 Dec 2026)
| Test | Result |
|---|---|
| `tests/db/features.test.ts` – visitor sees published only; draft and archived hidden; non-admin cannot insert/update; admin add/edit; fee follows the live setting; separate fee shown as entered; closing registration; archive keeps the row and sets `archived_at`; deleting a published programme refused; member's registration fee still ₹151 | pass |
| `tests/e2e/features.spec.ts` – public page keeps the 180-day content and shows the programme card with "₹151 one-time registration" and **Register now** on phone/tablet/desktop; admin creates a programme with a ₹251 separate fee → card shows ₹251 and **Ask about registration** → archive | pass |

## 6. Rollback
`supabase/rollback/20261201000013.down.sql` (run before 0012's rollback). The frontend handles an empty or missing list by not showing the section.

## 7. Public card layout (owner's sketch, 1 Dec 2026)
Each published programme is its own card with three parts: **(1)** the programme name, centred, with the open/closed status, separated by a
gold line; **(2)** a bordered inner box with the short description and `Registration Fee: ₹…` (from the programme record; membership
programmes show the live ₹151 setting); **(3)** a full-width button at the bottom. One column on phones, two from tablet width, three when
there are three or more programmes. Long names and descriptions wrap inside the card. The banner image (if any) sits above the name;
highlights, duration and the detailed description are kept in the database and in Programme Management but are not shown on the card.

**Button behaviour (approved flows only):**
| Programme | Button |
|---|---|
| Membership fee, registration open | **Register** → the existing Mythree registration (`/register`, ₹151 membership) |
| Separate programme fee, registration open | **Enquire to register** → Contact page. There is **no approved online programme-registration workflow** (fees are display-only); see §4 for the proposal |
| Registration closed | disabled **Registration closed** |
