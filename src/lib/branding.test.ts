import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Branding audit (3 Dec 2026): the product/organisation name shown to users is "Mythree", never "Maitri".
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|html|css|json|xml|txt|webmanifest)$/.test(p) && !/\.test\./.test(p) ? [p] : []
  })

describe('branding', () => {
  it('no user-facing source, page head, manifest or public file says "Maitri"', () => {
    const all = [...files('src'), ...files('public'), 'index.html', 'vite.config.ts', ...files('supabase/functions')]
    const hits = all.filter((p) => /maitr[iī]|maithri/i.test(readFileSync(p, 'utf8')))
    expect(hits).toEqual([])
  })
  it('the organisation is shown as "Mythree Samskṛta-Samskṛti Pratiṣṭhāna" on Home, About, Privacy and receipts', () => {
    for (const p of ['src/pages/public/Home.tsx', 'src/pages/public/About.tsx', 'src/pages/public/Legal.tsx', 'src/pages/member/Receipt.tsx'])
      expect(readFileSync(p, 'utf8'), p).toContain('Mythree Samskṛta-Samskṛti Pratiṣṭhāna')
  })
})
