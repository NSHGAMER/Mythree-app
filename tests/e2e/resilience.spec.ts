// Root cause of the flaky admin screen test (1 Dec 2026): when the profile read failed once (network error / 5xx under load),
// AuthContext stored "no profile" and RequireAdmin showed the loading screen for ever. These tests reproduce that
// deterministically by failing the profile request, instead of hoping the network is slow.
import { expect, test, type Page } from '@playwright/test'

const URL_ = process.env.VITE_SUPABASE_URL ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? process.env.LOADTEST_PASSWORD
test.skip(!PASSWORD || !/mxxkpcincouaniqryzfy/.test(URL_), 'needs the staging project and test password')

async function login(page: Page, email: string) {
  await page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD!)
  await page.getByRole('button', { name: 'Login' }).click()
}

/** Fail the next `count` profile reads (GET /rest/v1/profiles?…id=eq.…) with the given status, or abort them. */
async function failProfileReads(page: Page, count: number, how: number | 'abort') {
  let left = count
  await page.route(/\/rest\/v1\/profiles\?.*id=eq\./, async (route) => {
    if (route.request().method() !== 'GET' || left <= 0) return route.fallback()
    left--
    if (how === 'abort') return route.abort('failed')
    return route.fulfill({ status: how, contentType: 'application/json', body: JSON.stringify({ message: 'temporary failure (test)' }) })
  })
}

test('admin page opens after a reload even if the first profile read fails (503)', async ({ page }) => {
  await login(page, 'admin-test@mythree.test')
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 })
  await failProfileReads(page, 1, 503)
  await page.goto('/admin/videos')
  await expect(page.getByRole('heading', { name: 'Video lessons' })).toBeVisible()
})

test('admin page opens after a reload even if the first two profile reads hit a network error', async ({ page }) => {
  await login(page, 'admin-test@mythree.test')
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 })
  await failProfileReads(page, 2, 'abort')
  await page.goto('/admin/challenges')
  await expect(page.getByRole('heading', { name: 'Daily & weekly tests' })).toBeVisible()
})

test('a member never reaches an admin page, even when profile reads fail first', async ({ page }) => {
  await login(page, 'loadtest+93@mythree.test')
  await expect(page).toHaveURL(/\/app$/, { timeout: 15000 })
  await failProfileReads(page, 1, 503)
  await page.goto('/admin/videos')
  await expect(page.getByRole('heading', { name: 'Video lessons' })).toHaveCount(0)
  await expect(page.getByText(/403|not allowed|permission|Forbidden/i).first()).toBeVisible()
})

test('an admin who signs in from a member page lands in the Admin Dashboard; a member returns to the page they asked for', async ({ page, browser }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })
  await page.goto('/app/learn') // not signed in → login, remembering /app/learn
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email').fill('admin-test@mythree.test')
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD!)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 })
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible({ timeout: 15000 })

  const m = await browser.newPage()
  await m.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
  })
  await m.goto('/app/learn')
  await m.getByLabel('Email').fill('loadtest+96@mythree.test')
  await m.locator('input[autocomplete="current-password"]').fill(PASSWORD!)
  await m.getByRole('button', { name: 'Login' }).click()
  await expect(m).toHaveURL(/\/app\/learn$/, { timeout: 15000 })
  await m.close()
})
