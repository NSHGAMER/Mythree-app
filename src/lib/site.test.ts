import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canonicalFor, PUBLIC_PATHS, SITE_URL } from './site'

describe('Google indexing files', () => {
  it('the canonical host is the root domain, one address per page', () => {
    expect(SITE_URL).toBe('https://mythreesamskritam.org')
    expect(canonicalFor('/')).toBe('https://mythreesamskritam.org/')
    expect(canonicalFor('/about/')).toBe('https://mythreesamskritam.org/about')
    expect(canonicalFor('/programme?utm=x')).toBe('https://mythreesamskritam.org/programme')
  })
  it('sitemap.xml lists exactly the public pages, on the root domain', () => {
    const xml = readFileSync('public/sitemap.xml', 'utf8')
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(PUBLIC_PATHS.map((p) => canonicalFor(p)))
  })
  it('robots.txt allows Googlebot on public pages, keeps member/admin areas out and names the sitemap', () => {
    const robots = readFileSync('public/robots.txt', 'utf8')
    expect(robots).toMatch(/User-agent: \*\nAllow: \//)
    expect(robots).not.toMatch(/Disallow: \/\s*$/m)
    for (const p of ['/app', '/admin', '/auth']) expect(robots).toContain(`Disallow: ${p}`)
    expect(robots).toContain('Sitemap: https://mythreesamskritam.org/sitemap.xml')
    for (const p of PUBLIC_PATHS.filter((x) => x !== '/')) expect(robots).not.toContain(`Disallow: ${p}`)
  })
  it('index.html has the title, description and canonical for search results', () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('<title>Mythree Samskritam')
    expect(html).toMatch(/<meta name="description" content="Mythree Samskritam/)
    expect(html).toContain('<link rel="canonical" href="https://mythreesamskritam.org/" />')
    expect(html).not.toMatch(/noindex/)
  })
})
