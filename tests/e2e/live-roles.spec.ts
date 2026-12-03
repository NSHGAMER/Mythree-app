// Role routing on a deployed site (BASE_URL), with the staging test accounts:
//   BASE_URL=https://mythree.mythreesamskritam.workers.dev npx playwright test live-roles
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = process.env.E2E_PASSWORD ?? process.env.LOADTEST_PASSWORD
test.skip(!process.env.BASE_URL || !PASSWORD, 'run against a deployed site with BASE_URL and the test password')

async function signIn(page: Page, email: string, start = '/login') {
  await page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })
  await page.goto(start)
  if (!/\/login$/.test(page.url())) await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD!)
  await page.getByRole('button', { name: 'Login' }).click()
}

test('admin lands in the Admin Dashboard (from /login and from a member page)', async ({ page, browser }) => {
  const failed: string[] = []
  page.on('response', (r) => { if (r.url().includes('supabase.co') && r.status() >= 400) failed.push(`${r.status()} ${r.url().replace(/\?.*/, '')}`) })
  page.on('console', (m) => { if (m.type() === 'error') failed.push(`console: ${m.text().slice(0, 160)}`) })
  await signIn(page, 'admin-test@mythree.test')
  await expect(page, failed.join('\n')).toHaveURL(/\/admin$/, { timeout: 20000 })
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible({ timeout: 20000 })
  await page.goto('/admin/launch')
  await expect(page.getByRole('heading', { name: 'Launch monitor' })).toBeVisible({ timeout: 20000 })
  const p2 = await browser.newPage()
  await signIn(p2, 'admin-test@mythree.test', '/app')
  await expect(p2).toHaveURL(/\/admin$/, { timeout: 20000 })
  await p2.close()
})

test('member lands in the member dashboard and is refused admin pages', async ({ page }) => {
  await signIn(page, 'loadtest+97@mythree.test')
  await expect(page).toHaveURL(/\/app$/, { timeout: 20000 })
  await page.goto('/admin')
  await expect(page.getByText(/403|Access restricted/).first()).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('navigation', { name: 'Admin' })).toHaveCount(0)
})
