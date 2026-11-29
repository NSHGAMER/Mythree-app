// 14-wave launch simulation (STAGING ONLY): 14 waves × 150 members, each wave released over 5 minutes, a new wave every
// 10 minutes – exactly the launch schedule in docs/LAUNCH_PLAN_BUDGET.md §4. All traffic comes from this one machine,
// i.e. ONE IP address, like a college Wi-Fi.
//
// Per member (2–8 s "thinking" between steps):
//   1 sign-up          staging helper _lt_wave_signup → auth.users + identity → handle_new_user trigger (same DB work as Auth /signup)
//                      [real Auth /signup + e-mail cannot run on staging until custom SMTP is configured – see report]
//   2 login            REAL Supabase Auth POST /auth/v1/token (password hashing, per-IP limit 150 / 5 min at default settings)
//   3 my_registration  real RPC → expects pending_payment
//   4 registration-status   real Edge Function → expects pending (no Razorpay keys on staging)
//   5 registration-order    real Edge Function → expects 503 PAYMENTS_NOT_CONFIGURED (no Razorpay keys on staging)
//   6 payment captured staging helper _lt_wave_pay ×2 at once ('webhook' + 'verify') → mark_registration_paid → member ID
//                      [the real Razorpay test checkout + signed webhook need test keys – see report]
//   7 registration-status   real Edge Function → expects confirmed + member ID
//   8 my_dashboard     real RPC
//   node --env-file=.env.staging loadtest/wave-simulation.mjs   (WAVES=14 WAVE_SIZE=150 RELEASE_MIN=5 EVERY_MIN=10)
import { mkdirSync, writeFileSync } from 'node:fs'
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_KEY, PW = process.env.LOADTEST_PASSWORD
if (!URL_?.includes('mxxkpcincouaniqryzfy')) throw new Error('staging only')
const WAVES = Number(process.env.WAVES ?? 14), SIZE = Number(process.env.WAVE_SIZE ?? 150)
const RELEASE_MS = Number(process.env.RELEASE_MIN ?? 5) * 60_000, EVERY_MS = Number(process.env.EVERY_MIN ?? 10) * 60_000
const START_N = Number(process.env.START_N ?? 1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const think = () => sleep(2000 + Math.random() * 6000)
const H = (t) => ({ apikey: KEY, 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) })

async function req(step, url, init) {
  const t = performance.now()
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) })
    const text = await res.text(); let json = null; try { json = JSON.parse(text) } catch { /* */ }
    return { step, status: res.status, ms: performance.now() - t, json, text: text.slice(0, 160) }
  } catch (e) { return { step, status: 0, ms: performance.now() - t, json: null, text: String(e).slice(0, 160) } }
}
async function coordinatorToken() {
  const r = await req('coord_login', `${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: H(), body: JSON.stringify({ email: 'loadtest+299@mythree.test', password: PW }) })
  if (r.status !== 200) throw new Error('coordinator login failed ' + r.status)
  return r.json.access_token
}
let COORD = await coordinatorToken()
setInterval(async () => { try { COORD = await coordinatorToken() } catch { /* keep old */ } }, 40 * 60_000)

const samples = []
async function member(n, wave) {
  const m = { n, wave, steps: [], login_429_retries: 0 }
  const rec = (r, ok) => { m.steps.push({ step: r.step, status: r.status, ms: Math.round(r.ms), ok, err: ok ? undefined : r.text }); return ok }
  let r = await req('signup', `${URL_}/rest/v1/rpc/_lt_wave_signup`, { method: 'POST', headers: H(COORD), body: JSON.stringify({ p_n: n }) })
  if (!rec(r, r.status === 200 && r.json?.status === 'pending_payment')) return m
  await think()
  // real login; like a member pressing "Login" again, retry after a 429 (up to 4 times, 30–90 s apart)
  let tok = null
  for (let attempt = 0; attempt < 5; attempt++) {
    r = await req('login', `${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: H(), body: JSON.stringify({ email: `lt-wave-${n}@mythree.test`, password: PW }) })
    if (r.status === 200) { tok = r.json.access_token; break }
    if (r.status !== 429) break
    m.login_429_retries++
    await sleep(30_000 + Math.random() * 60_000)
  }
  if (!rec(r, !!tok)) return m
  await think()
  r = await req('my_registration', `${URL_}/rest/v1/rpc/my_registration`, { method: 'POST', headers: H(tok), body: '{}' })
  if (!rec(r, r.status === 200 && r.json?.status === 'pending_payment')) return m
  r = await req('registration_status_before', `${URL_}/functions/v1/registration-status`, { method: 'POST', headers: H(tok), body: '{}' })
  rec(r, r.status === 200 && r.json?.status === 'pending')
  await think()
  r = await req('registration_order', `${URL_}/functions/v1/registration-order`, { method: 'POST', headers: H(tok), body: JSON.stringify({ idempotency_key: crypto.randomUUID() }) })
  rec(r, r.status === 503 && /PAYMENTS_NOT_CONFIGURED/.test(r.text))
  await think()
  const [a, b] = await Promise.all(['webhook', 'verify'].map((src) => req(`payment_${src}`, `${URL_}/rest/v1/rpc/_lt_wave_pay`, { method: 'POST', headers: H(tok), body: JSON.stringify({ p_source: src }) })))
  rec(a, a.status === 200); rec(b, b.status === 200)
  m.confirmed_once = [a, b].filter((x) => x.json?.already === false).length === 1
  r = await req('registration_status_after', `${URL_}/functions/v1/registration-status`, { method: 'POST', headers: H(tok), body: '{}' })
  rec(r, r.status === 200 && r.json?.status === 'confirmed' && /^[A-Z]{4}\d{4}(-\d+)?$/.test(r.json?.member_uid ?? ''))
  m.member_uid = r.json?.member_uid
  await think()
  r = await req('my_dashboard', `${URL_}/rest/v1/rpc/my_dashboard`, { method: 'POST', headers: H(tok), body: '{}' })
  rec(r, r.status === 200)
  return m
}

