import { CalendarDays, CheckCircle2, GraduationCap, IndianRupee, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { PublicProgramme } from '../types'
import { Button, buttonClass, Card, Pill, SkeletonCards } from './ui'

export const bannerUrl = (path: string | null) => (path ? supabase.storage.from('programme-banners').getPublicUrl(path).data.publicUrl : null)

export function feeLabel(p: Pick<PublicProgramme, 'fee_mode' | 'fee'>) {
  if (p.fee_mode === 'free' || p.fee <= 0) return 'Free'
  return `₹${p.fee.toLocaleString('en-IN')}${p.fee_mode === 'membership' ? ' one-time registration' : ''}`
}

/** How often an open Programme page re-reads the list while visible (admin changes appear without a reload). */
export const PROGRAMME_REFRESH_MS = 60_000

/**
 * Published programmes, managed by admins in Programme Management – no code change or redeploy needed.
 * Reads `public_programmes()` (published only; drafts and archived programmes never leave the database), fresh on every visit,
 * again whenever the tab becomes visible or the window regains focus, and every minute while the page is open.
 */
export function ProgrammeList() {
  const { data, error, loading, reload } = useAsync(() => api.programmes(), [])

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') reload() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, PROGRAMME_REFRESH_MS)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [reload])

  return (
    <section id="programmes" aria-labelledby="programmes-heading" aria-busy={loading && !data} className="mt-16 scroll-mt-24">
      <h2 id="programmes-heading" className="text-3xl text-ink">Our programmes</h2>
      <p className="mt-2 text-ink-2">Programmes currently offered by Mythree, with their registration status.</p>

      {loading && !data ? (
        <div className="mt-6" data-testid="programmes-loading"><SkeletonCards count={2} className="md:grid-cols-2" /></div>
      ) : error && !data ? (
        <Card className="mt-6 p-6" data-testid="programmes-error" role="alert">
          <p className="font-semibold text-ink">We couldn't load the programmes just now.</p>
          <p className="mt-1 text-sm text-ink-2">Please check your connection and try again. The information above still applies.</p>
          <Button size="sm" variant="outline" className="mt-4" onClick={reload}><RefreshCw className="size-4" /> Try again</Button>
        </Card>
      ) : !data?.length ? (
        <Card className="mt-6 flex items-start gap-3 p-6" data-testid="programmes-empty">
          <GraduationCap className="mt-0.5 size-5 shrink-0 text-maroon" />
          <div>
            <p className="font-semibold text-ink">No programmes are listed at the moment.</p>
            <p className="mt-1 text-sm text-ink-2">New programmes will appear here as soon as they are announced. <Link to="/contact" className="font-semibold text-maroon underline">Contact us</Link> with any questions.</p>
          </div>
        </Card>
      ) : (
        <div className={`mt-6 grid gap-5 ${data.length > 1 ? 'md:grid-cols-2' : ''}`}>
          {data.map((p) => {
            const img = bannerUrl(p.banner_path)
            return (
              <Card key={p.id} className="flex flex-col overflow-hidden" data-testid="programme-card">
                {img && <img src={img} alt="" className="h-40 w-full object-cover" loading="lazy" />}
                <div className="flex flex-1 flex-col p-6">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-2xl text-ink">{p.name}</h3>
                    {p.registration_open ? <Pill tone="success">Registration open</Pill> : <Pill tone="neutral">Registration closed</Pill>}
                  </div>
                  <p className="mt-2 text-ink-2">{p.short_description}</p>
                  <dl className="mt-4 grid gap-2 text-sm text-ink-2 sm:grid-cols-2">
                    <div className="flex items-center gap-2"><IndianRupee className="size-4 shrink-0 text-gold-ink" /><dt className="sr-only">Registration fee</dt><dd><strong className="text-ink">{feeLabel(p)}</strong></dd></div>
                    {p.duration_days && <div className="flex items-center gap-2"><CalendarDays className="size-4 shrink-0 text-maroon" /><dt className="sr-only">Duration</dt><dd>{p.duration_days} days{p.duration_note ? ` · ${p.duration_note}` : ''}</dd></div>}
                  </dl>
                  {p.highlights.length > 0 && (
                    <ul className="mt-4 space-y-1.5">
                      {p.highlights.map((h) => <li key={h} className="flex gap-2 text-sm text-ink-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {h}</li>)}
                    </ul>
                  )}
                  {p.description && <p className="mt-4 text-sm text-ink-3">{p.description}</p>}
                  <div className="mt-auto pt-6">
                    {!p.registration_open ? (
                      <span className={buttonClass('outline', 'md', 'pointer-events-none opacity-60')} aria-disabled="true">Registration closed</span>
                    ) : p.fee_mode === 'separate' ? (
                      <Link to="/contact" className={buttonClass('outline')}>Ask about registration</Link>
                    ) : (
                      <Link to="/register" className={buttonClass('primary')}>Register now</Link>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </section>
  )
}
