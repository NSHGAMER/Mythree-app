# Static hosting alternatives to Vercel Pro (commercial use)

_29 Nov 2026 · from the providers' official pricing, limits and terms pages read on 29 Nov 2026 · a technical reading, not legal advice · nothing changed_

Mythree's frontend is a static Vite build (an SPA). It needs two things from a host: **one rewrite** (all paths → `/index.html`) and
**custom response headers**, mainly the Content-Security-Policy that is now in `vercel.json`. Supabase, Razorpay and the e-mail provider are unaffected
by the choice of host.

| Host | Free plan and a fee-charging site | Free limits relevant to ~2,000 members | SPA rewrite + CSP header | Cheapest paid | Verdict |
|---|---|---|---|---|---|
| **Vercel Hobby** (today) | Terms §4: *"personal or non-commercial use"* only; no exemption for education/non-profit | generous | yes (`vercel.json`) | **Pro $20 ≈ ₹2,194/month incl. GST** | not suitable once ₹151 is charged, unless you upgrade |
| **Cloudflare Pages** | No commercial-use ban found on the Pages pages. The Self-Serve Subscription Agreement (also for free services) forbids processing or collecting credit-card information **on the web property itself**. Payment must stay entirely inside Razorpay's own checkout (Mythree never sees card data, but Razorpay's checkout runs as a pop-up on our page – see note) | 500 builds/month, 20,000 files, 25 MiB per file; bandwidth not limited on the pages we read | yes – `_headers` (100 rules) and `_redirects` | not stated on the pages we read | **best free candidate** – confirm the card clause with Cloudflare or use Razorpay's hosted payment page |
| **Netlify** | commercial-use rule not stated on the pages we read (governed by the Self-Serve Subscription Agreement and Acceptable Use Policy, not read) | credit-based: 300 credits/month free (bandwidth 20 credits/GB, 10k requests = 2 credits, each production deploy 15 credits) → about 10 GB of traffic if few deploys | yes (`_headers`, `_redirects`) | Personal $9/month (≈ ₹987 incl. GST), Pro $20 | possible; the free credits are tight for launch week |
| **Firebase Hosting (Spark)** | commercial-use rule not stated on pricing/config pages (terms not read) | 10 GB storage, **360 MB/day transfer** (≈ 10.8 GB/month) | yes (`firebase.json` headers + `**` → `/index.html`) | Blaze pay-as-you-go: $0.15/GB beyond free | possible; daily transfer cap could bite on launch day |
| **Render static sites** | commercial-use rule not stated on the pages read | **5 GB bandwidth/month** free, 2 custom domains | yes (dashboard headers + rewrite) | Pro $25/month + usage | too little free bandwidth |
| **GitHub Pages** | not allowed for sites *"primarily directed at … facilitating commercial transactions"*; no custom headers | 100 GB soft bandwidth | rewrite only via 404 trick; **no CSP header** | – | **not suitable** |

### Note on Razorpay and Cloudflare's clause
Mythree never touches card numbers. Razorpay's Standard Checkout opens Razorpay's own secure frame on top of our page, and the card data goes straight
to Razorpay. Whether that counts as "collecting card information on the web property" under Cloudflare's wording is not settled by the text we read.
The cleanest options are to ask Cloudflare support for a written answer, or to switch to Razorpay's redirect flow (payment page hosted by Razorpay).

### Traffic estimate for choosing a plan
The built app is ≈ 3 MB, cached by the service worker after the first visit. 2,000 members × first visit ≈ 6 GB in launch week, then a few hundred MB/month
for updates and new members. Static files only – all data traffic goes to Supabase.

## Recommendation
1. **Lowest risk:** stay on Vercel and move to **Pro (≈ ₹2,194/month incl. GST)** before the ₹151 fee goes live. No code or DNS changes are needed.
   Together with SES (~₹50) and a domain (~₹75) this is ≈ ₹2,320/month, inside the ₹2,500 budget.
2. **Lowest cost:** Cloudflare Pages free plan, after getting Cloudflare's written OK about the card clause, or after switching Razorpay to its hosted
   payment page. This needs porting `vercel.json` headers/rewrites to `_headers`/`_redirects` (a small change, testable on a Cloudflare preview URL),
   with Supabase Auth redirect URLs updated to the new domain.
3. **Not recommended:** GitHub Pages (commercial transactions excluded, no CSP header), Render free (5 GB bandwidth).
No account has been created and nothing has been moved.
