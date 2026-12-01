import { GraduationCap, Lock, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { PublicProgramme } from '../types'
import { Button, buttonClass, Card, Pill, SkeletonCards } from './ui'

export const bannerUrl = (path: string | null) => (path ? supabase.storage.from('programme-banners').getPublicUrl(path).data.publicUrl : null)

/** The fee exactly as stored for the programme (membership programmes show the live ₹151 setting). Display only. */
export function feeLabel(p: Pick<PublicProgramme, 'fee_mode' | 'fee'>) {
  if (p.fee_mode === 'free' || p.fee <= 0) return 'Free'
  return `₹${p.fee.toLocaleString('en-IN')}`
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
    // returning to the window always refreshes; the timer and tab switches only while the page is visible
    const onFocus = () => reload()
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, PROGRAMME_REFRESH_MS)
    return () => {
      window.removeEventListener('focus', onFocus)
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
        <div className={`mt-6 grid gap-6 ${data.length > 1 ? 'md:grid-cols-2' : 'mx-auto max-w-xl'} ${data.length > 2 ? 'lg:grid-cols-3' : ''}`}>
          {data.map((p) => <ProgrammeCard key={p.id} p={p} />)}
        </div>
      )}
    </section>
  )
}

/**
 * One programme, in three parts (owner's sketch, 1 Dec 2026): name at the top · bordered box with the description and the fee ·
 * full-width button at the bottom. The button only uses approved workflows:
 *  - membership programme, registration open → the normal Mythree registration (₹151) at /register
 *  - separate-fee programme → no online programme registration exists (fees are display-only), so it opens the contact page
 *  - registration closed → a disabled button that says so
 */
export function ProgrammeCard({ p }: { p: PublicProgramme }) {
  const img = bannerUrl(p.banner_path)
  const full = 'w-full whitespace-normal text-center'
  return (
    <Card as="article" className="flex h-full flex-col overflow-hidden border-gold/40 p-0" data-testid="programme-card" aria-labelledby={`programme-${p.id}`}>
      {img && <img src={img} alt="" className="h-36 w-full object-cover" loading="lazy" />}

      {/* 1 · programme name */}
      <header className="border-b border-gold/30 px-6 pb-4 pt-6 text-center">
        <h3 id={`programme-${p.id}`} className="text-2xl leading-snug text-ink [overflow-wrap:anywhere]">{p.name}</h3>
        <div className="mt-3 flex justify-center">
          {p.registration_open ? <Pill tone="success">Registration open</Pill> : <Pill tone="neutral"><Lock className="mr-1 inline size-3.5 align-[-2px]" />Registration closed</Pill>}
        </div>
      </header>

      {/* 2 · description + fee in one bordered box */}
      <div className="flex flex-1 flex-col px-6 py-5">
        <div className="flex flex-1 flex-col rounded-2xl border border-gold/45 bg-surface-2/40 p-5" data-testid="programme-details">
          <p className="flex-1 text-[0.95rem] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{p.short_description}</p>
          <div className="mt-5 border-t border-gold/25 pt-4 text-center">
            <p className="text-lg text-ink" data-testid="programme-fee">
              <span className="font-semibold">Registration Fee:</span> <strong className="text-gold-ink">{feeLabel(p)}</strong>
            </p>
            {p.fee_mode === 'membership' && p.fee > 0 && <p className="mt-1 text-xs text-ink-3">one-time Mythree membership fee</p>}
            {p.fee_mode === 'separate' && <p className="mt-1 text-xs text-ink-3">shown for information – not collected online</p>}
          </div>
        </div>
      </div>

      {/* 3 · register button */}
      <div className="px-6 pb-6">
        {!p.registration_open ? (
          <span className={buttonClass('outline', 'lg', `${full} pointer-events-none opacity-60`)} aria-disabled="true">Registration closed</span>
        ) : p.fee_mode === 'separate' ? (
          <Link to="/contact" className={buttonClass('outline', 'lg', `${full} border-gold/60`)}>Enquire to register</Link>
        ) : (
          <Link to="/register" className={buttonClass('primary', 'lg', full)}>Register</Link>
        )}
      </div>
    </Card>
  )
}
