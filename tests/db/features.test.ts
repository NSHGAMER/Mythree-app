// Chapter learning materials (0012) and programme management (0013) – staging integration tests.
//   set -a; . ./.env.staging; set +a; npx vitest run -c vitest.db.config.ts tests/db/features.test.ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const URL_ = process.env.SUPABASE_URL!
const KEY = process.env.SUPABASE_KEY!
const PASSWORD = process.env.LOADTEST_PASSWORD!
if (!/mxxkpcincouaniqryzfy/.test(URL_ ?? '')) throw new Error('features.test.ts must run against the staging project')

type S = { c: SupabaseClient; id: string }
async function signIn(email: string): Promise<S> {
  const c = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return { c, id: data.user.id }
}
const BUCKET = 'chapter-materials'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(4000, 1)])

let admin: S, member: S, pending: S, anon: SupabaseClient
let chapterId: string
const files: string[] = []
const materialIds: string[] = []
const programmeIds: string[] = []
const runTag = Date.now().toString(36)

beforeAll(async () => {
  ;[admin, member, pending] = await Promise.all([signIn('admin-test@mythree.test'), signIn('loadtest+91@mythree.test'), signIn('pending+3@mythree.test')])
  anon = createClient(URL_, KEY, { auth: { persistSession: false } })
  const ch = await admin.c.from('chapters').select('id').eq('is_published', true).order('position').limit(1).single()
  chapterId = ch.data!.id
}, 60_000)

afterAll(async () => {
  if (materialIds.length) await admin.c.from('chapter_materials').delete().in('id', materialIds)
  if (files.length) await admin.c.storage.from(BUCKET).remove(files)
  for (const id of programmeIds) {
    await admin.c.from('programmes').update({ status: 'draft' }).eq('id', id)
    await admin.c.from('programmes').delete().eq('id', id)
  }
  await admin.c.from('app_settings').update({ registration_fee: 151 }).eq('id', 1)
})

async function upload(name: string, body: Buffer, contentType: string, c = admin.c) {
  const path = `${chapterId}/${runTag}-${name}`
  const r = await c.storage.from(BUCKET).upload(path, body, { contentType })
  if (!r.error) files.push(path)
  return { path, error: r.error }
}
async function addMaterial(row: Record<string, unknown>, c = admin.c) {
  const r = await c.from('chapter_materials').insert({ chapter_id: chapterId, ...row }).select('*').single()
  if (r.data) materialIds.push(r.data.id)
  return r
}

describe('chapter learning materials – admin', () => {
  it('uploads and saves each supported file type; the database records the real MIME type and size', async () => {
    for (const [type, name, body, mime] of [['image', 'board.png', png, 'image/png'], ['pdf', 'notes.pdf', pdf, 'application/pdf'], ['video', 'clip.mp4', mp4, 'video/mp4']] as const) {
      const up = await upload(name, body, mime)
      expect(up.error, name).toBeNull()
      const r = await addMaterial({ type, title: `Test ${type}`, storage_path: up.path, status: 'published', position: 10 })
      expect(r.error, name).toBeNull()
      expect(r.data!.mime_type).toBe(mime)
      expect(Number(r.data!.size_bytes)).toBe(body.length)
    }
  })
  it('adds external links (https only)', async () => {
    const ok = await addMaterial({ type: 'url', title: 'Dictionary', external_url: 'https://example.org/sanskrit', status: 'published', position: 20 })
    expect(ok.error).toBeNull()
    const yt = await addMaterial({ type: 'video', title: 'Lesson video', external_url: 'https://youtu.be/dQw4w9WgXcQ', status: 'published', position: 21 })
    expect(yt.error).toBeNull()
    const bad = await addMaterial({ type: 'url', title: 'Insecure', external_url: 'http://example.org', status: 'published' })
    expect(bad.error).toBeTruthy()
  })
  it('rejects a file whose real type, extension or size does not match, a missing upload and a path outside the chapter', async () => {
    const asPdf = await upload('fake.pdf', png, 'image/png')
    const wrongType = await addMaterial({ type: 'pdf', title: 'Not a PDF', storage_path: asPdf.path })
    expect(wrongType.error?.message).toMatch(/INVALID_FILE/)
    const big = await upload('big.png', Buffer.alloc(6 * 1024 * 1024, 1), 'image/png')
    expect(big.error).toBeNull()
    const tooBig = await addMaterial({ type: 'image', title: 'Too big', storage_path: big.path })
    expect(tooBig.error?.message).toMatch(/INVALID_FILE/)
    const ghost = await addMaterial({ type: 'image', title: 'Ghost', storage_path: `${chapterId}/does-not-exist.png` })
    expect(ghost.error?.message).toMatch(/UPLOAD_NOT_FOUND/)
    const elsewhere = await addMaterial({ type: 'image', title: 'Elsewhere', storage_path: `00000000-0000-0000-0000-000000000000/${runTag}.png` })
    expect(elsewhere.error?.message).toMatch(/INVALID_PATH/)
  })
  it('the bucket refuses disallowed file types', async () => {
    const r = await upload('script.html', Buffer.from('<script>alert(1)</script>'), 'text/html')
    expect(r.error).toBeTruthy()
  })
  it('edits, disables, drafts, reorders and deletes', async () => {
    const d = await addMaterial({ type: 'url', title: 'Draft link', external_url: 'https://example.org/draft', status: 'draft', position: 30 })
    const off = await addMaterial({ type: 'url', title: 'Disabled link', external_url: 'https://example.org/off', status: 'published', is_enabled: false, position: 31 })
    expect(d.error).toBeNull()
    expect(off.error).toBeNull()
    const e = await admin.c.from('chapter_materials').update({ title: 'Draft link (edited)' }).eq('id', d.data!.id).select('title').single()
    expect(e.data!.title).toBe('Draft link (edited)')
    const all = await admin.c.from('chapter_materials').select('id').eq('chapter_id', chapterId).order('position')
    const ids = all.data!.map((x) => x.id).reverse()
    const ro = await admin.c.rpc('admin_reorder_materials', { p_chapter: chapterId, p_ids: ids })
    expect(ro.error).toBeNull()
    const after = await admin.c.from('chapter_materials').select('id').eq('chapter_id', chapterId).order('position')
    expect(after.data!.map((x) => x.id)).toEqual(ids)
    const del = await addMaterial({ type: 'url', title: 'To delete', external_url: 'https://example.org/x', status: 'draft' })
    const rm = await admin.c.from('chapter_materials').delete().eq('id', del.data!.id)
    expect(rm.error).toBeNull()
  })
})

