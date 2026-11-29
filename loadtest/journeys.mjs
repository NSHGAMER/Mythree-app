// Mythree member-journey load test (STAGING ONLY – refuses to run against any other project).
//
//   node --env-file=.env.staging loadtest/journeys.mjs
//   JOURNEY_LEVELS=200,500,1000,1500,2000  JOURNEY_RAMP_S=10  JOURNEY_PAUSE_S=120
//
// Each virtual member runs the real calls the app makes, in order, with 0.5–1.5 s between steps:
//   1 dashboard            rpc my_dashboard
//   2 registration         rpc my_registration + Edge Function registration-status ("Check payment status")
//   3 payment step         Edge Function registration-order (staging has no Razorpay keys → 503 PAYMENTS_NOT_CONFIGURED is the
//                          expected, counted-as-OK answer for pending members; confirmed members get {status:'confirmed'})
//   4 exam room            rpc my_exam, then rpc start_exam (START; resumes the member's session if it already exists)
//   5 answer-sheet upload  upload a ~150 KB JPEG to Storage into the member's own session folder + rpc register_exam_page
// "N simultaneous users" = N virtual members all started within JOURNEY_RAMP_S seconds and active at the same time.
// Auth allows ~30 sign-ins / 5 min / IP, so 28 real sessions (24 online exam takers + 4 pending registrations) are shared.
// Uploaded files are deleted again at the end. Results: loadtest/results/journeys-<ts>.json
import { mkdirSync, writeFileSync } from 'node:fs'

const URL_ = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_KEY
const PASSWORD = process.env.LOADTEST_PASSWORD
if (!URL_?.includes('mxxkpcincouaniqryzfy')) throw new Error('journeys.mjs runs only against the staging project')
const LEVELS = (process.env.JOURNEY_LEVELS ?? '200,500,1000,1500,2000').split(',').map(Number)
const RAMP_S = Number(process.env.JOURNEY_RAMP_S ?? 10)
const PAUSE_S = Number(process.env.JOURNEY_PAUSE_S ?? 120)
const TIMEOUT_MS = 60_000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const think = () => sleep(500 + Math.random() * 1000)
// ~150 KB valid-looking JPEG payload (header + random bytes – Storage checks the declared MIME type, not pixels)
const JPEG = Buffer.concat([Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/', 'base64'), Buffer.alloc(150_000, 7)])

async function call(name, url, init) {
  const t = performance.now()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal })
    const body = await res.text()
    return { name, ms: performance.now() - t, status: res.status, body }
  } catch (e) {
    return { name, ms: performance.now() - t, status: 0, body: String(e) }
  } finally {
    clearTimeout(timer)
  }
}
const H = (tok, extra = {}) => ({ apikey: KEY, Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', ...extra })
const rpc = (tok, fn, args = {}) => call(fn, `${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H(tok), body: JSON.stringify(args) })
const edge = (tok, fn, body = {}) => call(fn, `${URL_}/functions/v1/${fn}`, { method: 'POST', headers: H(tok), body: JSON.stringify(body) })

// --- sessions ------------------------------------------------------------------------------------------
const online = Array.from({ length: 24 }, (_, i) => `loadtest+${101 + i * 2}@mythree.test`) // odd = online exam preference
const pending = [1, 2, 3, 4].map((i) => `pending+${i}@mythree.test`)
const sessions = []
for (const email of [...online, ...pending]) {
  const r = await call('login', `${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) })
  if (r.status !== 200) { console.log('login failed', email, r.status); continue }
  const j = JSON.parse(r.body)
  sessions.push({ email, token: j.access_token, uid: j.user.id, pending: email.startsWith('pending'), examSession: null, uploads: [] })
}
console.log(`sessions: ${sessions.length} (${sessions.filter((s) => s.pending).length} pending)`)
const examTakers = sessions.filter((s) => !s.pending)
for (const s of examTakers) {
  const r = await rpc(s.token, 'start_exam')
  if (r.status === 200) s.examSession = JSON.parse(r.body).id
}
console.log(`exam sessions ready: ${examTakers.filter((s) => s.examSession).length}`)

