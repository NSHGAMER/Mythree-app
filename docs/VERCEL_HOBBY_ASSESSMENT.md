# Vercel Hobby plan – is Mythree eligible with a mandatory ₹151 registration fee?

_29 Nov 2026 · based on Vercel's Terms of Service (last updated 19 Oct 2026), the fair-use guidelines and the Hobby/pricing pages (updated 12 Nov 2026)._
_This is a technical reading of public terms, not legal advice. Nothing has been changed on Vercel._

## What Vercel says
- **Terms of Service, §4 "Hobby Plan":** Hobby may be used only for **"personal or non-commercial use"**.
- Vercel **reserves the right to disable or remove** Hobby projects **with or without notice**, and may terminate Hobby projects without notice for any reason.
  Termination for breach can also follow a 10-day notice (§19.1).
- **"Commercial" is not defined.** None of the pages we read gives examples (payments, organisations, donations, education).
  There is **no stated exemption** for non-profit, educational or charitable use.
- Pricing page: Pro is for "professional developers, freelancers, and businesses". **Pro costs $20 per developer seat per month** (viewer seats free) and
  includes $20 of usage credit.

## How Mythree fits
| Fact about Mythree | Points towards |
|---|---|
| Every new member **must pay ₹151** before getting access (a paid membership) | commercial |
| Optional **Guru Dakshina** payments via Razorpay | commercial (donation-like, still money collected through the site) |
| Run for an organisation with 1,000–2,000+ members, not a personal project | commercial / organisational |
| Educational, possibly non-profit purpose | Vercel gives **no** exemption for this |

## Assessment
- A mandatory paid registration makes Mythree **very likely "commercial use"** under the plain meaning of Vercel's Hobby terms, even if the organisation is non-profit.
  Hosting it on Hobby therefore carries a **real risk that Vercel disables the site without notice**, possibly during launch.
- Today, production does not yet charge the fee (the ₹151 flow is only on the branch/staging). The risk starts when the paid registration goes live.
- **Recommended:** before the ₹151 fee is switched on in production, either
  1. move the Vercel project to **Pro – 1 developer seat: $20 ≈ ₹1,859/month, ₹2,194 incl. GST**, or
  2. move the static website to a host whose free plan allows commercial use. *Cloudflare Pages is often used this way; check its current terms before relying on it.*
     The app is a static Vite build, so it can run on any static host. Supabase stays as it is.
  3. You could also ask Vercel sales/support for a written opinion on your case (non-profit/educational), and keep the reply.

## Budget impact (₹1,000–₹2,500/month)
| Choice | ₹/month incl. GST | Fits with SES (~₹50) + domain (~₹75)? |
|---|---|---|
| Vercel Pro (1 seat) | ≈ ₹2,194 | ✅ just (≈ ₹2,320 total) |
| Vercel Pro + SMTP2GO Starter | ≈ ₹3,290 | ❌ |
| Free static host that permits commercial use + SES | ≈ ₹125 | ✅ |

**Decision needed:** stay on Vercel and budget Pro from the fee launch, or move hosting. **No upgrade has been made.**
