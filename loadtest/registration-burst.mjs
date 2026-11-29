// Registration burst test (STAGING ONLY). Exercises the database side of registration under real concurrency:
//   wave 1: N sign-ups at once  → auth.users insert → handle_new_user trigger (validation, pending status) + payment order row
//           (+ DUP extra calls re-using an existing email = a member pressing "Create account" twice / two tabs)
//   wave 2: 2 × N payment confirmations at once (registration-verify and the Razorpay webhook racing for the same order)
//           → mark_registration_paid → confirm_registration → assign_member_uid (advisory lock, collision suffixes)
// Names/phones are chosen so every UID base is shared by ~5 members (siblings / same hostel phone) to stress collisions.
// Uses staging-only helper RPCs _lt_register / _lt_pay. Auth (GoTrue) itself is NOT in this path – see the report.
//   node --env-file=.env.staging loadtest/registration-burst.mjs   (BURST_LEVELS=500,1000,2000  BURST_RAMP_S=5)
import { mkdirSync, writeFileSync } from 'node:fs'

const URL_ = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_KEY
if (!URL_?.includes('mxxkpcincouaniqryzfy')) throw new Error('staging only')
const LEVELS = (process.env.BURST_LEVELS ?? '500,1000,2000').split(',').map(Number)
const RAMP_S = Number(process.env.BURST_RAMP_S ?? 5)
const DUP = Number(process.env.BURST_DUP ?? 100)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function call(name, tok, fn, args) {
  const t = performance.now()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 120_000)
  try {
    const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: ctrl.signal })
    return { name, ms: performance.now() - t, status: res.status, body: await res.text() }
  } catch (e) {
    return { name, ms: performance.now() - t, status: 0, body: String(e) }
  } finally {
    clearTimeout(timer)
  }
}
const tokens = []
for (let i = 1; i <= 16; i++) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `loadtest+${200 + i}@mythree.test`, password: process.env.LOADTEST_PASSWORD }) })
  if (r.ok) tokens.push((await r.json()).access_token)
}
console.log('sessions', tokens.length)
const tok = (i) => tokens[i % tokens.length]

function stats(label, rs, wall) {
  const ms = rs.map((r) => r.ms).sort((a, b) => a - b)
  const p = (q) => Math.round(ms[Math.min(ms.length - 1, Math.floor(q * ms.length))] ?? 0)
  const status = rs.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {})
  const s = { label, n: rs.length, ok: rs.filter((r) => r.status === 200).length, status, p50: p(0.5), p95: p(0.95), p99: p(0.99), max: Math.round(ms.at(-1) ?? 0), wall_s: +(wall / 1000).toFixed(1), throughput_rps: +(rs.length / (wall / 1000)).toFixed(1), errors: [...new Set(rs.filter((r) => r.status !== 200).map((r) => `${r.status} ${r.body.slice(0, 140)}`))].slice(0, 5) }
  console.log(`${label}: ${s.ok}/${s.n} ok, p50 ${s.p50} p95 ${s.p95} p99 ${s.p99} ms, ${s.throughput_rps}/s, ${JSON.stringify(status)}`)
  return s
}

const report = { started: new Date().toISOString(), sessions: tokens.length, ramp_s: RAMP_S, levels: [] }
let base = Number(process.env.BURST_SEQ_START ?? 10_000)
for (const n of LEVELS) {
  const seqs = Array.from({ length: n }, (_, i) => base + i)
  base += n + 1000
  // wave 1: sign-ups + duplicate attempts for the first DUP members
  let t0 = performance.now()
  const reg = await Promise.all([
    ...seqs.map(async (s, i) => { await sleep(Math.random() * RAMP_S * 1000); return call('register', tok(i), '_lt_register', { p_seq: s }) }),
    ...seqs.slice(0, DUP).map(async (s, i) => { await sleep(Math.random() * RAMP_S * 1000); return call('register_duplicate', tok(i + 7), '_lt_register', { p_seq: s }) }),
  ])
  const w1 = performance.now() - t0
  const regMain = reg.filter((r) => r.name === 'register')
  const regDup = reg.filter((r) => r.name === 'register_duplicate')
  // wave 2: verify + webhook race for every order
  t0 = performance.now()
  const pay = await Promise.all(seqs.flatMap((s, i) => ['verify', 'webhook'].map(async (src, k) => { await sleep(Math.random() * RAMP_S * 1000); return call(`pay_${src}`, tok(i + k * 3), '_lt_pay', { p_seq: s, p_source: src }) })))
  const w2 = performance.now() - t0
  const paidFirst = pay.filter((r) => r.status === 200 && /"already": ?false/.test(r.body)).length
  const paidAlready = pay.filter((r) => r.status === 200 && /"already": ?true/.test(r.body)).length
  report.levels.push({
    members: n, seq_range: [seqs[0], seqs.at(-1)],
    signup: stats(`${n} sign-ups at once`, regMain, w1),
    duplicate_signup: { ...stats(`${DUP} duplicate sign-ups`, regDup, w1), rejected: regDup.filter((r) => r.status !== 200).length },
    payment: { ...stats(`${2 * n} payment confirmations (verify+webhook race)`, pay, w2), confirmed_first: paidFirst, answered_already_paid: paidAlready },
    window_utc: new Date().toISOString(),
  })
  await sleep(60_000)
}
mkdirSync('loadtest/results', { recursive: true })
const file = `loadtest/results/registration-burst-${Date.now()}.json`
writeFileSync(file, JSON.stringify(report, null, 2))
console.log('saved', file)
