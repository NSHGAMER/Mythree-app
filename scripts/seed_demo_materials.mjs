// STAGING ONLY – synthetic demonstration materials for chapters 1–3 (no personal data). Safe to re-run: removes earlier
// "[Demo]" materials first. Uses the staging admin test account's own permissions (no service key).
//   set -a; . ./.env.staging; set +a; node scripts/seed_demo_materials.mjs
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const URL_ = process.env.SUPABASE_URL
if (!/mxxkpcincouaniqryzfy/.test(URL_ ?? '')) throw new Error('staging only')
const db = createClient(URL_, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
const { error: le } = await db.auth.signInWithPassword({ email: 'admin-test@mythree.test', password: process.env.LOADTEST_PASSWORD })
if (le) throw le

const vowels = ['अ a', 'आ ā', 'इ i', 'ई ī', 'उ u', 'ऊ ū', 'ऋ ṛ', 'ॠ ṝ', 'ऌ ḷ', 'ए e', 'ऐ ai', 'ओ o', 'औ au', 'अं aṃ', 'अः aḥ']
const card = (title, body) => `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;font-family:'Nirmala UI','Noto Sans Devanagari',sans-serif;background:#fbf6ee;color:#2a1210}
  .w{padding:40px 48px} h1{color:#7a1f1f;margin:0 0 4px;font-size:34px} p.s{margin:0 0 24px;color:#7a5b3a}
  .g{display:grid;grid-template-columns:repeat(5,1fr);gap:14px} .c{background:#fff;border:2px solid #e6c98f;border-radius:16px;text-align:center;padding:14px 6px}
  .c b{display:block;font-size:44px;color:#7a1f1f} .c span{font-size:18px;color:#5a4030} .f{margin-top:22px;font-size:13px;color:#9a8060}
  li{margin:6px 0;font-size:17px}</style><div class="w"><h1>${title}</h1>${body}<p class="f">Mythree · संस्कृतगृहम् · demonstration material (staging)</p></div>`

const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const page = await browser.newPage({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 1 })
await page.setContent(card('स्वराः – The Sanskrit vowels', `<p class="s">Chapter 1 · read each letter aloud, then its transliteration</p><div class="g">${vowels.map((v) => { const [d, t] = v.split(' '); return `<div class="c"><b>${d}</b><span>${t}</span></div>` }).join('')}</div>`))
const png = await page.screenshot({ type: 'png' })
await page.setContent(card('Chapter 1 notes – The Sanskrit alphabet', `<p class="s">Short study notes for the demonstration</p><ol>
  <li>Sanskrit is written in Devanāgarī, from left to right, with a headline (शिरोरेखा) over each word.</li>
  <li>There are 13 core vowels (स्वराः) plus anusvāra (ं) and visarga (ः).</li>
  <li>Consonants (व्यञ्जनानि) are grouped by where they are pronounced: throat, palate, roof, teeth and lips.</li>
  <li>Practise: write अ आ इ ई उ ऊ five times each, saying each sound aloud.</li>
  <li>Then attempt the Chapter 1 test – you can retake it as often as you like.</li></ol>`))
const pdf = await page.pdf({ format: 'A4', printBackground: true })
await browser.close()

const { data: chapters } = await db.from('chapters').select('id, position, title').eq('is_published', true).order('position').limit(3)
const old = await db.from('chapter_materials').select('id, storage_path').like('title', '[Demo]%')
if (old.data?.length) {
  const paths = old.data.map((m) => m.storage_path).filter(Boolean)
  if (paths.length) await db.storage.from('chapter-materials').remove(paths)
  await db.from('chapter_materials').delete().in('id', old.data.map((m) => m.id))
}

const uploaded = []
for (const c of chapters) {
  const { data: objs } = await db.storage.from('chapter-materials').list(c.id)
  const { data: used } = await db.from('chapter_materials').select('storage_path').eq('chapter_id', c.id)
  const keep = new Set((used ?? []).map((u) => u.storage_path))
  const orphans = (objs ?? []).map((o) => `${c.id}/${o.name}`).filter((p) => !keep.has(p))
  if (orphans.length) await db.storage.from('chapter-materials').remove(orphans)
}
async function file(chapter, name, body, contentType) {
  const path = `${chapter}/${crypto.randomUUID()}.${name.split('.').pop()}`
  const { error } = await db.storage.from('chapter-materials').upload(path, body, { contentType })
  if (error) throw error
  uploaded.push(path)
  return path
}
const [c1, c2, c3] = chapters
const rows = [
  { chapter_id: c1.id, type: 'image', title: '[Demo] Vowel chart – स्वराः', description: 'All Sanskrit vowels with transliteration. Read each one aloud before the test.', storage_path: await file(c1.id, 'v.png', png, 'image/png'), position: 1, status: 'published' },
  { chapter_id: c1.id, type: 'pdf', title: '[Demo] Chapter 1 study notes', description: 'One-page notes on the Devanāgarī script and how to practise.', storage_path: await file(c1.id, 'n.pdf', pdf, 'application/pdf'), position: 2, status: 'published' },
  { chapter_id: c1.id, type: 'url', title: '[Demo] Devanāgarī script – overview', description: 'Background reading on the script used for Sanskrit.', external_url: 'https://en.wikipedia.org/wiki/Devanagari', position: 3, status: 'published' },
  { chapter_id: c1.id, type: 'url', title: '[Demo] Draft – not visible to members', description: 'Shows that drafts stay hidden until published.', external_url: 'https://en.wikipedia.org/wiki/Sanskrit', position: 4, status: 'draft' },
  { chapter_id: c2.id, type: 'url', title: '[Demo] Sanskrit greetings – background', description: 'Reading on Sanskrit as a spoken language.', external_url: 'https://en.wikipedia.org/wiki/Sanskrit', position: 1, status: 'published' },
  { chapter_id: c3.id, type: 'url', title: '[Demo] Pronouns – reference (disabled example)', description: 'Disabled items are hidden from members even when published.', external_url: 'https://en.wikipedia.org/wiki/Sanskrit_grammar', position: 1, status: 'published', is_enabled: false },
]
const { data, error } = await db.from('chapter_materials').insert(rows.map((r) => ({ is_enabled: true, ...r }))).select('title, type, status, is_enabled, mime_type, size_bytes')
if (error) {
  await db.storage.from('chapter-materials').remove(uploaded)
  throw error
}
console.table(data)
