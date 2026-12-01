// Admin-only access, checked at the database (what the browser cannot bypass), plus the launch monitor (0014).
//   set -a; . ./.env.staging; set +a; npx vitest run -c vitest.db.config.ts tests/db/admin_access.test.ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'

const URL_ = process.env.SUPABASE_URL!
const KEY = process.env.SUPABASE_KEY!
const PASSWORD = process.env.LOADTEST_PASSWORD!
if (!/mxxkpcincouaniqryzfy/.test(URL_ ?? '')) throw new Error('admin_access.test.ts must run against the staging project')

type S = { c: SupabaseClient; id: string }
async function signIn(email: string): Promise<S> {
  const c = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return { c, id: data.user.id }
}
const Z = '00000000-0000-0000-0000-000000000000'

// every admin_* function on staging (listed from pg_proc on 1 Dec 2026), with harmless arguments
const ADMIN_CALLS: [string, Record<string, unknown>][] = [
  ['admin_analytics', {}],
  ['admin_confirm_registration', { p_user: Z, p_reference: 'test' }],
  ['admin_contributions', { p_limit: 1 }],
  ['admin_exam_cohorts', {}],
  ['admin_exam_requests', { p_status: null }],
  ['admin_exam_submissions', { p_schedule: Z, p_status: null }],
  ['admin_import_results', { p_rows: [], p_schedule: Z, p_max: 100, p_file_name: 'x.xlsx', p_dry_run: true, p_publish: false }],
  ['admin_launch_monitor', {}],
  ['admin_mark_session_purged', { p_session: Z }],
  ['admin_member_detail', { p_user: Z }],
  ['admin_member_overview', { p_limit: 1 }],
  ['admin_publish_results', { p_schedule: Z }],
  ['admin_registrations', { p_limit: 1 }],
  ['admin_reorder_chapters', { p_ids: [] }],
  ['admin_reorder_materials', { p_chapter: Z, p_ids: [] }],
  ['admin_save_question', { p_question: {} }],
  ['admin_set_role', { p_user: Z, p_role: 'admin' }],
  ['admin_storage_status', {}],
  ['admin_system_health', {}],
  ['admin_update_exam_request', { p_id: Z, p_status: 'approved', p_courier: null, p_tracking: null, p_notes: null }],
  ['admin_video_stats', {}],
]

let admin: S, member: S, pending: S, anon: SupabaseClient
beforeAll(async () => {
  ;[admin, member, pending] = await Promise.all([signIn('admin-test@mythree.test'), signIn('loadtest+92@mythree.test'), signIn('pending+4@mythree.test')])
  anon = createClient(URL_, KEY, { auth: { persistSession: false } })
}, 60_000)

describe('administrator functions cannot be used by members, pending members or visitors', () => {
  it.each(ADMIN_CALLS)('%s is refused', async (fn, args) => {
    for (const [who, c] of [['member', member.c], ['pending member', pending.c]] as const) {
      const r = await c.rpc(fn, args)
      expect(r.error?.message, `${fn} as ${who}`).toMatch(/FORBIDDEN|permission denied/)
    }
    const a = await anon.rpc(fn, args)
    expect(a.error?.message, `${fn} as visitor`).toMatch(/permission denied|FORBIDDEN/)
  })

  it('a member cannot make themselves admin, add an admin e-mail or read the allow-list', async () => {
    const role = await member.c.from('profiles').update({ role: 'admin' }).eq('id', member.id)
    expect(role.error).toBeTruthy()
    const allow = await member.c.from('admin_allowlist').insert({ email: 'intruder@mythree.test' })
    expect(allow.error).toBeTruthy()
    const read = await member.c.from('admin_allowlist').select('email')
    expect(read.data ?? []).toHaveLength(0)
    const me = await member.c.from('profiles').select('role').eq('id', member.id).single()
    expect(me.data?.role).toBe('member')
  })

  it('a member cannot read other members, other payments or the audit log', async () => {
    const others = await member.c.from('profiles').select('id').neq('id', member.id).limit(5)
    expect(others.data ?? []).toHaveLength(0)
    const pays = await member.c.from('registration_payments').select('id, user_id')
    expect((pays.data ?? []).every((p) => p.user_id === member.id)).toBe(true)
    const audit = await member.c.from('audit_log').select('id').limit(1)
    expect(audit.data ?? []).toHaveLength(0)
  })
})

describe('launch monitor (0014)', () => {
  it('admins get the registration, payment, wave and health summary, and it adds up', async () => {
    const r = await admin.c.rpc('admin_launch_monitor')
    expect(r.error).toBeNull()
    const m = r.data
    const reg = m.registrations
    expect(reg.pending_total).toBe(reg.pending_not_started + reg.pending_in_checkout + reg.pending_failed_can_retry + reg.paid_not_confirmed)
    expect(reg.paid_not_confirmed).toBe(0)
    expect(m.payments.failure_rate_last_30_min).toBeGreaterThanOrEqual(0)
    expect(m.health.max_connections).toBeGreaterThan(0)
    expect(m.health.jobs.length).toBe(4)
    const all = await admin.c.from('profiles').select('id', { count: 'exact', head: true }).neq('role', 'admin')
    expect(reg.confirmed + reg.pending_total + reg.cancelled).toBe(all.count)
  })
})
