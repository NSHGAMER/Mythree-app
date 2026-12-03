import { FlaskConical } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { canonicalFor, DEMO_MODE } from '../lib/site'

function setLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

/** Keeps <link rel="canonical"> and og:url on the root domain for the current page (Google renders the app before indexing). */
export function CanonicalUrl() {
  const { pathname } = useLocation()
  useEffect(() => {
    const url = canonicalFor(pathname)
    setLink('canonical', url)
    document.head.querySelector('meta[property="og:url"]')?.setAttribute('content', url)
  }, [pathname])
  return null
}

/** Shown on every page of the demonstration build. */
export function DemoBanner() {
  if (!DEMO_MODE) return null
  return (
    <div className="flex items-center justify-center gap-2 bg-gold-soft px-4 py-1.5 text-center text-xs font-semibold text-gold-ink no-print" role="note" data-testid="demo-banner">
      <FlaskConical className="size-3.5 shrink-0" /> Demonstration version – registration and payments are not open yet.
    </div>
  )
}
