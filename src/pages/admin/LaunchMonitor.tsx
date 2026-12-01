import { Activity, AlertTriangle, CheckCircle2, CreditCard, Database, RefreshCw, UserPlus, Users } from 'lucide-react'
import { useEffect } from 'react'
import { Alert, Button, buttonClass, Card, EmptyState, PageHeader, Pill, SkeletonCards, StatCard } from '../../components/ui'
import { useAsync, useDocumentTitle } from '../../hooks/useAsync'
import { api, type LaunchMonitor } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { num } from '../../lib/format'

/** Launch-day guard rails (docs/TRAFFIC_MANAGEMENT_STATUS.md): pause the next wave above 2 % failures or with unrecovered registrations. */
export const PAUSE_FAILURE_RATE = 2
export const WAVE_SIZE = 150

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
const mb = (b: number) => `${Math.round(b / 1048576)} MB`

/** Should the next registration wave wait? Pure, so it is unit-tested. */
export function waveAdvice(m: Pick<LaunchMonitor, 'payments' | 'registrations' | 'problems'>): { pause: boolean; reasons: string[] } {
  const reasons: string[] = []
  if (m.payments.failure_rate_last_30_min > PAUSE_FAILURE_RATE)
    reasons.push(`Payment failures in the last 30 minutes are ${m.payments.failure_rate_last_30_min}% (limit ${PAUSE_FAILURE_RATE}%).`)
  if (m.registrations.paid_not_confirmed > 0) reasons.push(`${m.registrations.paid_not_confirmed} paid registration(s) are not confirmed yet.`)
  if (m.payments.open_orders_older_than_15_min > 0)
    reasons.push(`${m.payments.open_orders_older_than_15_min} payment order(s) have been open for more than 15 minutes – let reconciliation finish.`)
  if (m.problems.failed_jobs_24h.some((j) => Date.now() - new Date(j.at).getTime() < 30 * 60_000)) reasons.push('A background job failed in the last 30 minutes.')
  return { pause: reasons.length > 0, reasons }
}

