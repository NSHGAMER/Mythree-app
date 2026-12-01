# Remaining owner actions

_1 Dec 2026 · everything is on **staging** unless it says otherwise · never paste a password, key, secret or connection string into chat_

## Before the demonstration
### 1. Staging administrator login – ✅ DONE (1 Dec 2026)
You created `subramanyaharithas33@gmail.com` in the dashboard (03:22 UTC). Because the allow-list held a different spelling, the sign-up
trigger made it an unpaid member. I then applied the documented staging process for an existing account: allow-list corrected (old entry
removed), role → admin, registration → confirmed, member ID SUBR0000, audit-log entry written. No other account was created.
Verified as your user inside the database: all admin functions allowed; the same calls as a normal member → FORBIDDEN.

_Original instructions, kept for reference:_
**What I found and did:** your e-mail had **no** Mythree login on staging (being a collaborator on the Supabase project does not create one;
staging had 307 logins, all `@mythree.test` test accounts). I did **not** create an account or a password. I added your e-mail to staging's
admin allow-list (`public.admin_allowlist`), which is how Mythree makes admins: when a login with an allow-listed e-mail is created, the
sign-up trigger makes it an **admin**, confirmed, with no fee. A dry run inside a cancelled transaction confirmed the result
(role admin, status confirmed, member ID `SUBR0000`); nothing was kept.

**Your step – recommended (no e-mail needed):**
1. Supabase Dashboard → project **mythree-staging** → **Authentication → Users → Add user → Create new user**.
2. E-mail: your own address (the one on your Supabase account). Password: one **you** choose, saved in your password manager.
   Tick **Auto Confirm User**. → **Create user**.
3. Start the staging site (`docs/DEMONSTRATION_GUIDE.md`, "Before the demonstration") and sign in at **http://localhost:4173/login**.
   You land on **/admin**.
4. Tell me "admin created" – I check the role in the database (I never need your password).

**Alternative – invitation e-mail:** Authentication → Users → **Add user → Send invitation**. Staging's built-in mailer only delivers to
members of the Supabase organisation (you are one) and at most ~2 e-mails per hour. First set Authentication → **URL Configuration**:
Site URL `http://localhost:4173`, redirect URL `http://localhost:4173/**`. Open the e-mail on the computer running the site, then go to
`http://localhost:4173/reset-password` to set your password.

Do **not** register through the public Register page: that creates a member and charges the ₹151 flow.
**To change or reset your password later:** Supabase → Authentication → Users → your user → **Send password recovery** (needs the URL
configuration above), or use **Forgot password** in the app once staging e-mail (#4) is set up.

**Permissions your account will have** (same role as the test admin that the automated tests use – verified 1 Dec): member table and
details, registrations and member IDs, launch monitor, final exam and dispatch, exam schedules, evaluation and results, chapters and questions,
learning materials, programme management, daily/weekly tests, video lessons, Guru Dakshina records, chatbot FAQs, messages, notifications,
settings, storage warnings. Members cannot reach any of these (403 page, and every admin function is refused by the database).

**About the existing test admin:** staging already had one admin, `admin-test@mythree.test`, created on 27 Nov for the automated tests
(it has no real person behind it). I did not create any other admin. If you want only your account to be admin during the demonstration,
tell me and I will set the test admin to "member" afterwards and back before the next test run – the tests need it.

## To finish the in-progress work
| # | Action | Where | Unblocks | Guide |
|---|---|---|---|---|
| 2 | Razorpay **TEST MODE** keys + webhook secret (your personal account, test mode only, never live keys) | Supabase → mythree-staging → Edge Functions → Secrets: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ALLOWED_ORIGINS`; Razorpay → Webhooks | real test checkout, webhook, recovery tests T1–T9 | `docs/RAZORPAY_TEST_MODE.md` §2–3, §8 |
| 3 | GitHub secret **`STAGING_DB_URL`** (staging session-pooler URI with the staging database password) | GitHub → repository → Settings → Secrets and variables → Actions | real `pg_dump` backup + restore drill | `docs/BACKUP_RESTORE.md` §3 |
| 4 | Staging e-mail: separate test Gmail + app password via Gmail SMTP (₹0, no domain) | Supabase → mythree-staging → Authentication → Emails → SMTP Settings; URL Configuration (Site URL `http://localhost:4173`) | e-mail confirmation and password-reset tests | `docs/SMTP_SETUP.md` §6–7 |
| 5 | Note the current staging Auth limits, enable Turnstile on staging, then raise the limits | Cloudflare → Turnstile; Supabase → mythree-staging → Authentication → Attack Protection, Rate Limits | shared Wi-Fi and wave tests | `docs/TURNSTILE_SETUP.md` (last section) |
| 6 | Real chapter content (the 12 chapters are placeholders) | app → Admin → Chapters & questions, Learning materials | real learning content | – |

## Decisions that need your approval
| # | Decision | Notes |
|---|---|---|
| 7 | Production rollout of migrations 0005–0015, Edge Functions and the new frontend | step-by-step plan with rollbacks: `docs/PRODUCTION_ROLLOUT.md`. Nothing is done in production without your written approval |
| 8 | Collecting a separate programme fee online | proposal: `docs/PROGRAMME_MANAGEMENT.md` §4 (fees are display-only now) |
| 9 | Hosting plan for charging fees (Vercel Hobby is non-commercial) | `docs/VERCEL_HOBBY_ASSESSMENT.md`, `docs/HOSTING_ALTERNATIVES.md` |

## Later (when the organisation's head confirms the name)
| # | Action | Guide |
|---|---|---|
| 10 | Official domain (ON HOLD – nothing bought) | `docs/SMTP_SETUP.md` §6, `docs/ACCOUNT_MIGRATION_PLAN.md` |
| 11 | Move Supabase, Razorpay, e-mail, hosting and GitHub to organisation-owned accounts | `docs/ACCOUNT_MIGRATION_PLAN.md` |