describe('chapter learning materials – members and outsiders', () => {
  it('members see only published + enabled materials, before the test', async () => {
    const { data, error } = await member.c.rpc('chapter_materials_for', { p_chapter: chapterId })
    expect(error).toBeNull()
    const titles = (data as { title: string }[]).map((m) => m.title)
    expect(titles).toEqual(expect.arrayContaining(['Test image', 'Test pdf', 'Test video', 'Dictionary', 'Lesson video']))
    expect(titles).not.toContain('Draft link (edited)')
    expect(titles).not.toContain('Disabled link')
  })
  it('members can open published files with a signed link, but not drafts', async () => {
    const list = (await member.c.rpc('chapter_materials_for', { p_chapter: chapterId })).data as { storage_path: string | null; title: string }[]
    const pdfItem = list.find((m) => m.title === 'Test pdf')!
    const ok = await member.c.storage.from(BUCKET).createSignedUrl(pdfItem.storage_path!, 60)
    expect(ok.error).toBeNull()
    const res = await fetch(ok.data!.signedUrl)
    expect(res.status).toBe(200)
    const draftFile = await upload('draft.png', png, 'image/png')
    const draft = await addMaterial({ type: 'image', title: 'Draft image', storage_path: draftFile.path, status: 'draft' })
    expect(draft.error).toBeNull()
    const denied = await member.c.storage.from(BUCKET).createSignedUrl(draftFile.path, 60)
    expect(denied.error).toBeTruthy()
  })
  it('members cannot read the table directly, add, change, reorder, upload or delete', async () => {
    const read = await member.c.from('chapter_materials').select('id')
    expect(read.data ?? []).toHaveLength(0)
    const ins = await member.c.from('chapter_materials').insert({ chapter_id: chapterId, type: 'url', title: 'Hack', external_url: 'https://evil.example' })
    expect(ins.error).toBeTruthy()
    const upd = await member.c.from('chapter_materials').update({ title: 'x' }).eq('id', materialIds[0]).select('id')
    expect(upd.data ?? []).toHaveLength(0)
    const ro = await member.c.rpc('admin_reorder_materials', { p_chapter: chapterId, p_ids: [] })
    expect(ro.error).toBeTruthy()
    const up = await member.c.storage.from(BUCKET).upload(`${chapterId}/${runTag}-member.png`, png, { contentType: 'image/png' })
    expect(up.error).toBeTruthy()
    const rm = await member.c.storage.from(BUCKET).remove([files[0]])
    expect(rm.data ?? []).toHaveLength(0)
    const still = await admin.c.storage.from(BUCKET).createSignedUrl(files[0], 60)
    expect(still.error).toBeNull()
  })
  it('pending (unpaid) members and anonymous visitors get nothing', async () => {
    const p = await pending.c.rpc('chapter_materials_for', { p_chapter: chapterId })
    expect(p.error?.message).toMatch(/REGISTRATION_PENDING/)
    const pFile = await pending.c.storage.from(BUCKET).createSignedUrl(files[1], 60)
    expect(pFile.error).toBeTruthy()
    const a = await anon.rpc('chapter_materials_for', { p_chapter: chapterId })
    expect(a.error).toBeTruthy()
    const aFile = await anon.storage.from(BUCKET).createSignedUrl(files[1], 60)
    expect(aFile.error).toBeTruthy()
  })
})