export default function AdminLaunchMonitor() {
  useDocumentTitle('Launch monitor')
  const { data, error, loading, reload } = useAsync(() => api.admin.launchMonitor(), [])
  // refresh every 30 s while the page is open (one small read-only query)
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && reload(), 30_000)
    return () => clearInterval(t)
  }, [reload])

  if (loading && !data) return <SkeletonCards count={4} className="grid-cols-2 lg:grid-cols-4" />
  if (error || !data)
    return <EmptyState title="Couldn't load the launch monitor" action={<button className={buttonClass('primary')} onClick={reload}>Retry</button>}>{friendlyError(error)}</EmptyState>

  const r = data.registrations
  const p = data.payments
  const h = data.health
  const advice = waveAdvice(data)
  const dbPct = Math.round((100 * h.db_bytes) / h.db_limit_bytes)
  const connPct = Math.round((100 * h.connections) / h.max_connections)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Launch monitor"
        subtitle={`Registrations, payments and server health during registration waves · updated ${time(data.generated_at)}, refreshes every 30 s`}
        actions={<Button size="sm" variant="outline" onClick={reload} loading={loading}><RefreshCw className="size-4" /> Refresh</Button>}
      />

      <Alert tone="info" title="Traffic management is in progress">
        Traffic management and launch-capacity validation are in progress. Registration batching, rate-limit controls, retry protection and
        recovery mechanisms have been implemented and are undergoing further verification. Plan: about {WAVE_SIZE} members per wave over 5 minutes,
        10 minutes between waves, 15 minutes of recovery after every 4 waves.
      </Alert>

      {advice.pause ? (
        <Alert tone="danger" title="Hold the next wave" icon={<AlertTriangle className="size-5" />}>
          <ul className="list-disc pl-5">{advice.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
        </Alert>
      ) : (
        <Alert tone="success" title="OK to release the next wave" icon={<CheckCircle2 className="size-5" />}>
          No pause condition is met (failures ≤ {PAUSE_FAILURE_RATE}%, no paid-but-unconfirmed registrations, no stuck orders, no recent job failures).
        </Alert>
      )}

      <section aria-labelledby="lm-reg">
        <h2 id="lm-reg" className="mb-3 text-xl text-ink">Registrations</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard icon={<CheckCircle2 className="size-5" />} tone="success" label="Completed" value={num(r.confirmed)} sub="paid or grandfathered" />
          <StatCard icon={<Users className="size-5" />} tone="gold" label="Pending" value={num(r.pending_total)} sub={`${num(r.pending_not_started)} not started payment`} />
          <StatCard icon={<RefreshCw className="size-5" />} tone="saffron" label="Recoverable" value={num(r.recoverable)} sub={`${num(r.pending_in_checkout)} in checkout · ${num(r.pending_failed_can_retry)} can retry`} />
          <StatCard icon={<UserPlus className="size-5" />} tone="info" label="Current wave" value={num(data.signups_last_15_min)} sub="sign-ups in the last 15 min" />
        </div>
        {r.paid_not_confirmed > 0 && <Alert tone="danger" className="mt-3">{r.paid_not_confirmed} member(s) paid but are not confirmed – open Registrations & UIDs and use “Check payment”.</Alert>}
      </section>

      <section aria-labelledby="lm-pay">
        <h2 id="lm-pay" className="mb-3 text-xl text-ink">Payments (₹151 registration fee)</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard icon={<CreditCard className="size-5" />} tone="success" label="Successful" value={num(p.paid_total)} sub={`${num(p.paid_last_30_min)} in the last 30 min`} />
          <StatCard icon={<AlertTriangle className="size-5" />} tone="maroon" label="Failed" value={num(p.failed_total)} sub={`${num(p.failed_last_30_min)} in the last 30 min (${p.failure_rate_last_30_min}%)`} />
          <StatCard icon={<Activity className="size-5" />} tone="gold" label="Open orders" value={num(p.open_orders)} sub={`${num(p.open_orders_older_than_15_min)} older than 15 min`} />
          <StatCard icon={<CreditCard className="size-5" />} tone="saffron" label="Refund needed" value={num(p.refund_required)} sub="duplicate payments" />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-xl text-ink">Waves (10-minute windows, last 3 hours)</h2>
          {data.windows.length === 0 ? (
            <p className="mt-3 text-sm text-ink-3">No registration activity in the last 3 hours.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm" data-testid="wave-table">
                <thead><tr className="text-left text-ink-3"><th className="py-1 pr-3 font-medium">From</th><th className="pr-3 font-medium">Sign-ups</th><th className="pr-3 font-medium">Completed</th><th className="font-medium">Failed payments</th></tr></thead>
                <tbody>
                  {data.windows.map((w) => (
                    <tr key={w.start} className="border-t border-line"><td className="py-1.5 pr-3">{time(w.start)}</td><td className="pr-3">{w.signups}</td><td className="pr-3">{w.confirmed}</td><td>{w.failed}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-xl text-ink"><Database className="size-5 text-maroon" /> Server health</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-ink-3">Database size</dt><dd className="font-semibold text-ink">{mb(h.db_bytes)} of {mb(h.db_limit_bytes)} ({dbPct}%)</dd></div>
            <div><dt className="text-ink-3">Database connections</dt><dd className="font-semibold text-ink">{h.connections} of {h.max_connections} ({connPct}%)</dd></div>
            <div><dt className="text-ink-3">Files stored</dt><dd className="font-semibold text-ink">{mb(h.storage_bytes)} of 1,024 MB</dd></div>
            <div><dt className="text-ink-3">E-mails / notices waiting</dt><dd className="font-semibold text-ink">{data.problems.notifications_waiting ?? 0}</dd></div>
          </dl>
          <h3 className="mt-4 text-sm font-semibold text-ink">Background jobs</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {h.jobs.map((j) => (
              <li key={j.job} className="flex flex-wrap items-center justify-between gap-2">
                <span>{j.job.replace('mythree-', '')} <span className="text-ink-3">({j.schedule})</span></span>
                <Pill tone={j.last_status === 'succeeded' ? 'success' : j.last_status ? 'danger' : 'neutral'}>{j.last_status ?? 'not run yet'}{j.last_run ? ` · ${time(j.last_run)}` : ''}</Pill>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-xl text-ink">Problems in the last 24 hours</h2>
        {data.problems.failed_jobs_24h.length === 0 ? (
          <p className="mt-2 text-sm text-ink-3">No failed background jobs.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {data.problems.failed_jobs_24h.map((j, i) => <li key={i}><strong>{j.job}</strong> at {time(j.at)} – {j.message}</li>)}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-3">Sign-in limits and e-mail delivery are shown in the Supabase dashboard (Authentication → Logs, Rate Limits); they are not readable from the app.</p>
      </Card>
    </div>
  )
}