const results = []
const waveSummaries = []
const t0 = Date.now()
const wavePromises = []
for (let w = 1; w <= WAVES; w++) {
  const waveStart = t0 + (w - 1) * EVERY_MS
  await sleep(Math.max(0, waveStart - Date.now()))
  console.log(`${new Date().toISOString()} wave ${w} released (${SIZE} members over ${RELEASE_MS / 60000} min)`)
  const base = START_N + (w - 1) * SIZE
  wavePromises.push(Promise.all(Array.from({ length: SIZE }, async (_, i) => {
    await sleep(Math.random() * RELEASE_MS)
    const m = await member(base + i, w); results.push(m); return m
  })).then((ms) => {
    const done = ms.filter((m) => m.steps.length && m.steps.every((s) => s.ok)).length
    const s = { wave: w, members: ms.length, fully_activated: done, login_429_retries: ms.reduce((a, m) => a + m.login_429_retries, 0), finished_utc: new Date().toISOString() }
    waveSummaries.push(s); console.log(JSON.stringify(s))
  }))
}
await Promise.all(wavePromises)

const by = {}
for (const m of results) for (const s of m.steps) (by[s.step] ??= []).push(s)
const steps = Object.fromEntries(Object.entries(by).map(([k, v]) => {
  const ms = v.map((s) => s.ms).sort((a, b) => a - b); const p = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))]
  return [k, { n: v.length, ok: v.filter((s) => s.ok).length, status: v.reduce((o, s) => ((o[s.status] = (o[s.status] ?? 0) + 1), o), {}), p50: p(0.5), p95: p(0.95), p99: p(0.99), max: ms.at(-1), errors: [...new Set(v.filter((s) => !s.ok).map((s) => `${s.status} ${s.err}`))].slice(0, 4) }]
}))
const uids = results.map((m) => m.member_uid).filter(Boolean)
const report = {
  started_utc: new Date(t0).toISOString(), finished_utc: new Date().toISOString(), waves: WAVES, wave_size: SIZE,
  members: results.length, fully_activated: results.filter((m) => m.steps.length && m.steps.every((s) => s.ok)).length,
  confirmed_exactly_once: results.filter((m) => m.confirmed_once).length,
  duplicate_member_ids: uids.length - new Set(uids).size, login_429_retries_total: results.reduce((a, m) => a + m.login_429_retries, 0),
  members_needing_login_retry: results.filter((m) => m.login_429_retries > 0).length, waves_detail: waveSummaries.sort((a, b) => a.wave - b.wave), steps,
}
mkdirSync('loadtest/results', { recursive: true })
const file = `loadtest/results/wave-simulation-${Date.now()}.json`
writeFileSync(file, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ...report, steps: undefined }, null, 2))
console.log('saved', file)
process.exit(0)
