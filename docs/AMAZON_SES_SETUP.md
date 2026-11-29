# Amazon SES setup for Mythree (Supabase Auth e-mails)

_29 Nov 2026 · facts from the AWS SES documentation read on 29 Nov 2026 · nothing has been created or bought_
Region: **Asia Pacific (Mumbai) `ap-south-1`**, the same region as Supabase.

## 0. What you need first (owner)
- A domain you control (e.g. `mythree.in`). `vercel.app` cannot be used. *Not bought yet – your decision.*
- An AWS account (card required). New accounts get AWS free-tier credits that SES can use. SES pay-per-use is about **$0.10 per 1,000 e-mails**
  (à la carte) or **$0.16 per 1,000** (Essentials, the default plan for new accounts from July 2026). 3,000 e-mails ≈ **₹30–45**, plus GST.

## 1. Verify the domain (Easy DKIM)
1. AWS console → **Amazon SES** (region *Mumbai*) → **Configuration → Identities → Create identity → Domain** → enter `mythree.in`
   (or a sub-domain used only for mail, e.g. `mail.mythree.in`).
2. Keep **Easy DKIM** with **RSA 2048-bit** (the default).
3. SES shows **three CNAME records** (`<token>._domainkey.<domain>` → `<token>.dkim.amazonses.com`). Add all three at your DNS provider exactly as shown.
4. Wait until the identity shows **Verified** and DKIM **Successful**. DNS changes can take up to **72 hours** to be seen; usually minutes.

## 2. SPF via a custom MAIL FROM domain
1. In the identity → **Custom MAIL FROM domain → Edit** → `bounce.mythree.in` (a sub-domain used for nothing else).
   *Behaviour on MX failure:* **Use default MAIL FROM domain**.
2. Publish at `bounce.mythree.in`:
   - **MX** `10 feedback-smtp.ap-south-1.amazonses.com` (exactly one MX record)
   - **TXT** `v=spf1 include:amazonses.com ~all`
3. Status goes *Pending → Success* (up to 72 h).

## 3. DMARC
Publish **TXT** at `_dmarc.mythree.in`: `v=DMARC1; p=none; rua=mailto:dmarc@<an address you read>`
Start with `p=none` (monitor), move to `p=quarantine` after a few weeks of clean reports, and later `p=reject`. Easy DKIM plus the custom MAIL FROM
make both DKIM and SPF align with the From domain, which DMARC requires.

## 4. Leave the sandbox (production access) – do this at least a week before launch
- **Sandbox limits:** 200 e-mails per 24 hours, 1 per second, and only to verified addresses or the mailbox simulator. **Sign-ups from members are impossible in the sandbox.**
- Console → **Account dashboard → Request production access**:
  - Mail type **Transactional**
  - Website URL: the live site
  - Use-case text, e.g.: *"Account confirmation and password-reset e-mails for members who register on our Sanskrit learning platform.
    Recipients request them by signing up. Bounces and complaints are handled through SES notifications; we send no marketing."*
  - Acknowledge the policy on bounces and complaints.
- AWS answers within **96 hours** (initial response).
- **Quota after approval is not guaranteed by the documentation.** AWS's service-quota table lists the defaults as *200 per 24 h* and *1 per second*, adjustable.
  In the request, and if needed in a follow-up **Service Quotas / Support case**, ask for **at least 10,000 e-mails per 24 hours and 5 e-mails per second**.

## 5. Will SES sustain 900 e-mails per hour?
| Need (launch schedule) | Value |
|---|---|
| Peak rate | 6 waves × 150 = 900 per hour = **0.25 e-mails/second** (+ ~10–20 % resends ≈ 0.3/s) |
| Launch-day volume | 2,000 confirmations + resends + password resets ≈ **2,500–3,000 in 24 h** |

- **Rate:** even the default 1 e-mail/second is 4× the needed 0.25/s. Short bursts above the rate are allowed by SES.
- **Daily quota:** the default 200 per 24 h is **far too low**. You need production access **and** a quota of ≥ 5,000 per 24 h (ask for 10,000).
- **Supabase side:** set *Authentication → Rate Limits → e-mails per hour* to **1,200**. Supabase applies its own limit after custom SMTP; the default is 30 per hour.
- **Verdict:** 900/hour is sustainable **only once AWS grants production access with a sufficient daily quota**. This cannot be confirmed before
  the AWS account and domain exist. Check the granted numbers on the SES *Account dashboard* (Sending quota / Maximum send rate) before launch.

## 6. SMTP credentials for Supabase
1. SES console → **SMTP settings** → note the endpoint **`email-smtp.ap-south-1.amazonaws.com`**, port **587** (STARTTLS) or 465 (TLS).
2. **Create SMTP credentials** → this creates a dedicated IAM user that may only `ses:SendRawEmail`. Download the username and password once and store
   them in your password manager. **Never send them in chat or commit them.**
3. Supabase → project → **Authentication → Emails → SMTP Settings**: host `email-smtp.ap-south-1.amazonaws.com`, port `587`, username/password from step 2,
   sender `no-reply@mythree.in` (must be on the verified domain), sender name `Mythree`.
4. Staging first; production only after your approval.

## 7. Testing without hurting your sender reputation
- **Mailbox simulator** addresses (work in the sandbox, do **not** count against the daily quota, are billed like normal e-mails):
  `success@simulator.amazonses.com`, `bounce@…`, `complaint@…`, `ooto@…`, `suppressionlist@…`.
- Supabase Auth rejects some address patterns. Use `success+<n>@simulator.amazonses.com` for volume tests if Supabase accepts the `+tag`; otherwise use
  Gmail `+tag` addresses of your own test inbox (these count against the quota).
- Never send test bursts to made-up addresses: bounces lower your reputation and can pause sending.

## 8. Monitoring
- SES → **Account dashboard**: sends, bounce rate (keep < 5 %), complaint rate (keep < 0.1 %).
- Configure an SNS topic or e-mail notification for bounces and complaints on the identity.
- Supabase → Logs → Auth: look for `mail.send` events and SMTP errors during the waves.
