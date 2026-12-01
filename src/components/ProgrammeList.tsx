import { CalendarDays, CheckCircle2, IndianRupee } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { PublicProgramme } from '../types'
import { buttonClass, Card, Pill, SkeletonCards } from './ui'

export const bannerUrl = (path: string | null) => (path ? supabase.storage.from('programme-banners').getPublicUrl(path).data.publicUrl : null)

export function feeLabel(p: Pick<PublicProgramme, 'fee_mode' | 'fee'>) {
  if (p.fee_mode === 'free' || p.fee <= 0) return 'Free'
  return `₹${p.fee.toLocaleString('en-IN')}${p.fee_mode === 'membership' ? ' one-time registration' : ''}`
}

/** Published programmes, managed by admins in Programme Management – no code change or redeploy needed. */
export function ProgrammeList() {
  const { data, loading } = useAsync(() => api.programmes(), [])
  if (loading && !data) return <SkeletonCards count={1} />
  if (!data?.length) return null
  return (
    <section aria-labelledby="programmes-heading" className="mt-16">
      <h2 id="programmes-heading" className="text-3xl text-ink">Our programmes</h2>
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
    </section>
  )
}
