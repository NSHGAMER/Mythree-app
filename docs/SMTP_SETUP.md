# Custom SMTP for Supabase Auth – setup guide and provider comparison

_29 Nov 2026 · prices read from the providers' official pricing pages on 29 Nov 2026 · 1 USD = ₹92.97 (x-rates, 29 Nov 05:51 UTC) · GST 18 % added where shown_

## 1. Why this is needed now
- **Production today:** the Auth log for the confirmation e-mail sent on **28 Nov 2026 06:27 UTC** shows `mail_from: noreply@mail.app.supabase.io`.
  That is Supabase's **built-in** sender, so production has **no custom SMTP** (checked read-only; nothing changed).
- The built-in sender allows **2 e-mails per hour** and is meant for development. On staging, our first sign-up attempt was refused with
  `over_email_send_rate_limit`. With the built-in sender, the 3rd member in any hour cannot get a confirmation e-mail.
- After a custom SMTP provider is connected, Supabase applies **30 e-mails/hour** until you raise it in *Authentication → Rate Limits*.

## 2. Prerequisite for every provider: your own domain
Providers only send reliably from a domain whose DNS you control (SPF, DKIM, optionally DMARC records). `mythree-five.vercel.app` cannot be
used, because you cannot add DNS records to `vercel.app`. **You need a domain** such as `mythree.in` or `mythree.org`. A domain typically costs
a few hundred rupees a year at an Indian registrar (an estimate – please check your registrar). The website can stay on Vercel; the domain is
needed for e-mail at minimum. Sender address example: `no-reply@mail.<your-domain>`.

## 3. Provider comparison for ~2,000 confirmation e-mails in 1–2 hours
| Provider | Free tier | Cheapest plan that covers 2,000 in a day | Monthly cost in ₹ (incl. 18 % GST) | Notes |
|---|---|---|---|---|
| **Amazon SES** | AWS free-tier credits for new accounts | pay per use: **$0.10 per 1,000** (à la carte) / $0.16 per 1,000 (Essentials, default for new accounts) | **≈ ₹20–60** for the launch (2,000–3,000 e-mails) | new accounts start in a **sandbox: 200 e-mails/24 h, 1/s, verified recipients only**; request production access, answered "within 96 hours" → **apply at least a week before launch**. Cheapest, most setup work. |
| **SMTP2GO** | 1,000 e-mails/month | Starter **$10/month**, 10,000 e-mails | **≈ ₹1,097** | sign-up needs a work (non-Gmail) e-mail address; hourly limit not stated |
| **Mailgun** | 100 e-mails/day | Basic **$15/month**, 10,000 e-mails, no daily limit | **≈ ₹1,646** | free tier is far too small for launch day |
| **Resend** | 3,000/month but **100/day** | Pro **$20/month**, 50,000 e-mails, no daily limit | **≈ ₹2,194** | simplest developer experience; no education pricing |
| Brevo | – | – | – | pricing page did not load its plan details (JavaScript); not evaluated |
| Zoho ZeptoMail | first credit (10,000 e-mails) free per the Zoho credit page | price per credit not shown on the page we read | – | worth asking Zoho India for a quote; credits valid 6 months |

No provider page showed INR prices; card payments in USD may add a 2–3.5 % forex fee.

**Recommendation within the ₹1,000–₹2,500 budget:**
- **Amazon SES** if you can set it up at least a week before launch (cost is negligible).
- Otherwise **SMTP2GO Starter for the launch month** (≈ ₹1,097), downgrading afterwards to its free 1,000/month.

## 4. Setup steps (staging first, production only after your approval)
1. Buy or choose the domain. Add the provider's **SPF**, **DKIM** (and **DMARC**: `v=DMARC1; p=none; rua=mailto:<you>`) DNS records and wait until the provider shows *verified*.
2. Create SMTP credentials in the provider: host, port 587 (STARTTLS), username, password. Store them in your password manager only. **Never paste them in chat or the repository.**
3. Supabase Dashboard → project **mythree-staging** → **Authentication → Emails → SMTP Settings** → *Enable custom SMTP* →
   sender e-mail `no-reply@mail.<domain>`, sender name `Mythree`, host, port, username, password → Save.
4. **Authentication → Rate Limits** → *Rate limit for sending emails*: set it to the launch schedule's value (see `docs/LAUNCH_PLAN_BUDGET.md` §4: **1,200 per hour** during launch).
5. **Authentication → Emails → Templates** → check the *Confirm signup* template wording; keep `{{ .ConfirmationURL }}`.
6. **Authentication → URL Configuration**: Site URL = the live site, plus the redirect URLs (`/auth/callback`).
7. Test on staging: register with 2–3 real addresses you own (Gmail `+tag` addresses are fine), and confirm the e-mails arrive in the **inbox**, not spam.
   Check the provider's dashboard for bounces.
8. Production (after approval): repeat steps 3–7 on project **mythree**.

