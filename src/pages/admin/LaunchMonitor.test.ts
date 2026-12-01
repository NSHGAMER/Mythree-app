import { describe, expect, it } from 'vitest'
import { waveAdvice } from './LaunchMonitor'

const base = {
  payments: { paid_total: 10, failed_total: 0, open_orders: 0, open_orders_older_than_15_min: 0, refund_required: 0, paid_last_30_min: 100, failed_last_30_min: 1, failure_rate_last_30_min: 1 },
  registrations: { confirmed: 10, cancelled: 0, pending_total: 0, pending_not_started: 0, pending_in_checkout: 0, pending_failed_can_retry: 0, paid_not_confirmed: 0, recoverable: 0 },
  problems: { failed_jobs_24h: [] as { job: string; at: string; message: string }[], notifications_waiting: 0 },
}

describe('waveAdvice – when to hold the next registration wave', () => {
  it('allows the next wave when failures are at or below 2 % and nothing is stuck', () => {
    expect(waveAdvice(base)).toEqual({ pause: false, reasons: [] })
    expect(waveAdvice({ ...base, payments: { ...base.payments, failure_rate_last_30_min: 2 } }).pause).toBe(false)
  })
  it('holds above 2 % failures', () => {
    const a = waveAdvice({ ...base, payments: { ...base.payments, failure_rate_last_30_min: 2.1 } })
    expect(a.pause).toBe(true)
    expect(a.reasons[0]).toMatch(/2\.1%/)
  })
  it('holds while registrations are paid but unconfirmed, orders are stuck, or a job just failed', () => {
    expect(waveAdvice({ ...base, registrations: { ...base.registrations, paid_not_confirmed: 1 } }).pause).toBe(true)
    expect(waveAdvice({ ...base, payments: { ...base.payments, open_orders_older_than_15_min: 3 } }).pause).toBe(true)
    const recent = { failed_jobs_24h: [{ job: 'x', at: new Date().toISOString(), message: 'e' }], notifications_waiting: 0 }
    const old = { failed_jobs_24h: [{ job: 'x', at: new Date(Date.now() - 3 * 3600_000).toISOString(), message: 'e' }], notifications_waiting: 0 }
    expect(waveAdvice({ ...base, problems: recent }).pause).toBe(true)
    expect(waveAdvice({ ...base, problems: old }).pause).toBe(false)
  })
})
