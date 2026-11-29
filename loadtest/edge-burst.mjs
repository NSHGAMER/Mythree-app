// Edge Function burst test (STAGING ONLY): registration-status ("Check payment status") and registration-order (payment
// step) for PENDING members, N calls fired within RAMP seconds. Staging has no Razorpay keys, so registration-order answers
// 503 PAYMENTS_NOT_CONFIGURED after authenticating the member and reading the profile (counted as a correct answer);
// registration-status answers {status:'pending'} after reading profile + settings.
//   node --env-file=.env.staging loadtest/edge-burst.mjs   (EDGE_LEVELS=50,100,200,500 EDGE_RAMP_S=2)
import { mkdirSync, writeFileSync } from 'node:fs'
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_KEY
if (!URL_?.includes('mxxkpcincouaniqryzfy')) throw new Error('staging only')
const LEVELS = (process.env.EDGE_LEVELS ?? '50,100,200,500').split(',').map(Number)
const RAMP_S = Number(process.env.EDGE_RAMP_S ?? 2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const emails = (process.env.EDGE_EMAILS ?? '').split(',').filter(Boolean)
const tokens = []
for (const email of emails) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: process.env.LOADTEST_PASSWORD }) })
  if (r.ok) tokens.push((await r.json()).access_token)
}
console.log('pending sessions', tokens.length)
async function call(fn, tok) {
  const t = performance.now(); const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 90_000)
  try {
    const res = await fetch(`${URL_}/functions/v1/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotency_key: crypto.randomUUID() }), signal: ctrl.signal })
    const body = await res.text()
    const ok = fn === 'registration-order' ? res.status === 503 && body.includes('PAYMENTS_NOT_CONFIGURED') : res.status === 200 && body.includes('pending')
    return { ms: performance.now() - t, status: res.status, ok, body: ok ? '' : body.slice(0, 120) }
  } catch (e) { return { ms: performance.now() - t, status: 0, ok: false, body: String(e) } } finally { clearTimeout(timer) }
}
const report = { started: new Date().toISOString(), sessions: tokens.length, ramp_s: RAMP_S, results: [] }
for (const fn of ['registration-status', 'registration-order']) {
  for (const n of LEVELS) {
    const t0 = performance.now()
    const rs = await Promise.all(Array.from({ length: n }, async (_, i) => { await sleep(Math.random() * RAMP_S * 1000); return call(fn, tokens[i % tokens.length]) }))
    const wall = performance.now() - t0
    const ms = rs.map((r) => r.ms).sort((a, b) => a - b); const p = (q) => Math.round(ms[Math.min(ms.length - 1, Math.floor(q * ms.length))])
    const s = { fn, n, ok: rs.filter((r) => r.ok).length, status: rs.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {}), p50: p(0.5), p95: p(0.95), p99: p(0.99), wall_s: +(wall / 1000).toFixed(1), throughput_rps: +(n / (wall / 1000)).toFixed(1), errors: [...new Set(rs.filter((r) => !r.ok).map((r) => `${r.status} ${r.body}`))].slice(0, 4) }
    console.log(`${fn} x${n}: ${s.ok}/${n} ok, p50 ${s.p50} p95 ${s.p95} p99 ${s.p99}, ${s.throughput_rps}/s ${JSON.stringify(s.status)}`)
    report.results.push(s)
    await sleep(20_000)
  }
}
mkdirSync('loadtest/results', { recursive: true })
const file = `loadtest/results/edge-burst-${Date.now()}.json`
writeFileSync(file, JSON.stringify(report, null, 2))
console.log('saved', file)
