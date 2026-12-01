// Chapter learning materials + programme management on screen (local preview connected to STAGING).
import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'

const URL_ = process.env.VITE_SUPABASE_URL ?? ''
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? process.env.LOADTEST_PASSWORD
test.skip(!PASSWORD || !/mxxkpcincouaniqryzfy/.test(URL_), 'needs the staging project and test password')

const prepare = async (page: Page) =>
  page.addInitScript(() => {
    sessionStorage.setItem('mythree-splash', '1')
    localStorage.setItem('mythree-cookie-consent', JSON.stringify({ necessary: true, preferences: true, analytics: false, decidedAt: new Date().toISOString() }))
    localStorage.setItem('mythree-install-dismissed', String(Date.now()))
  })
async function login(page: Page, email: string) {
  await prepare(page)
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD!)
  await page.getByRole('button', { name: 'Login' }).click()
}
const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)

test('public Programme page keeps the 180-day journey and lists published programmes from the database', async ({ page }) => {
  await prepare(page)
  await page.goto('/programme')
  await expect(page.getByRole('heading', { name: /180-day Sanskrit journey/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Finish sooner' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Or take longer' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Our programmes' })).toBeVisible({ timeout: 20000 })
  const card = page.getByTestId('programme-card').filter({ hasText: 'Sanskrit Learning Programme' })
  await expect(card).toBeVisible()
  await expect(card.getByTestId('programme-fee')).toHaveText('Registration Fee: ₹151')
  await expect(card.getByRole('link', { name: 'Register', exact: true })).toBeVisible()
  await noHorizontalScroll(page)
})

test('member sees "Chapter Learning Materials" before the test; admin pages load', async ({ page, browser }) => {
  // arrange: one published link + one draft link on chapter 1 (created through the admin's own permissions)
  const admin = createClient(URL_, KEY, { auth: { persistSession: false } })
  await admin.auth.signInWithPassword({ email: 'admin-test@mythree.test', password: PASSWORD! })
  const ch = (await admin.from('chapters').select('id').eq('is_published', true).order('position').limit(1).single()).data!
  const tag = `${test.info().project.name}-${Date.now()}`
  const rows = await admin.from('chapter_materials').insert([
    { chapter_id: ch.id, type: 'url', title: `Published link ${tag}`, description: 'Read this first', external_url: 'https://example.org/sanskrit', status: 'published' },
    { chapter_id: ch.id, type: 'url', title: `Draft link ${tag}`, external_url: 'https://example.org/draft', status: 'draft' },
  ]).select('id')
  try {
    await login(page, 'loadtest+93@mythree.test')
    await expect(page).toHaveURL(/\/app$/, { timeout: 15000 })
    await page.goto(`/app/learn/${ch.id}`)
    await expect(page.getByRole('heading', { name: 'Chapter Learning Materials' })).toBeVisible({ timeout: 20000 })
    await expect(page.getByText(`Published link ${tag}`)).toBeVisible()
    await expect(page.getByText(`Draft link ${tag}`)).toHaveCount(0)
    // existing chapter information is still there
    await expect(page.getByText('Pass mark')).toBeVisible()
    await expect(page.getByText('Reward')).toBeVisible()
    await noHorizontalScroll(page)

    const adminPage = await browser.newPage()
    await login(adminPage, 'admin-test@mythree.test')
    await expect(adminPage).toHaveURL(/\/admin$/, { timeout: 15000 })
    await adminPage.goto('/admin/materials')
    await expect(adminPage.getByRole('heading', { name: 'Learning materials' })).toBeVisible()
    await expect(adminPage.getByText(`Draft link ${tag}`)).toBeVisible()
    await adminPage.goto('/admin/programmes')
    await expect(adminPage.getByRole('heading', { name: 'Programme Management' })).toBeVisible()
    await expect(adminPage.getByText('Sanskrit Learning Programme')).toBeVisible()
    await adminPage.close()
  } finally {
    await admin.from('chapter_materials').delete().in('id', (rows.data ?? []).map((r) => r.id))
  }
})

test('admin adds, publishes and deletes a PDF and a programme through the screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'UI workflow checked once on desktop')
  const tag = Date.now().toString(36)
  await login(page, 'admin-test@mythree.test')
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 })
  page.on('dialog', (d) => d.accept())

  // learning material: PDF upload with progress → publish → visible in list → delete
  await page.goto('/admin/materials')
  await page.getByRole('button', { name: 'Add material' }).click()
  await page.getByLabel('Title').fill(`UI PDF ${tag}`)
  await page.getByLabel('Short description').fill('Uploaded through the admin screen')
  await page.locator('#material-file').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
  await page.getByRole('button', { name: 'Publish' }).last().click()
  const row = page.getByTestId('material-row').filter({ hasText: `UI PDF ${tag}` })
  await expect(page.getByText(`UI PDF ${tag}`)).toBeVisible({ timeout: 15000 })
  await expect(row.getByText('Published')).toBeVisible()
  await row.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText(`UI PDF ${tag}`)).toHaveCount(0, { timeout: 15000 })

  // programme: create published with a display-only fee → visible on the public page → archive
  await page.goto('/admin/programmes')
  await page.getByRole('button', { name: 'New programme' }).click()
  await page.getByLabel('Programme name').fill(`UI Programme ${tag}`)
  await page.getByLabel('Short description').fill('A programme created by the screen test.')
  await page.getByLabel('Registration fee').selectOption('separate')
  await page.getByLabel('Programme fee (₹)').fill('251')
  await page.getByLabel('Status').selectOption('published')
  await page.getByRole('button', { name: 'Save programme' }).click()
  await expect(page.getByText(`UI Programme ${tag}`)).toBeVisible({ timeout: 15000 })
  await page.goto('/programme')
  const card = page.getByTestId('programme-card').filter({ hasText: `UI Programme ${tag}` })
  await expect(card).toBeVisible({ timeout: 15000 })
  await expect(card.getByTestId('programme-fee')).toHaveText('Registration Fee: ₹251')
  await expect(card.getByRole('link', { name: 'Enquire to register' })).toBeVisible()
  await page.goto('/admin/programmes')
  const prow = page.getByTestId('programme-row').filter({ hasText: `UI Programme ${tag}` })
  await prow.getByRole('button', { name: 'Archive' }).click()
  await expect(prow.getByText('Archived')).toBeVisible({ timeout: 15000 })

  // clean up the test programme (archived → draft → delete, the only allowed way)
  const admin = createClient(URL_, KEY, { auth: { persistSession: false } })
  await admin.auth.signInWithPassword({ email: 'admin-test@mythree.test', password: PASSWORD! })
  await admin.from('programmes').update({ status: 'draft' }).like('name', `UI Programme ${tag}`)
  await admin.from('programmes').delete().like('name', `UI Programme ${tag}`)
})
