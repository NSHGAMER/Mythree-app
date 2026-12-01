// Public Programme page follows Programme Management (staging data), and the About page Sanskrit subtitle size.
// Uses the two existing staging programmes only; every change is reverted in `finally`.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'

const URL_ = process.env.VITE_SUPABASE_URL ?? ''
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? process.env.LOADTEST_PASSWORD
const DEMO = 'demo-spoken-sanskrit-weekend'
const DEMO_NAME = 'Spoken Sanskrit – Weekend Batch (demonstration)'

const prepare = (page: Page) =>
  page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })
const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
/** What a visitor does when coming back to an open tab: the page re-reads the list (no reload, no code change). */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))

test.describe('About page', () => {
  test('Sanskrit subtitle is 2px larger (20px → 22px) and stays smaller than the English heading; other heroes unchanged', async ({ page }) => {
    await prepare(page)
    await page.goto('/about')
    const sub = page.locator('main p[lang="sa"]').first()
    await expect(sub).toHaveText('स्वाध्यायप्रवचनाभ्यां न प्रमदितव्यम्')
    const m = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('main p[lang="sa"]')!)
      const h = getComputedStyle(document.querySelector('main h1')!)
      return { sub: parseFloat(s.fontSize), line: parseFloat(s.lineHeight), head: parseFloat(h.fontSize), family: s.fontFamily, align: s.textAlign, marginTop: s.marginTop, heading: document.querySelector('main h1')!.textContent }
    })
    expect(m.sub).toBe(22)
    expect(m.sub).toBeLessThan(m.head) // 36px on phones, 48px from 640px up
    expect(m.line).toBeCloseTo(30.8, 1) // same 1.4 ratio as before (20px / 28px)
    expect(m.family).toMatch(/Tiro Devanagari Sanskrit/)
    expect(m.align).toBe('center')
    expect(m.marginTop).toBe('12px')
    expect(m.heading).toBe('A home for Sanskrit')
    await noHorizontalScroll(page)
    // the shared hero keeps 20px on the other pages
    await page.goto('/contact')
    await expect(page.locator('main p[lang="sa"]').first()).toHaveText('सम्पर्कः')
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main p[lang="sa"]')!).fontSize))).toBe(20)
  })
})

test.describe('Programme page – states', () => {
  test('loading, empty and error states', async ({ page }) => {
    await prepare(page)
    // empty: the database returns no published programmes
    await page.route(/\/rest\/v1\/rpc\/public_programmes/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
    await page.goto('/programme')
    await expect(page.getByTestId('programmes-empty')).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole('heading', { name: /180-day Sanskrit journey/ })).toBeVisible()
    // error: every attempt fails → message with "Try again"; the rest of the page stays
    await page.unroute(/\/rest\/v1\/rpc\/public_programmes/)
    await page.route(/\/rest\/v1\/rpc\/public_programmes/, (r) => r.abort('failed'))
    await page.reload()
    await expect(page.getByTestId('programmes-error')).toBeVisible({ timeout: 20000 })
    await expect(page.getByRole('heading', { name: 'How each chapter works' })).toBeVisible()
    // recovery: "Try again" loads the real list
    await page.unroute(/\/rest\/v1\/rpc\/public_programmes/)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByTestId('programme-card').first()).toBeVisible({ timeout: 15000 })
    // loading: a slow answer shows the skeleton first
    await page.route(/\/rest\/v1\/rpc\/public_programmes/, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.fallback() })
    await page.reload()
    await expect(page.getByTestId('programmes-loading')).toBeVisible()
    await expect(page.getByTestId('programme-card').first()).toBeVisible({ timeout: 15000 })
  })
})

