# Official domain `mythreesamskritam.org` – Cloudflare + Vercel setup

_3 Dec 2026 · status: **prepared, nothing purchased or changed** · approved name: `mythreesamskritam.org`_

## 1. What was checked (read-only)
| Check | Result | Source |
|---|---|---|
| Is the domain registered? | **Not registered – appears available.** The .org registry has no record (RDAP 404) and DNS answers NXDOMAIN | `rdap.publicinterestregistry.org`, Cloudflare DNS, 3 Dec 2026 |
| Premium name? | not known until checked in the Cloudflare dashboard search (premium names cost more; Cloudflare shows it at checkout) | – |
| .org supported by Cloudflare Registrar | yes | cloudflare.com/products/registrar |
| Price at Cloudflare | **US$8.50 first year, US$11.20 renewal** (≈ ₹790 and ≈ ₹1,040 at ₹93/US$) – from the third-party tracker cfdomainpricing.com (updated 2 Dec 2026); Cloudflare's own pages give no per-TLD price, so **confirm at checkout**. Indian GST may be added on the card payment | cfdomainpricing.com |
| Markup / extra fees | Cloudflare charges registry + ICANN cost with no markup; WHOIS redaction free; renewals are final (no refunds); auto-renew on by default | Cloudflare Registrar docs |
| Terms | up to 10 years (Cloudflare's general rule; .org-specific limit not stated) | Cloudflare Registrar docs |
| Requirements | verified account e-mail, a payment method, **Cloudflare nameservers are mandatory** for Cloudflare-registered domains; organisation name may be entered as registrant | Cloudflare Registrar docs |
| Vercel project | `nshgamers-projects/mythree` (`prj_efkNrn1Fva570oHujVHzbkwIpo7U`), Vite, output `dist`, region iad1, production `mythree-five.vercel.app`; **no custom domains on the team yet** | `vercel project inspect`, `vercel domains ls` |
| Cloudflare / Vercel connectors in Claude | **not signed in** (Cloudflare MCP and Vercel MCP need authorisation); the Vercel CLI on this computer is signed in as `nshgamer` and was used read-only | – |

## 2. Steps – who does what
### A. Buy the domain (owner, ~10 minutes) – needs your approval and your card
Preferably in an **organisation-owned Cloudflare account** (shared admin mailbox, 2-step verification), not a personal one – see `docs/ACCOUNT_MIGRATION_PLAN.md`.
1. dash.cloudflare.com → **Domain Registration → Register Domains** → search `mythreesamskritam.org`.
2. Check the price shown (and that it is not "premium"). Choose 1 year (or more), auto-renew on.
3. Registrant: organisation name = Maitrī Samskṛta-Samskṛti Pratiṣṭhāna (ASCII spelling), the organisation's address and an e-mail you read (it must be verified within 15 days or the domain is suspended).
4. Pay. Cloudflare creates the DNS zone with Cloudflare nameservers automatically.

### B. Decide the primary address (owner)
Recommended: **`mythreesamskritam.org`** (root) as primary, `www` redirecting to it with a permanent 308. (Either works on Vercel; tell me if you prefer `www`.)

### C. Connect to Vercel (I can do this once you say go – reversible)
1. `vercel domains add mythreesamskritam.org mythree` and `www.mythreesamskritam.org` (adds the domains to the project; the current deployment and `mythree-five.vercel.app` keep working).
2. Vercel then shows the **exact** records to create (usually an A record for the root and a CNAME for `www`, with project-specific values). I will copy them exactly – no guessed values.
3. In Vercel → Project → Settings → Domains: set the root as primary and `www` → redirect 308 to the root.

### D. Cloudflare DNS (with the Cloudflare connector authorised, or by you in the dashboard)
| Item | Setting |
|---|---|
| Root and www records | exactly as Vercel shows, **Proxy status: DNS only (grey cloud)**. Vercel recommends not proxying through Cloudflare: its own edge issues the SSL certificate and handles DDoS protection; an orange-cloud proxy can block certificate renewal and double-cache |
| DNSSEC | Cloudflare → DNS → Settings → Enable DNSSEC (for Cloudflare-registered domains the DS record is added to the registry automatically) |
| SSL/TLS | certificates are issued by Vercel. If any record is ever proxied, Cloudflare SSL mode must be **Full (strict)** – never "Flexible" (redirect loops) |
| Security | free plan defaults (DDoS on), "Always Use HTTPS" on; Bot Fight Mode **off** for the Vercel records (it can block payment webhooks and API calls) |
| CAA (optional) | allow `letsencrypt.org` and `pki.goog` so Vercel can issue certificates |
| Existing records | none yet – nothing to delete. MX/e-mail records are added only with your approval (§4) |
Propagation check: `nslookup mythreesamskritam.org 1.1.1.1` and Vercel → Domains shows "Valid Configuration" + certificate issued (usually minutes; up to 48 h).

### E. Mythree settings that must follow the domain (after your approval, staging first)
| Where | Change |
|---|---|
| Supabase → Authentication → URL Configuration (production) | Site URL `https://mythreesamskritam.org`; add redirect URLs `https://mythreesamskritam.org/**` (keep `mythree-five.vercel.app` during the switch) |
| Supabase → Edge Functions → Secrets → `ALLOWED_ORIGINS` (production) | add `https://mythreesamskritam.org,https://www.mythreesamskritam.org` |
| Cloudflare Turnstile widget | add both hostnames |
| Razorpay (organisation account, later) | website URL = the new domain |
| `vercel.json` CSP | no change needed (the app's own origin is `'self'`) |
No Supabase, Razorpay or production environment-variable change was made today.

## 3. Hosting reminder
Vercel **Hobby** is for non-commercial use. Collecting the ₹151 fee on `mythreesamskritam.org` makes the site commercial (`docs/VERCEL_HOBBY_ASSESSMENT.md`). Decide on Vercel Pro (≈ ₹2,194/month incl. GST) or an alternative before fees go live.

## 4. E-mail for the domain (recommendations – nothing configured)
| Need | Recommendation | Cost |
|---|---|---|
| Receive mail at `info@`, `admin@`, `support@` | **Cloudflare Email Routing** forwards to existing inboxes (adds MX + SPF records for routing) | free |
| Staff mailboxes that also send | Zoho Mail Lite or Google Workspace (Google offers free Workspace for registered non-profits) | ₹0–₹160 per user/month (check current pricing) |
| App e-mails (sign-up confirmation, password reset) | Amazon SES or SMTP2GO from `no-reply@mail.mythreesamskritam.org` (a sub-domain keeps app mail reputation separate) – `docs/SMTP_SETUP.md`, `docs/AMAZON_SES_SETUP.md` | SES ≈ ₹20–60/launch; SMTP2GO free 1,000/month |
| SPF | one TXT per sending (sub)domain, e.g. root `v=spf1 include:_spf.mx.cloudflare.net ~all` if only Email Routing; `mail.` sub-domain gets the SMTP provider's include. Never more than one SPF record per name | – |
| DKIM | the CNAME/TXT keys the chosen provider gives (SES: 3 CNAMEs) | – |
| DMARC | start `_dmarc` TXT `v=DMARC1; p=none; rua=mailto:dmarc@mythreesamskritam.org`, move to `p=quarantine` after 2–4 weeks of clean reports | – |
| Secure SMTP | port 587 STARTTLS (or 465 TLS); SMTP password only in Supabase → Authentication → SMTP; never in the repository or chat | – |

## 5. Awaiting your approval
1. Purchase of `mythreesamskritam.org` (≈ US$8.50 first year, ≈ US$11.20/year renewal; final price at checkout) – done by you in the Cloudflare dashboard.
2. Primary address: root (recommended) or `www`.
3. Adding the domains to the Vercel project `mythree` (reversible; no deployment).
4. Later: production Supabase URL/`ALLOWED_ORIGINS` updates, e-mail records.