describe('programme management', () => {
  it('the existing programme is published with the real ₹151 membership fee', async () => {
    const { data } = await anon.rpc('public_programmes')
    const main = (data as { slug: string; fee: number; fee_mode: string; duration_days: number }[]).find((p) => p.slug === 'sanskrit-learning-programme')!
    expect(main).toMatchObject({ fee_mode: 'membership', fee: 151, duration_days: 180 })
  })
  it('admins add a draft (hidden), publish it (appears), update the fee (reflected) and close registration', async () => {
    const slug = `test-programme-${runTag}`
    const ins = await admin.c.from('programmes').insert({ slug, name: 'Test Programme', short_description: 'A short test programme for staging checks.', fee_mode: 'separate', fee_amount: 499, status: 'draft' }).select('id').single()
    expect(ins.error).toBeNull()
    programmeIds.push(ins.data!.id)
    const hidden = (await anon.rpc('public_programmes')).data as { slug: string }[]
    expect(hidden.map((p) => p.slug)).not.toContain(slug)
    const direct = await anon.from('programmes').select('slug').eq('slug', slug)
    expect(direct.data ?? []).toHaveLength(0)
    await admin.c.from('programmes').update({ status: 'published' }).eq('id', ins.data!.id)
    let pub = ((await anon.rpc('public_programmes')).data as { slug: string; fee: number; registration_open: boolean }[]).find((p) => p.slug === slug)!
    expect(pub).toMatchObject({ fee: 499, registration_open: true })
    await admin.c.from('programmes').update({ fee_amount: 599, registration_open: false }).eq('id', ins.data!.id)
    pub = ((await anon.rpc('public_programmes')).data as { slug: string; fee: number; registration_open: boolean }[]).find((p) => p.slug === slug)!
    expect(pub).toMatchObject({ fee: 599, registration_open: false })
  })
  it('published programmes are archived, never deleted; archiving hides them and closes registration', async () => {
    const id = programmeIds[0]
    const del = await admin.c.from('programmes').delete().eq('id', id)
    expect(del.error?.message).toMatch(/ARCHIVE_INSTEAD_OF_DELETE/)
    const arch = await admin.c.from('programmes').update({ status: 'archived' }).eq('id', id).select('registration_open, archived_at').single()
    expect(arch.data!.registration_open).toBe(false)
    expect(arch.data!.archived_at).toBeTruthy()
    const list = (await anon.rpc('public_programmes')).data as { id: string }[]
    expect(list.map((p) => p.id)).not.toContain(id)
  })
  it('members and visitors cannot create or change programmes', async () => {
    const m = await member.c.from('programmes').insert({ slug: `hack-${runTag}`, name: 'Hack', short_description: 'Should never be created.' })
    expect(m.error).toBeTruthy()
    const a = await anon.from('programmes').update({ name: 'x' }).eq('slug', 'sanskrit-learning-programme').select('id')
    expect(a.data ?? []).toHaveLength(0)
  })
  it('a programme fee never changes the membership fee or Guru Dakshina; membership display follows the real setting', async () => {
    const reg = await member.c.rpc('my_registration')
    expect(reg.data.fee).toBe(151)
    await admin.c.from('app_settings').update({ registration_fee: 175 }).eq('id', 1)
    const main = ((await anon.rpc('public_programmes')).data as { slug: string; fee: number }[]).find((p) => p.slug === 'sanskrit-learning-programme')!
    expect(main.fee).toBe(175)
    await admin.c.from('app_settings').update({ registration_fee: 151 }).eq('id', 1)
    const contrib = await member.c.from('contributions').select('id').limit(1)
    expect(contrib.error).toBeNull() // Guru Dakshina table untouched and still readable for own rows
  })
})