## 5. Deliverability checklist
- [ ] SPF and DKIM verified; DMARC record published
- [ ] Sender name "Mythree", plain clear subject, no URL shorteners
- [ ] Test arrives in Gmail inbox and in a college mail system
- [ ] Bounce/complaint notifications go to an address you read
- [ ] Never send test bursts to made-up addresses (bounces damage the domain's reputation). For volume tests use Amazon SES's mailbox simulator
      or Gmail `+tag` addresses of your own test account.

## 6. Staging test without a domain (1 Dec 2026) – SMTP2GO free + Gmail sender?
You asked for SMTP2GO's free plan on **staging**, using your personal Gmail as the sender only if that is supported and safe.

**What I could check**
- `_dmarc.gmail.com` (DNS lookup, 1 Dec 2026): `v=DMARC1; p=none; sp=quarantine; rua=mailto:mailauth-reports@google.com`.
- Google's sender guidelines (support.google.com/a/answer/81126) list as a requirement: *"Don't impersonate Gmail From: headers."* They also say Gmail
  "will begin using a DMARC quarantine enforcement policy" for such mail. A third-party service (SMTP2GO, SES, Resend …) cannot DKIM-sign or
  SPF-align for `gmail.com`, so a `From: you@gmail.com` sent through it **fails DMARC alignment**. Today (`p=none`) it may still arrive, but often in spam,
  and Google says delivery "might" be affected.
- SMTP2GO's own help pages refused automated reading (HTTP 403), so I could **not** confirm whether SMTP2GO lets you verify a single `@gmail.com`
  sender, nor its free-plan hourly limit. On 29 Nov its sign-up form rejected a Gmail address ("work e-mail" required).

**Recommendation for the staging test (₹0, no domain, no DMARC problem): use Gmail's own SMTP with a separate test Gmail account**
Mail sent through `smtp.gmail.com` by the Gmail account itself is signed by Google, so SPF/DKIM/DMARC all pass.
1. Create a **new** Gmail account just for this (for example `mythree.staging.test@gmail.com`). Do not use your main personal mailbox: an app password gives full mail access.
2. In that account: Google Account → Security → turn on 2-Step Verification → **App passwords** → create one named "Supabase staging". Keep it in your password manager.
3. Supabase → **mythree-staging** → Authentication → Emails → SMTP Settings → Enable custom SMTP:
   host `smtp.gmail.com`, port `587`, username = that Gmail address, password = the app password, sender e-mail = the same address, sender name `Mythree (staging)`.
4. Authentication → Rate Limits → e-mails per hour: **100** for this test (personal Gmail allows about 500 recipients a day; Google may lock the account if exceeded).
5. Test: sign up on the staging preview with `+tag` addresses of your Gmail inbox (`yourname+t1@gmail.com`), confirm each e-mail arrives in the **inbox** and the link confirms the account.
   I run `loadtest/registration-e2e.mjs` once you tell me (only) the inbox address.

If you still prefer SMTP2GO: sign in to SMTP2GO → *Sending → Verified Senders* and see whether "Single sender e-mails" accepts your Gmail address.
If it does, the settings are host `mail.smtp2go.com`, port `2525` or `587`, an SMTP user created under *Sending → SMTP Users*. Expect the DMARC issue above.

**Not suitable for the launch.** Gmail SMTP (≈ 500/day) and a Gmail From address are for the staging test only. Production keeps the built-in sender until
the official domain exists; **no production SMTP change is made**.

**When the official domain arrives (domain purchase is ON HOLD – nothing bought)**
1. Choose the provider (§3: Amazon SES cheapest, SMTP2GO Starter simplest for the launch month).
2. Add SPF, DKIM and DMARC records for `mail.<domain>`; wait for "verified".
3. Staging: replace the Gmail SMTP settings with the provider's, sender `no-reply@mail.<domain>`; repeat the test.
4. Production (after your approval): same settings, then rate limit 1,200/hour for launch day.
5. Remove the staging app password (Google Account → App passwords → delete).

## 7. Current staging e-mail setup and how to test it (1 Dec 2026)
**Today:** staging uses Supabase's **built-in** sender. It delivers only to members of the Supabase organisation and about 2 e-mails per hour,
so real member sign-ups cannot be confirmed by e-mail on staging. Production also uses the built-in sender (unchanged).

**Temporary testing options (no domain):**
| Option | Cost | Use |
|---|---|---|
| Built-in sender | ₹0 | only for your own admin invitation / password recovery (you are an organisation member) |
| **Gmail SMTP with a separate test Gmail + app password** (recommended, §6) | ₹0 | sign-up confirmation and password-reset tests, ≈ 100/hour |
| SMTP2GO free with a Gmail sender | ₹0 | possible only if SMTP2GO accepts the address; fails DMARC alignment (§6) |

**Secure sender configuration:** the SMTP password (app password) is typed only into Supabase → Authentication → Emails → SMTP Settings.
It is never stored in the repository, in Vercel, or in chat. Sender name `Mythree (staging)`.

**Tests once configured (staging):**
1. Authentication → URL Configuration: Site URL `http://localhost:4173`; redirect URLs `http://localhost:4173/**`.
2. Sign-up confirmation: register with `yourtest+s1@gmail.com` on the local staging site → e-mail arrives (inbox, not spam) → link confirms →
   login lands on the ₹151 page. (This creates one synthetic test member – do it after the demonstration, or with your approval.)
3. Password reset: **Forgot password** with the same address → e-mail → `/reset-password` → new password works, old one does not.
4. Wrong/unknown address: the app shows the same neutral message (no account enumeration).
5. Check Authentication → Logs for `mail_from` = the test Gmail.

**Future migration to the official domain:** see §6 "When the official domain arrives" and `docs/ACCOUNT_MIGRATION_PLAN.md` §3.
