// Checks for the public demonstration build (VITE_DEMO_MODE=true, staging database) – run against that build:
//   BASE_URL=http://127.0.0.1:4174 E2E_DEMO=1 npx playwright test demo-site
import { expect, test } from '@playwright/test'

test.skip(!process.env.E2E_DEMO, 'only for the demonstration build (set E2E_DEMO=1 and BASE_URL)')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })
})

test('every public route opens directly (refresh-safe), shows the demonstration banner and the root-domain canonical', async ({ page }) => {
  for (const path of ['/', '/about', '/programme', '/contact', '/guru-dakshina', '/privacy', '/terms', '/cookies']) {
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(200)
    await expect(page.getByTestId('demo-banner').first()).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://mythreesamskritam.org${path}`)
    await page.reload()
    await expect(page.locator('main')).toBeVisible()
  }
})

test('member and admin addresses open the app (login), unknown addresses show the 404 page', async ({ page }) => {
  for (const path of ['/app', '/app/learn', '/admin', '/admin/programmes']) {
    expect((await page.goto(path))?.status(), path).toBe(200)
    await expect(page).toHaveURL(/\/login$/)
  }
  await page.goto('/no-such-page')
  await expect(page.getByText(/404|not found/i).first()).toBeVisible()
})

test('robots.txt and sitemap.xml are served for Google', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Sitemap: https://mythreesamskritam.org/sitemap.xml')
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.status()).toBe(200)
  expect(await sitemap.text()).toContain('<loc>https://mythreesamskritam.org/programme</loc>')
})
