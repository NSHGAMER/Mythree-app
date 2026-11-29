// Mythree – complete registration end-to-end test (STAGING ONLY). PREPARED, NOT YET RUN: it needs the owner's custom SMTP,
// Razorpay TEST keys and raised Auth rate limits on staging (see docs/LAUNCH_PLAN_BUDGET.md §6).
//
// Every member goes through the REAL production path, nothing is simulated except the person clicking the e-mail link:
//   1  POST /auth/v1/signup           real Supabase Auth: password hashing, handle_new_user trigger, confirmation e-mail via custom SMTP
//   2  confirmation link              token read with scripts/staging_e2e_helpers.sql, then the real GET /auth/v1/verify
//   3  POST /auth/v1/token            real password login
//   4  registration-order             real Edge Function → real Razorpay TEST order (₹151)
//   5  payment                        Razorpay test mode has no public "pay" API, so the payment is completed by
//                                      (a) PAY_MODE=webhook  – a payment.captured event signed with the staging webhook secret
//                                          (exercises payments-webhook → mark_registration_paid → member ID), or
//                                      (b) a few members via Playwright on the real Checkout with success@razorpay (tests/e2e, manual run)
//   6  registration-status            real "Check payment status" → expects status confirmed + member ID
//   7  my_registration                expects confirmed, one paid row, receipt MYR-…
// Sign-ups use Gmail "+tag" addresses of ONE test inbox you own (E2E_INBOX=yourtestaccount@gmail.com) so no e-mail goes to strangers
// and nothing bounces. Waves follow the launch schedule (default 150 members over 5 minutes, then a 10-minute pause).
//
//   E2E_INBOX=you@gmail.com E2E_RUNNER_PASSWORD=... RAZORPAY_WEBHOOK_SECRET=... (test secret, local env only)
//   E2E_WAVES=1 E2E_WAVE_SIZE=150 E2E_WAVE_MINUTES=5 PAY_MODE=webhook node --env-file=.env.staging loadtest/registration-e2e.mjs
//
// Shared college Wi-Fi: all requests come from this one machine = one IP, exactly like a college NAT. Run first with the DEFAULT
// Auth limits (expect HTTP 429 after ~30 sign-ups in 5 minutes – recorded, not retried) and then with the launch limits.
import { createHmac, randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'

const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_KEY
if (!URL_?.includes('mxxkpcincouaniqryzfy')) throw new Error('staging only')
const INBOX = process.env.E2E_INBOX
if (!INBOX?.includes('@')) throw new Error('set E2E_INBOX to a test mailbox you own (Gmail +tag addresses are generated from it)')
const [inboxUser, inboxDomain] = INBOX.split('@')
const WAVES = Number(process.env.E2E_WAVES ?? 1), WAVE_SIZE = Number(process.env.E2E_WAVE_SIZE ?? 150)
const WAVE_MS = Number(process.env.E2E_WAVE_MINUTES ?? 5) * 60_000, PAUSE_MS = Number(process.env.E2E_PAUSE_MINUTES ?? 10) * 60_000
const PAY_MODE = process.env.PAY_MODE ?? 'webhook'
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET ?? ''
const RUN = Date.now().toString(36)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function req(step, url, init = {}) {
  const t = performance.now()
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* not json */ }
    return { step, status: res.status, ms: performance.now() - t, json, text: text.slice(0, 200) }
  } catch (e) {
    return { step, status: 0, ms: performance.now() - t, json: null, text: String(e) }
  }
}
const jsonHeaders = (tok) => ({ apikey: KEY, 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) })

