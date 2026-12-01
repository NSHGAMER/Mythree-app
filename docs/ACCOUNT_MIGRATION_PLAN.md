# Account migration plan – personal testing accounts → official organisation accounts

_1 Dec 2026 · **plan only – nothing is migrated now.** Do this after the organisation's head confirms the final name and before charging
real fees. Every step is done by the account owners in their dashboards; credentials never pass through chat or the repository._

## 0. Inventory today
| Service | Used for | Owner today | Plan |
|---|---|---|---|
| Supabase organisation "NSHGAMER's Org" (Free) | production `mythree` + staging `mythree-staging` | personal | §1 |
| Razorpay | test mode on a personal account (staging only); no live keys | personal | §2 – the organisation needs its **own** account for real fees |
| E-mail sender | production: Supabase built-in sender; staging: test Gmail (planned) | – | §3 |
| Vercel (Hobby) | `mythree-five.vercel.app` | personal | §5 |
| GitHub `NSHGAMER/Mythree-app` | code, Actions (backup, restore drill) | personal | §6 |
| Domain | none (ON HOLD) | – | §4 |
| Cloudflare (Turnstile) | not yet created | – | create under the organisation from the start |

## 1. Supabase
1. The organisation creates its own Supabase account with a shared admin mailbox (e.g. `tech@<domain>`), 2-step verification on.
2. In the current org: Organization → Team → invite the organisation account as **Owner**; it accepts.
3. Either transfer the projects (Project Settings → General → **Transfer project** to the organisation's org) or transfer ownership of the
   whole org. Project URLs, keys and data stay the same, so the app needs no change.
4. Remove personal owners afterwards (keep one personal *developer* role if wanted).
5. Billing (if it ever moves off Free) goes on the organisation's card. Plans are per organisation (`docs/LAUNCH_PLAN_BUDGET.md`).
Checks: both projects listed under the new org; Auth users, row counts and storage files unchanged; a test login works; `STAGING_DB_URL` / backup secrets still valid.

## 2. Razorpay
A personal account must **never** collect Mythree fees.
1. The organisation opens its own Razorpay account and completes KYC (registration documents, bank account, PAN, website URL with the
   legal pages – Mythree already has Privacy, Terms, Cookies, Contact).
2. Test mode first: put the organisation's **test** keys on staging (replacing the personal test keys) and repeat T1–T9.
3. After approval: put the organisation's **live** keys + a new webhook secret on production only, add the production webhook
   (`https://yflxqluyvueftocfzqzm.supabase.co/functions/v1/payments-webhook`), run one ₹151 live payment and refund it.
4. Delete the personal test keys and webhook from the personal Razorpay account.

## 3. E-mail sender
1. With the official domain: choose the provider (Amazon SES cheapest, SMTP2GO Starter simplest – `docs/SMTP_SETUP.md` §3), add SPF, DKIM, DMARC.
2. Staging first, then production: Authentication → Emails → SMTP Settings with `no-reply@mail.<domain>`; raise the e-mail rate limit for launch.
3. Remove the staging test Gmail's app password.

## 4. Domain
1. Register the confirmed name in the **organisation's** name (registrar account owned by the organisation, 2-step verification).
2. Point `www`/apex to the host (Vercel or the chosen alternative); add the e-mail DNS records.
3. Update: Supabase Auth Site URL + redirect URLs, `ALLOWED_ORIGINS` secret on both projects, Turnstile hostnames, Razorpay website URL,
   `vercel.json` CSP if it names hosts, links in e-mail templates.

## 5. Hosting
1. If charging fees, Hobby is not allowed for commercial use (`docs/VERCEL_HOBBY_ASSESSMENT.md`). Create the organisation's team (Pro) or the
   chosen alternative under the organisation.
2. Transfer the Vercel project to the team (Project Settings → Transfer), or import the GitHub repository fresh.
3. Recreate environment variables there: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (public), `VITE_TURNSTILE_SITE_KEY` (public).
   No server secrets live in Vercel.

## 6. Code and automation
1. Transfer the GitHub repository to an organisation account (Settings → Transfer). Make it **private** before real member data exists in backups.
2. Re-add Actions secrets in the new location: `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE`, `STAGING_DB_URL`.
3. Update the git remote on developer machines.

## 7. Environment variables and secrets – where each one lives
| Name | Where | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY` | hosting (Vercel) | no (public) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ALLOWED_ORIGINS`, `OTP_PEPPER`, `RESEND_API_KEY`, `ADMIN_NOTIFY_EMAILS` | Supabase → Edge Functions → Secrets (per project) | yes |
| SMTP host/user/password | Supabase → Authentication → SMTP (per project) | yes |
| Turnstile secret | Supabase → Authentication → Attack Protection | yes |
| `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE`, `STAGING_DB_URL` | GitHub → Actions secrets | yes |

## 8. Security checks after the migration
- [ ] No personal account is an owner of any service; at least two organisation people can sign in (one spare), all with 2-step verification.
- [ ] All secrets above were **re-created** (not copied) and old ones revoked: Razorpay keys, webhook secrets, SMTP passwords, database password, backup passphrase.
- [ ] `payments-config` on production shows live mode only after approval; staging shows test mode.
- [ ] Mythree admin accounts: only named organisation staff; remove `admin-test@mythree.test` from anything that is not staging.
- [ ] Backups run green in the new GitHub location; one restore drill passes.
- [ ] Privacy policy names the organisation as data controller and the new contact address.
