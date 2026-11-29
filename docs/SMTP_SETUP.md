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