test.describe('Programme page – follows Programme Management', () => {
  test.skip(!PASSWORD || !/mxxkpcincouaniqryzfy/.test(URL_), 'needs the staging project and test password')
  let admin: SupabaseClient
  let original: Record<string, unknown>

  test.beforeAll(async () => {
    admin = createClient(URL_, KEY, { auth: { persistSession: false } })
    await admin.auth.signInWithPassword({ email: 'admin-test@mythree.test', password: PASSWORD! })
    original = (await admin.from('programmes').select('short_description, status, registration_open').eq('slug', DEMO).single()).data!
  })
  test.afterAll(async () => {
    await admin.from('programmes').update(original).eq('slug', DEMO)
  })

  test('published programmes from the database, with fee and registration status, on every screen size', async ({ page }) => {
    await prepare(page)
    const main = page.getByTestId('programme-card').filter({ hasText: 'Sanskrit Learning Programme' })
    const demo = page.getByTestId('programme-card').filter({ hasText: DEMO_NAME })
    // The desktop run of the next test edits the demo programme for a few seconds; re-check until the page and the
    // database agree (the demo is in its normal state again) instead of failing on that shared moment.
    await expect(async () => {
      await page.goto('/programme')
      await expect(main).toBeVisible({ timeout: 10000 })
      await expect(main.getByTestId('programme-fee')).toHaveText('Registration Fee: ₹151', { timeout: 2000 })
      await expect(main.getByText('Registration open')).toBeVisible({ timeout: 2000 })
      await expect(demo).toBeVisible({ timeout: 2000 })
      await expect(demo.getByTestId('programme-fee')).toHaveText('Registration Fee: ₹251', { timeout: 2000 })
      await expect(demo.getByText('Registration closed')).toHaveCount(2, { timeout: 2000 }) // status pill + disabled button
      // the cards are exactly the published rows – nothing hard-coded
      const published = (await admin.from('programmes').select('name').eq('status', 'published')).data!.map((p) => p.name)
      await expect(page.getByTestId('programme-card')).toHaveCount(published.length, { timeout: 2000 })
    }).toPass({ timeout: 45000 })
    await noHorizontalScroll(page)
    // owner's sketch: name (centred) → bordered box with description + fee → full-width button, in that order
    for (const card of await page.getByTestId('programme-card').all()) {
      const box = (await card.boundingBox())!
      const title = card.getByRole('heading', { level: 3 })
      const details = card.getByTestId('programme-details')
      const button = card.locator('a, span[aria-disabled]').last()
      expect(await title.evaluate((e) => getComputedStyle(e).textAlign)).toBe('center')
      expect(await details.evaluate((e) => parseFloat(getComputedStyle(e).borderTopWidth))).toBeGreaterThan(0)
      await expect(details.getByTestId('programme-fee')).toBeVisible()
      const [t, d, b] = [(await title.boundingBox())!, (await details.boundingBox())!, (await button.boundingBox())!]
      expect(t.y + t.height).toBeLessThanOrEqual(d.y)
      expect(d.y + d.height).toBeLessThanOrEqual(b.y)
      expect(b.width / box.width).toBeGreaterThan(0.8)
    }
    await expect(main.getByRole('link', { name: 'Register', exact: true })).toHaveAttribute('href', '/register')
    await noHorizontalScroll(page)
  })

  test('edit, open/close registration, unpublish/publish and archive are reflected on an open page', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'changes shared staging data – run once')
    await prepare(page)
    await page.goto('/programme')
    const demo = page.getByTestId('programme-card').filter({ hasText: DEMO_NAME })
    await expect(demo).toBeVisible({ timeout: 15000 })
    const set = async (patch: Record<string, unknown>) => {
      const r = await admin.from('programmes').update(patch).eq('slug', DEMO)
      expect(r.error).toBeNull()
      await comeBack(page)
    }
    try {
      await set({ short_description: 'Edited by the screen test – this text comes from Programme Management.' })
      await expect(demo.getByText('Edited by the screen test')).toBeVisible({ timeout: 10000 })

      await set({ registration_open: true })
      await expect(demo.getByText('Registration open')).toBeVisible({ timeout: 10000 })
      await expect(demo.getByRole('link', { name: 'Enquire to register' })).toBeVisible()
      await set({ registration_open: false })
      await expect(demo.getByText('Registration closed').first()).toBeVisible({ timeout: 10000 })

      await set({ status: 'draft' })
      await expect(demo).toHaveCount(0, { timeout: 10000 })
      await set({ status: 'published' })
      await expect(demo).toBeVisible({ timeout: 10000 })

      await set({ status: 'archived' })
      await expect(demo).toHaveCount(0, { timeout: 10000 })
      const row = (await admin.from('programmes').select('archived_at, registration_open').eq('slug', DEMO).single()).data!
      expect(row.archived_at).not.toBeNull()
      expect(row.registration_open).toBe(false)
    } finally {
      await admin.from('programmes').update(original).eq('slug', DEMO)
    }
    await comeBack(page)
    await expect(demo).toBeVisible({ timeout: 10000 })
    // the membership fee was never touched
    const fee = (await admin.from('app_settings').select('registration_fee').eq('id', 1).single()).data!
    expect(fee.registration_fee).toBe(151)
  })
})
