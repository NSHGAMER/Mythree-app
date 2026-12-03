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

## 6. Approved sequence (3 Dec 2026) – phase 1: `pages.dev` preview only
Approved by the owner: create the Pages project from GitHub, deploy to the temporary `*.pages.dev` address, test, and **only after a second
approval** attach `mythreesamskritam.org`.

### Checks already done (no Cloudflare access needed)
| Check | Result |
|---|---|
| Clean-clone build exactly as Pages runs it (`npm ci`, `npm run build:cloudflare`, staging values, `VITE_DEMO_MODE=true`) | ✅ builds, writes `_headers`, ✓ connected to staging (commit `057f70e`) |
| Same build **without** the staging values | ❌ refused by `check-build-target.mjs demo` → Cloudflare marks the deploy failed instead of publishing a site that is not connected to staging |
| Staging payments | `payments-config` → `{"enabled":false}` – no Razorpay keys, live mode impossible |
| Anonymous reads of `profiles`, `registration_payments`, `audit_log`, `admin_allowlist`, `exam_submission_pages`, `chapter_materials` | none returned / permission denied |
| Anonymous admin function call | `permission denied` |
| Staging Auth settings (public endpoint) | **`disable_signup: false`** – direct API sign-ups are still possible (accounts would be unconfirmed: e-mail confirmation is on, and the built-in mailer only reaches organisation members). **Owner step: turn sign-ups off** (§3 D.3) before the public link is shared |
| `ALLOWED_ORIGINS` on staging | **not set** → the Edge Functions answer every origin (`*`), so the `pages.dev` address and the domain work without a change. Every function still requires a valid user token or a webhook signature, so `*` exposes no data. Left unchanged as instructed; for production it must list the real origins |
| Auth redirects | the app builds them from the page's own address (`https://<project>.pages.dev/auth/callback`, `/reset-password`). Supabase only follows them if they are in staging's **Redirect URLs**; otherwise it falls back to the Site URL. The allow-list cannot be read from here – owner adds `https://*.pages.dev/**` (or the exact project address) and later `https://mythreesamskritam.org/**` |

### Owner step needed – Cloudflare access
The Cloudflare connector is not signed in and this computer has no Cloudflare login, so the project cannot be created from here. Either:
- **Dashboard (≈ 5 min):** Workers & Pages → Create → Pages → **Connect to Git** → authorise the Cloudflare GitHub app for `NSHGAMER/Mythree-app` →
  production branch `feature/professor-requirements`, framework preset *None*, build command `npm run build:cloudflare`, output `dist`,
  variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (staging publishable key), `VITE_DEMO_MODE=true`, `NODE_VERSION=24` → Save and Deploy.
  Do **not** add a custom domain. Send me the `https://….pages.dev` address.
- **Or** authorise Cloudflare in Claude Code (`/mcp`) and I create it with the same settings.

### Phase-1 tests I run on the `pages.dev` address
`BASE_URL=https://<project>.pages.dev E2E_DEMO=1 npx playwright test demo-site public` (all public routes, refresh, banner, canonical,
robots/sitemap, 4 screen sizes) + staging-login tests for the admin pages and a member + response headers (CSP, HSTS) + a check that the
loaded JavaScript only contains the staging project address.

## 7. Rollback
| Situation | Action | Effect |
|---|---|---|
| Bad preview build | Pages project → Deployments → an earlier deployment → **Rollback to this deployment** | instant; nothing else changes |
| Take the preview offline | Pages project → Settings → **Delete project** (or pause automatic deployments) | the `pages.dev` address stops; GitHub, Supabase and Vercel unaffected |
| After the domain is attached (phase 2) | Pages project → Custom domains → **Remove** `mythreesamskritam.org`; delete the `www` CNAME and the redirect rule | the domain stops serving the site within minutes; DNSSEC/SSL settings can stay |
| Code | `git revert` the demo commits on `feature/professor-requirements`; `main` was never changed | – |
Vercel production (`mythree-five.vercel.app`), Supabase production and `main` are not touched in any phase.
