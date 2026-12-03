/** Public site settings (build-time, non-secret). */
export const SITE_URL = ((import.meta.env.VITE_SITE_URL as string | undefined) ?? 'https://mythreesamskritam.org').replace(/\/+$/, '')
/** Demonstration build: a banner on every page and new sign-ups paused (the database is the staging copy). */
export const DEMO_MODE = (import.meta.env.VITE_DEMO_MODE as string | undefined) === 'true'

/** Pages Google may index – kept in sync with public/sitemap.xml (tested). */
export const PUBLIC_PATHS = ['/', '/about', '/programme', '/contact', '/guru-dakshina', '/privacy', '/terms', '/cookies'] as const

/** Canonical address for a path: one host (the root domain), no trailing slash except the home page, no query. */
export function canonicalFor(pathname: string): string {
  const p = pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return `${SITE_URL}${p === '/' ? '/' : p}`
}

/** Marks a staging-only demonstration access waiver in profiles.registration_note (scripts/staging_demo_waiver.sql). Not a payment. */
export const DEMO_WAIVER_PREFIX = 'STAGING DEMO ACCESS WAIVER'
export const isDemoWaiver = (note?: string | null) => !!note && note.startsWith(DEMO_WAIVER_PREFIX)
