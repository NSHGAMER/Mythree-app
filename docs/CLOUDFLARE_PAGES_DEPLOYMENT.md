# Publishing the demonstration site at https://mythreesamskritam.org (Cloudflare Pages)

_3 Dec 2026 · status: **prepared and tested locally – waiting for your approval before anything goes public** ·
production (`mythree-five.vercel.app`, Supabase `mythree`) is not touched_

## 1. Is Cloudflare Pages compatible? – Yes
| Checked | Finding |
|---|---|
| Build | Vite static build: `npm run build:cloudflare` → `dist/` (also writes `dist/_headers`) |
| Server code on Vercel | none – no `api/` folder, no Vercel functions. All server logic is in Supabase Edge Functions |
| SPA routing / refresh | Cloudflare Pages serves `index.html` for unknown paths when the site has no top-level `404.html` (Mythree has none). Tested on the demo build: `/`, `/about`, `/programme`, `/app/learn`, `/admin/programmes` open directly and survive refresh; unknown pages show the app's 404 |
| Security headers / CSP | `vercel.json` headers are converted to Cloudflare's `_headers` file by `scripts/cloudflare-headers.mjs` (same CSP, HSTS, frame and cache rules) |
| Environment variables | only public build values: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, optional `VITE_TURNSTILE_SITE_KEY`, plus `VITE_DEMO_MODE=true`. No secret is needed on Cloudflare |
| Uploads / storage | browser → Supabase Storage directly (signed URLs) – host-independent |
| Auth redirects | built from `window.location.origin` → automatically `https://mythreesamskritam.org`; the address must be allowed in staging Auth (owner step 3) |
| Payments | Razorpay runs through Supabase Edge Functions; staging has no keys, so no payment can happen. Live mode stays off |
| PWA / service worker | works (PWA tests pass on the demo build) |
| Cost | Cloudflare Pages free plan (500 builds/month, unlimited requests and bandwidth, commercial use allowed) – **₹0**, no purchase |

## 2. What was added for the public demonstration (committed, not deployed)
| Change | Detail |
|---|---|
| Demonstration mode (`VITE_DEMO_MODE=true`) | a slim banner on every page: "Demonstration version – registration and payments are not open yet."; the last registration step stops with a friendly message instead of creating an account in the staging database. Logins (admin, test members) work. Off in every other build |
| Google | title and description now include "Mythree Samskritam"; canonical and `og:url` always use `https://mythreesamskritam.org` + the page path; WebSite structured data; `robots.txt` allows public pages, keeps `/app`, `/admin`, `/auth` out and names the sitemap; `public/sitemap.xml` with the 8 public pages |
| Tests | `src/lib/site.test.ts` (canonical, sitemap = public pages, robots does not block Googlebot, title/description); `tests/e2e/demo-site.spec.ts` (direct navigation + refresh on all public routes, banner, canonical, login redirect, robots/sitemap) – 4/4 unit, 12/12 screen on 4 devices; public suite 38/38 on the demo build |
| Database check | the demo build talks only to **staging** (`mxxkpcincouaniqryzfy`); no production host and no secret key in the bundle (scanned) |

## 3. Proposed deployment – needs your approval
The Cloudflare connector is not signed in, so either you authorise it (Claude Code → `/mcp` → cloudflare) and I do steps A–C, or you click them:

**A. Create the Pages project** – Cloudflare dashboard → Workers & Pages → Create → **Pages → Connect to Git** → `NSHGAMER/Mythree-app`
| Setting | Value |
|---|---|
| Project name | `mythree` (gives `mythree.pages.dev`; any free name works) |
| Production branch | `feature/professor-requirements` (no merge to `main` needed) |
| Build command | `npm run build:cloudflare` |
| Build output directory | `dist` |
| Environment variables (Production) | `VITE_SUPABASE_URL` = `https://mxxkpcincouaniqryzfy.supabase.co` · `VITE_SUPABASE_PUBLISHABLE_KEY` = staging **publishable** key (public, from Supabase → Project Settings → API) · `VITE_DEMO_MODE` = `true` · `NODE_VERSION` = `24` |
Then open `https://mythree.pages.dev` and check it before adding the domain.

**B. Root domain** – Pages project → Custom domains → **Set up a custom domain** → `mythreesamskritam.org`. Because the domain's DNS is in the same Cloudflare account, Cloudflare creates the record itself (a proxied CNAME at the root to `mythree.pages.dev`, flattened) and issues the HTTPS certificate automatically – no manual DNS values.

**C. www → root** – (1) DNS → add `www` CNAME `mythree.pages.dev`, **Proxied**; (2) Rules → Redirect Rules → create: *Hostname equals* `www.mythreesamskritam.org` → *Dynamic* `concat("https://mythreesamskritam.org", http.request.uri.path)`, status **301**, preserve query string.
SSL/TLS: mode **Full (strict)**, "Always Use HTTPS" on, DNSSEC on (DNS → Settings).

**D. Staging Supabase (you, dashboard – staging only)**
1. Authentication → URL Configuration → add redirect URL `https://mythreesamskritam.org/**` (Site URL may stay as is, or become the domain).
2. Edge Functions → Secrets → `ALLOWED_ORIGINS` → add `https://mythreesamskritam.org` (keep the existing values).
3. Recommended while the site is a public demo: Authentication → Sign In / Providers → turn **off** "Allow new users to sign up". The banner pauses sign-ups in the website, but this also stops sign-ups made directly against the API. Admin-created users still work.

**E. Checks after going live** (I run them): every public route and refresh, `www` → root 301, HTTPS certificate, `robots.txt`, `sitemap.xml`, admin login and an admin page, a member login, no console errors.

**Undo:** remove the custom domain from the Pages project (the domain stops serving the site); the Vercel site is unaffected throughout.

## 4. Google Search Console (after the site is live)
1. search.google.com/search-console → **Add property → Domain** → `mythreesamskritam.org`.
2. Verify with the DNS TXT record Google shows (Search Console offers automatic verification with Cloudflare; otherwise add the TXT record in Cloudflare DNS).
3. **Sitemaps** → submit `https://mythreesamskritam.org/sitemap.xml`.
4. **URL inspection** → `https://mythreesamskritam.org/` → *Request indexing*.
Google decides when and how the site appears; new sites usually take days to weeks, and a search for "Mythree Samskritam" is not guaranteed to show it first immediately.

## 5. Production later
This is a demonstration on the staging database. For the real launch the same Pages project switches to the production Supabase values after the production rollout is approved (`docs/PRODUCTION_ROLLOUT.md`), with `VITE_DEMO_MODE` removed.
