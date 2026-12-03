// Guru Dakshina has no suggested or pre-selected amount (3 Dec 2026). Nothing is paid in these tests.
import { expect, test, type Page } from '@playwright/test'

const URL_ = process.env.VITE_SUPABASE_URL ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? process.env.LOADTEST_PASSWORD

const prepare = (page: Page) =>
  page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })

test('public Guru Dakshina page shows no fixed amount and says it is optional', async ({ page }) => {
  await prepare(page)
  await page.goto('/guru-dakshina')
  const main = page.locator('main')
  await expect(main.getByText('Any amount you wish – or nothing at all')).toBeVisible()
  await expect(main.getByText(/Suggested contribution/i)).toHaveCount(0)
  await expect(main.getByText('₹151')).toHaveCount(0)
})

test('member Guru Dakshina: no ₹151 preset, nothing pre-selected, any amount can be chosen', async ({ page }) => {
  test.skip(!PASSWORD || !/mxxkpcincouaniqryzfy/.test(URL_), 'needs the staging project and test password')
  await prepare(page)
  // Staging has no Razorpay keys; pretend payments are on (in this browser only) so the amount picker is shown. No order is created.
  await page.route(/\/functions\/v1\/payments-config/, (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: true, key_id: 'rzp_test_placeholder', test_mode: true }) }))
  await page.route(/\/functions\/v1\/payments-create-order/, (r) => r.abort('failed')) // safety: never create an order
  await page.goto('/login')
  await page.getByLabel('Email').fill('loadtest+95@mythree.test')
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD!)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page).toHaveURL(/\/app$/, { timeout: 15000 })
  await page.goto('/app/guru-dakshina')
  await expect(page.getByText('Choose an amount', { exact: true })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText(/Entirely optional/)).toBeVisible()
  await expect(page.getByRole('button', { name: '₹151' })).toHaveCount(0)
  await expect(page.getByText('Suggested', { exact: true })).toHaveCount(0)
  const offer = page.getByRole('button', { name: 'Choose an amount to offer' })
  await expect(offer).toBeDisabled() // nothing chosen → nothing can be paid
  await page.getByRole('button', { name: '₹501' }).click()
  await expect(page.getByRole('button', { name: 'Offer ₹501 Guru Dakshina' })).toBeEnabled()
  await page.getByPlaceholder(/Minimum ₹/).fill('75')
  await expect(page.getByRole('button', { name: 'Offer ₹75 Guru Dakshina' })).toBeEnabled()
})
