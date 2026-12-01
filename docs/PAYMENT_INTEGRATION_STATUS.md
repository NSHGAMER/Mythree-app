# Razorpay payment integration – status

_1 Dec 2026 · staging only · Razorpay **TEST MODE** only_

> **Status: IN PROGRESS.** Razorpay integration is prepared. Test-mode checkout, webhook verification and payment recovery are undergoing
> integration and validation.

Real payment integration is **not** complete: no test-mode checkout or signed webhook from Razorpay has run yet, because staging has no
test keys (`payments-config` returns `enabled:false`). No live keys exist anywhere in this project; no real money has been collected.

## 1. What exists and how it was verified
| # | Item | Implementation | Verified |
|---|---|---|---|
| 1 | Mandatory ₹151 fee | `app_settings.registration_fee` (151), `registration_payment_required = true`; new members are `pending_payment` and cannot learn until paid | gate triggers – `registration_suite.sql` (`REGISTRATION_PENDING`), e2e "pending member is sent to the ₹151 page" |
| 2 | Order creation | Edge Function `registration-order`: amount read **from the database**, never from the browser; member must be signed in and pending | code review; staging returns `PAYMENTS_NOT_CONFIGURED` without keys |
| 3 | One open order | unique index `registration_payments_one_open` (0010); the function re-uses the open order | `resume_suite.sql`: second open order refused |
| 4 | Signed webhook | `payments-webhook` checks `x-razorpay-signature` (HMAC-SHA256 with the webhook secret) before reading the body | forged signature → **401** on staging (1 Dec); `_shared/crypto.test.ts`. With no secret set it fails closed |
| 5 | Duplicate webhooks | `mark_registration_paid` locks the row; the same payment again returns `already:true` | `resume_suite.sql`, `same_order_suite.sql` |
| 6 | Payment status verification | `registration-verify` checks the Checkout signature **and** asks Razorpay that the payment is captured for the same order and amount; `registration-status` re-checks on demand | code review; live part needs keys |
| 7 | Activation only after verified payment | only `mark_registration_paid` (service role only – members cannot call it) confirms; admins can confirm cash payments with a reference (audited) | `admin_access.test.ts` (members cannot call admin or payment functions), `integration.test.ts` |
| 8 | Receipts | `MYR-YYYY-NNNNNN` from a sequence, unique; one paid row per member | `same_order_suite.sql`: receipts = 1 |
| 9 | Failed-payment recovery | `mark_registration_failed`; the member can pay again (new order) | `registration_suite.sql` |
| 10 | Interrupted checkout | webhook confirms within seconds; "Check payment status"; reconciliation every 10 min | `resume_suite.sql`; cron job `mythree-reconcile-payments` on staging |
| 11 | Refund preparation | duplicate payments are **flagged, never confirmed twice**: (a) a second order paid by an already-paid member → `DUPLICATE_PAYMENT_REFUND_REQUIRED`; (b) **new 1 Dec:** a second payment captured on the **same** order → `registration_payment_extras` + admin notification "refund needed" (before, it was silently ignored). Refunds are made by the owner in the Razorpay dashboard | `registration_suite.sql`, `same_order_suite.sql` (migration 0015) |
| 12 | Reconciliation | `payments-reconcile` (every 10 min): confirms captured payments that were missed, expires unpaid orders after 24 h | deployed + scheduled on staging; Launch monitor shows open orders > 15 min |
| 13 | Separation from Guru Dakshina | separate table `contributions`, separate functions and receipts; the webhook routes by table | `features.test.ts`, code review |

Order ownership and tampering: members cannot insert or update payment rows (RLS + revoked grants), cannot call `mark_registration_*`,
and can only read their own rows (`admin_access.test.ts`). The amount is checked against the stored order (`AMOUNT_MISMATCH`).

## 2. Where the test credentials go (you enter them; never in chat, the repository or a `VITE_` variable)
Supabase → project **mythree-staging** → **Edge Functions → Secrets**:
| Secret | Value |
|---|---|
| `RAZORPAY_KEY_ID` | Test Key ID `rzp_test_…` (Razorpay Dashboard → Test Mode → Account & Settings → API Keys) |
| `RAZORPAY_KEY_SECRET` | the matching Test Key Secret |
| `RAZORPAY_WEBHOOK_SECRET` | a long random string you choose, also entered in Razorpay → Webhooks |
| `ALLOWED_ORIGINS` | `http://localhost:4173,http://127.0.0.1:4173` |
Razorpay webhook (Test Mode): URL `https://mxxkpcincouaniqryzfy.supabase.co/functions/v1/payments-webhook`, events `payment.captured`, `payment.failed`.
Check: `https://mxxkpcincouaniqryzfy.supabase.co/functions/v1/payments-config` must show `"test_mode":true`. Full steps: `docs/RAZORPAY_TEST_MODE.md`.

## 3. Test plan once keys are set (`docs/RAZORPAY_TEST_MODE.md` §8)
T1 success · T2 failure · T3 closed tab · T4 captured but browser interrupted · T5 duplicate webhook · **T6 invalid signature (PASS)** ·
T7 repeated status requests · T8 activation only after verified payment · T9 no duplicate receipts or member IDs.
The member side needs a pending member login: use one of the existing synthetic pending test accounts (`pending+1..5@mythree.test`), no new account.

## 4. Remaining payment work
1. Owner: test keys + webhook secret on staging.
2. Run T1–T9 with the Launch monitor open; record payment IDs in `docs/verification/razorpay-test-run.md`.
3. Optional (needs approval): record refunds automatically from Razorpay's `refund.processed` webhook.
4. Production: live keys only after the organisation's own Razorpay account exists (`docs/ACCOUNT_MIGRATION_PLAN.md`) and you approve the rollout.
