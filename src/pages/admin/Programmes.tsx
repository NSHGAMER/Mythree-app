import { Archive, ArchiveRestore, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { feeLabel } from '../../components/ProgrammeList'
import { Alert, Button, Card, EmptyState, Input, Modal, PageHeader, Pill, Select, SkeletonCards, Textarea, Toggle } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useAsync, useDocumentTitle } from '../../hooks/useAsync'
import { invalidate } from '../../lib/cache'
import { friendlyError } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import type { ProgrammeRow } from '../../types'

interface Form {
  id?: string
  name: string
  slug: string
  short_description: string
  description: string
  highlights: string
  fee_mode: 'membership' | 'separate' | 'free'
  fee_amount: string
  duration_days: string
  duration_note: string
  banner_path: string | null
  banner: File | null
  status: 'draft' | 'published' | 'archived'
  registration_open: boolean
  position: number
}

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)

export default function AdminProgrammes() {
  useDocumentTitle('Programme Management')
  const { toast, settings } = useApp()
  const membershipFee = settings?.registration_fee ?? 151
  const list = useAsync(async () => {
    const { data, error } = await supabase.from('programmes').select('*').order('status').order('position').order('created_at')
    if (error) throw error
    return data as ProgrammeRow[]
  }, [])
  const [edit, setEdit] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  function open(p?: ProgrammeRow) {
    setErr('')
    setEdit(
      p
        ? { id: p.id, name: p.name, slug: p.slug, short_description: p.short_description, description: p.description ?? '', highlights: p.highlights.join('\n'), fee_mode: p.fee_mode, fee_amount: p.fee_amount ? String(p.fee_amount) : '', duration_days: p.duration_days ? String(p.duration_days) : '', duration_note: p.duration_note ?? '', banner_path: p.banner_path, banner: null, status: p.status, registration_open: p.registration_open, position: p.position }
        : { name: '', slug: '', short_description: '', description: '', highlights: '', fee_mode: 'membership', fee_amount: '', duration_days: String(settings?.programme_days ?? 180), duration_note: '', banner_path: null, banner: null, status: 'draft', registration_open: true, position: (list.data?.reduce((m, x) => Math.max(m, x.position), 0) ?? 0) + 1 },
    )
  }

  async function save() {
    if (!edit) return
    const slug = edit.slug.trim() || slugify(edit.name)
    if (edit.name.trim().length < 2) return setErr('Enter the programme name.')
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3) return setErr('The web address name may only use lower-case letters, numbers and dashes.')
    if (edit.short_description.trim().length < 10) return setErr('Write a short description (at least 10 characters).')
    const fee = Number(edit.fee_amount)
    if (edit.fee_mode === 'separate' && (!Number.isInteger(fee) || fee < 1 || fee > 100000)) return setErr('Enter the programme fee in whole rupees (1–1,00,000).')
    const highlights = edit.highlights.split('\n').map((h) => h.trim()).filter(Boolean)
    if (highlights.length > 8) return setErr('Use at most 8 highlights.')
    if (edit.banner && (!['image/jpeg', 'image/png', 'image/webp'].includes(edit.banner.type) || edit.banner.size > 2 * 1024 * 1024)) return setErr('Banners must be JPG, PNG or WebP up to 2 MB.')
    setBusy(true)
    setErr('')
    let banner_path = edit.banner_path
    let uploaded: string | null = null
    try {
      if (edit.banner) {
        uploaded = `${slug}/${crypto.randomUUID()}.${edit.banner.name.split('.').pop()!.toLowerCase()}`
        const up = await supabase.storage.from('programme-banners').upload(uploaded, edit.banner, { contentType: edit.banner.type })
        if (up.error) throw up.error
        banner_path = uploaded
      }
      const row = {
        name: edit.name.trim(), slug, short_description: edit.short_description.trim(), description: edit.description.trim() || null, highlights,
        fee_mode: edit.fee_mode, fee_amount: edit.fee_mode === 'separate' ? fee : null,
        duration_days: edit.duration_days ? Number(edit.duration_days) : null, duration_note: edit.duration_note.trim() || null,
        banner_path, status: edit.status, registration_open: edit.registration_open, position: Number(edit.position) || 1,
      }
      const { error } = edit.id ? await supabase.from('programmes').update(row).eq('id', edit.id) : await supabase.from('programmes').insert(row)
      if (error) throw error
      if (edit.banner_path && edit.banner_path !== banner_path) await supabase.storage.from('programme-banners').remove([edit.banner_path])
      invalidate('programmes')
      toast('Programme saved')
      setEdit(null)
      list.reload()
    } catch (e) {
      if (uploaded) await supabase.storage.from('programme-banners').remove([uploaded])
      setErr(/duplicate key/i.test(String((e as Error).message)) ? 'Another programme already uses this web address name.' : friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  async function setStatus(p: ProgrammeRow, status: ProgrammeRow['status'], msg: string) {
    const { error } = await supabase.from('programmes').update({ status }).eq('id', p.id)
    if (error) return toast(friendlyError(error), 'error')
    invalidate('programmes')
    toast(msg)
    list.reload()
  }

  async function toggleRegistration(p: ProgrammeRow) {
    const { error } = await supabase.from('programmes').update({ registration_open: !p.registration_open }).eq('id', p.id)
    if (error) return toast(friendlyError(error), 'error')
    invalidate('programmes')
    toast(p.registration_open ? 'Registration closed' : 'Registration opened')
    list.reload()
  }

  async function remove(p: ProgrammeRow) {
    if (!confirm(`Delete the draft “${p.name}”? This cannot be undone.`)) return
    const { error } = await supabase.from('programmes').delete().eq('id', p.id)
    if (error) return toast(friendlyError(error), 'error')
    if (p.banner_path) await supabase.storage.from('programme-banners').remove([p.banner_path])
    toast('Draft deleted')
    list.reload()
  }

  return (
    <div>
      <PageHeader
        title="Programme Management"
        subtitle="Programmes shown on the public Programme page. Changes appear on the website immediately – no code change or redeploy."
        actions={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => open()}>New programme</Button>}
      />
      <Alert tone="info" className="mb-4">
        <strong>Fees:</strong> “Membership fee” shows the platform's mandatory ₹{membershipFee} registration – the only fee members can pay today.
        A “programme fee” is shown on the website but <strong>no payment is collected for it</strong> until a separate programme payment is approved.
        Guru Dakshina stays a separate, optional donation.
      </Alert>
      {list.loading && !list.data ? (
        <SkeletonCards count={2} />
      ) : !list.data?.length ? (
        <EmptyState icon={<GraduationCap className="size-6" />} title="No programmes yet" action={<Button onClick={() => open()}>Add the first programme</Button>} />
      ) : (
        <Card className="divide-y divide-line">
          {list.data.map((p) => (
            <div key={p.id} data-testid="programme-row" className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{p.name}</p>
                <p className="text-xs text-ink-3">
                  /{p.slug} · {feeLabel({ fee_mode: p.fee_mode, fee: p.fee_mode === 'membership' ? membershipFee : p.fee_amount ?? 0 })}
                  {p.fee_mode === 'separate' ? ' (display only)' : ''}{p.duration_days ? ` · ${p.duration_days} days` : ''}
                </p>
              </div>
              {p.status === 'published' ? <Pill tone="success">Published</Pill> : p.status === 'archived' ? <Pill tone="neutral">Archived</Pill> : <Pill tone="gold">Draft</Pill>}
              {p.status !== 'archived' && (p.registration_open ? <Pill tone="info">Registration open</Pill> : <Pill tone="neutral">Registration closed</Pill>)}
              <div className="flex flex-wrap items-center gap-1">
                {p.status === 'draft' && <Button size="sm" variant="ghost" onClick={() => setStatus(p, 'published', 'Published')}>Publish</Button>}
                {p.status === 'published' && <Button size="sm" variant="ghost" onClick={() => setStatus(p, 'draft', 'Unpublished')}>Unpublish</Button>}
                {p.status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => toggleRegistration(p)}>{p.registration_open ? 'Close registration' : 'Open registration'}</Button>}
                {p.status !== 'archived' ? (
                  <Button size="sm" variant="ghost" aria-label="Archive" onClick={() => confirm(`Archive “${p.name}”? It disappears from the website; its history is kept.`) && setStatus(p, 'archived', 'Archived')}><Archive className="size-4" /></Button>
                ) : (
                  <Button size="sm" variant="ghost" aria-label="Restore as draft" onClick={() => setStatus(p, 'draft', 'Restored as draft')}><ArchiveRestore className="size-4" /></Button>
                )}
                <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => open(p)}><Pencil className="size-4" /></Button>
                {p.status === 'draft' && <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => remove(p)}><Trash2 className="size-4 text-danger" /></Button>}
              </div>
            </div>
          ))}
        </Card>
      )}

      <Modal open={!!edit} onClose={() => !busy && setEdit(null)} title={edit?.id ? 'Edit programme' : 'New programme'} size="lg" footer={<><Button variant="outline" disabled={busy} onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy} onClick={save}>Save programme</Button></>}>
        {edit && (
          <div className="space-y-4">
            {err && <Alert tone="danger">{err}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Programme name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, slug: edit.id ? edit.slug : slugify(e.target.value) })} maxLength={120} />
              <Input label="Web address name" value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} hint="lower-case letters, numbers and dashes" maxLength={60} />
            </div>
            <Textarea label="Short description" value={edit.short_description} onChange={(e) => setEdit({ ...edit, short_description: e.target.value })} rows={2} maxLength={300} />
            <Textarea label="Detailed description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} rows={4} maxLength={4000} />
            <Textarea label="Highlights (one per line, up to 8)" value={edit.highlights} onChange={(e) => setEdit({ ...edit, highlights: e.target.value })} rows={3} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Registration fee"
                value={edit.fee_mode}
                onChange={(e) => setEdit({ ...edit, fee_mode: e.target.value as Form['fee_mode'] })}
                options={[
                  { value: 'membership', label: `Membership fee (₹${membershipFee}, paid at registration)` },
                  { value: 'separate', label: 'Programme fee (display only)' },
                  { value: 'free', label: 'Free' },
                ]}
              />
              {edit.fee_mode === 'separate' && <Input label="Programme fee (₹)" type="number" min={1} max={100000} value={edit.fee_amount} onChange={(e) => setEdit({ ...edit, fee_amount: e.target.value })} hint="Shown publicly; no payment is collected yet" />}
            </div>
            <div className="grid gap-4 sm:grid-cols-[10rem_1fr_8rem]">
              <Input label="Duration (days)" type="number" min={1} max={3650} value={edit.duration_days} onChange={(e) => setEdit({ ...edit, duration_days: e.target.value })} />
              <Input label="Duration note" value={edit.duration_note} onChange={(e) => setEdit({ ...edit, duration_note: e.target.value })} maxLength={200} />
              <Input label="Order" type="number" min={1} value={edit.position} onChange={(e) => setEdit({ ...edit, position: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-ink-2" htmlFor="programme-banner">Banner image (optional, JPG/PNG/WebP up to 2 MB)</label>
              <input id="programme-banner" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEdit({ ...edit, banner: e.target.files?.[0] ?? null })} className="block w-full text-sm text-ink-2 file:mr-3 file:rounded-xl file:border-0 file:bg-maroon-soft file:px-4 file:py-2 file:font-semibold file:text-maroon-ink" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Status" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as Form['status'] })} options={[{ value: 'draft', label: 'Draft (hidden)' }, { value: 'published', label: 'Published' }, { value: 'archived', label: 'Archived' }]} />
              <Toggle checked={edit.registration_open} onChange={(v) => setEdit({ ...edit, registration_open: v })} label="Registration open" description="When closed, the website shows “Registration closed”" />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