// the runner account may read confirmation tokens via the staging-only helper
const runner = await req('runner_login', `${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: jsonHeaders(), body: JSON.stringify({ email: 'e2e-runner@mythree.test', password: process.env.E2E_RUNNER_PASSWORD ?? process.env.LOADTEST_PASSWORD }) })
if (runner.status !== 200) throw new Error(`runner login failed: ${runner.status} ${runner.text}`)
const RUNNER = runner.json.access_token

async function member(n, log) {
  const email = `${inboxUser}+mythree-e2e-${RUN}-${n}@${inboxDomain}`.toLowerCase()
  const password = `E2e-${randomUUID()}`
  const phone = `+9197${String(10000000 + n).slice(-8)}`
  const out = { n, email, steps: [] }
  const step = (r, ok) => { out.steps.push({ step: r.step, status: r.status, ms: Math.round(r.ms), ok }); return ok }

  let r = await req('signup', `${URL_}/auth/v1/signup`, { method: 'POST', headers: jsonHeaders(), body: JSON.stringify({ email, password, data: {
    full_name: `E2E Member ${n}`, date_of_birth: '2000-01-01', exam_preference: n % 2 ? 'online' : 'offline', phone,
    address_line1: 'Test hostel', city: 'Mysuru', state: 'Karnataka', pincode: '570001', country: 'India' } }) })
  if (!step(r, r.status === 200)) return log(out)

  await sleep(2000)
  const tok = await req('read_token', `${URL_}/rest/v1/rpc/_e2e_confirmation_token`, { method: 'POST', headers: jsonHeaders(RUNNER), body: JSON.stringify({ p_email: email }) })
  if (!step(tok, tok.status === 200 && typeof tok.json === 'string')) return log(out)
  r = await req('verify_email', `${URL_}/auth/v1/verify?token=${encodeURIComponent(tok.json)}&type=signup&redirect_to=${encodeURIComponent('http://localhost:4173/auth/callback')}`, { redirect: 'manual', headers: { apikey: KEY } })
  if (!step(r, r.status === 303 || r.status === 302 || r.status === 200)) return log(out)

  r = await req('login', `${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: jsonHeaders(), body: JSON.stringify({ email, password }) })
  if (!step(r, r.status === 200)) return log(out)
  const T = r.json.access_token

  r = await req('registration_order', `${URL_}/functions/v1/registration-order`, { method: 'POST', headers: jsonHeaders(T), body: JSON.stringify({ idempotency_key: randomUUID() }) })
  if (!step(r, r.status === 200 && r.json?.order_id?.startsWith('order_'))) return log(out)
  const orderId = r.json.order_id
  // the same member pressing Pay again must get the same order (no second Razorpay order)
  const again = await req('registration_order_again', `${URL_}/functions/v1/registration-order`, { method: 'POST', headers: jsonHeaders(T), body: JSON.stringify({ idempotency_key: randomUUID() }) })
  step(again, again.status === 200 && again.json?.order_id === orderId)

  if (PAY_MODE === 'webhook') {
    const payment = { id: `pay_e2e${RUN}${n}`, order_id: orderId, amount: 15100, currency: 'INR', status: 'captured', method: 'upi' }
    const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } })
    const sig = createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex')
    // Razorpay may deliver the same event twice – send it twice to prove idempotency
    for (const k of [1, 2]) {
      r = await req(`webhook_${k}`, `${URL_}/functions/v1/payments-webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': sig }, body })
      step(r, r.status === 200)
    }
  }
  r = await req('registration_status', `${URL_}/functions/v1/registration-status`, { method: 'POST', headers: jsonHeaders(T), body: '{}' })
  step(r, r.status === 200 && r.json?.status === 'confirmed' && /^[A-Z]{4}\d{4}(-\d+)?$/.test(r.json?.member_uid ?? ''))
  r = await req('my_registration', `${URL_}/rest/v1/rpc/my_registration`, { method: 'POST', headers: jsonHeaders(T), body: '{}' })
  step(r, r.status === 200 && r.json?.status === 'confirmed' && r.json.payments.filter((p) => p.status === 'paid').length === 1)
  out.member_uid = r.json?.member_uid
  return log(out)
}

const results = []
const log = (o) => { results.push(o); const bad = o.steps.find((s) => !s.ok); if (bad) console.log(`#${o.n} stopped at ${bad.step} (${bad.status})`) }
let n = 0
for (let w = 1; w <= WAVES; w++) {
  const started = Date.now()
  console.log(`wave ${w}: ${WAVE_SIZE} members over ${WAVE_MS / 60000} min`)
  await Promise.all(Array.from({ length: WAVE_SIZE }, async () => { const id = ++n; await sleep(Math.random() * WAVE_MS); await member(id, log) }))
  console.log(`wave ${w} done in ${((Date.now() - started) / 1000).toFixed(0)} s`)
  if (w < WAVES) await sleep(PAUSE_MS)
}

const steps = {}
for (const r of results) for (const s of r.steps) (steps[s.step] ??= []).push(s)
const summary = Object.fromEntries(Object.entries(steps).map(([k, v]) => {
  const ms = v.map((s) => s.ms).sort((a, b) => a - b); const p = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))]
  return [k, { n: v.length, ok: v.filter((s) => s.ok).length, status: v.reduce((m, s) => ((m[s.status] = (m[s.status] ?? 0) + 1), m), {}), p50: p(0.5), p95: p(0.95), p99: p(0.99) }]
}))
const fullyActivated = results.filter((r) => r.steps.length && r.steps.every((s) => s.ok)).length
const uids = results.map((r) => r.member_uid).filter(Boolean)
const report = { run: RUN, waves: WAVES, wave_size: WAVE_SIZE, members: results.length, fully_activated: fullyActivated, duplicate_member_ids: uids.length - new Set(uids).size, steps: summary }
console.log(JSON.stringify(report, null, 2))
mkdirSync('loadtest/results', { recursive: true })
writeFileSync(`loadtest/results/registration-e2e-${RUN}.json`, JSON.stringify({ ...report, members_detail: results.map(({ email, ...r }) => r) }, null, 2))
// PASS criteria: fully_activated === members, duplicate_member_ids === 0, every step p95 < 3000 ms (see LAUNCH_PLAN_BUDGET.md §6)