// --- one journey ---------------------------------------------------------------------------------------
async function journey(i, out) {
  const s = sessions[i % sessions.length]
  const push = (r, okStatuses = [200]) => out.push({ ...r, ok: okStatuses.includes(r.status), body: undefined, err: okStatuses.includes(r.status) ? undefined : r.body.slice(0, 160) })
  push(await rpc(s.token, 'my_dashboard')); await think()
  push(await rpc(s.token, 'my_registration'))
  push(await edge(s.token, 'registration-status')); await think()
  push(await edge(s.token, 'registration-order', { idempotency_key: crypto.randomUUID() }), s.pending ? [200, 503] : [200]); await think()
  if (s.pending) return
  push(await rpc(s.token, 'my_exam'))
  push(await rpc(s.token, 'start_exam')); await think()
  if (!s.examSession) return
  const path = `${s.uid}/${s.examSession}/lt-${Date.now()}-${i}.jpg`
  const up = await call('storage_upload', `${URL_}/storage/v1/object/answer-sheets/${path}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${s.token}`, 'Content-Type': 'image/jpeg' }, body: JPEG })
  push(up)
  if (up.status === 200) {
    s.uploads.push(path)
    push(await rpc(s.token, 'register_exam_page', { p_session: s.examSession, p_page_no: 1 + (i % 60), p_path: path, p_size: JPEG.length }))
  }
}

function summarise(label, results, wallMs, peak) {
  const by = {}
  for (const r of results) (by[r.name] ??= []).push(r)
  const pct = (arr, p) => { const ms = arr.map((r) => r.ms).sort((a, b) => a - b); return ms.length ? Math.round(ms[Math.min(ms.length - 1, Math.floor((p / 100) * ms.length))]) : 0 }
  const statusCount = (arr) => arr.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {})
  const row = (arr) => ({ n: arr.length, ok: arr.filter((r) => r.ok).length, errors: arr.filter((r) => !r.ok).length, status: statusCount(arr), p50: pct(arr, 50), p95: pct(arr, 95), p99: pct(arr, 99), max: Math.round(Math.max(...arr.map((r) => r.ms))) })
  const s = { level: label, wall_s: +(wallMs / 1000).toFixed(1), throughput_rps: +(results.length / (wallMs / 1000)).toFixed(1), peak_in_flight: peak, all: row(results), steps: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, row(v)])), sample_errors: [...new Set(results.filter((r) => !r.ok).map((r) => `${r.name} ${r.status} ${r.err}`))].slice(0, 6) }
  console.log(`${label}: ${s.all.ok}/${s.all.n} ok, p50 ${s.all.p50} p95 ${s.all.p95} p99 ${s.all.p99} ms, ${s.throughput_rps} req/s, peak ${peak}`)
  return s
}

const report = { started: new Date().toISOString(), target: 'mythree-staging (Free/Nano)', sessions: sessions.length, ramp_s: RAMP_S, levels: [] }
for (const n of LEVELS) {
  const out = []
  let inflight = 0, peak = 0
  const t0 = performance.now()
  const wrapOut = { push: (r) => out.push(r) }
  const origFetch = globalThis.fetch
  globalThis.fetch = async (...a) => { inflight++; peak = Math.max(peak, inflight); try { return await origFetch(...a) } finally { inflight-- } }
  await Promise.all(Array.from({ length: n }, async (_, i) => { await sleep(Math.random() * RAMP_S * 1000); await journey(i, wrapOut) }))
  globalThis.fetch = origFetch
  report.levels.push({ ...summarise(`${n} simultaneous users`, out, performance.now() - t0, peak), window_utc: [new Date(Date.now() - (performance.now() - t0)).toISOString(), new Date().toISOString()] })
  if (n !== LEVELS.at(-1)) await sleep(PAUSE_S * 1000)
}

// --- clean up uploaded test files (members may delete their own files while the session is open) ---------
let removed = 0
for (const s of examTakers) {
  for (let k = 0; k < s.uploads.length; k += 100) {
    const r = await call('cleanup', `${URL_}/storage/v1/object/answer-sheets`, { method: 'DELETE', headers: H(s.token), body: JSON.stringify({ prefixes: s.uploads.slice(k, k + 100) }) })
    if (r.status === 200) removed += JSON.parse(r.body).length
  }
}
report.cleanup_removed_files = removed
report.finished = new Date().toISOString()
mkdirSync('loadtest/results', { recursive: true })
const file = `loadtest/results/journeys-${Date.now()}.json`
writeFileSync(file, JSON.stringify(report, null, 2))
console.log(`removed ${removed} test uploads; saved ${file}`)
