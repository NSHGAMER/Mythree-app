import { ArrowDown, ArrowUp, ExternalLink, FileText, Film, Image as ImageIcon, Library, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert, Button, Card, EmptyState, Input, Modal, PageHeader, Pill, Select, SkeletonCards, Textarea, Toggle } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useAsync, useDocumentTitle } from '../../hooks/useAsync'
import { friendlyError } from '../../lib/errors'
import { signedUrl } from '../../lib/exam'
import { checkExternalUrl, checkMaterialFile, fmtBytes, MATERIAL_BUCKET, MATERIAL_RULES, materialPath, TYPE_LABEL, type ChapterMaterial, type MaterialType } from '../../lib/materials'
import { supabase } from '../../lib/supabase'

interface Form {
  id?: string
  type: MaterialType
  title: string
  description: string
  external_url: string
  storage_path: string | null
  position: number
  status: 'draft' | 'published'
  is_enabled: boolean
  file: File | null
}

const ICONS: Record<MaterialType, typeof Film> = { video: Film, image: ImageIcon, pdf: FileText, url: Link2 }

/** Uploads straight to the private bucket with progress (admins only – enforced by the storage policy). */
function uploadFile(path: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    supabase.auth.getSession().then(({ data }) => {
      const token = data.session?.access_token
      if (!token) return reject(new Error('NOT_AUTHENTICATED'))
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${MATERIAL_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`)
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string)
      xhr.setRequestHeader('Content-Type', file.type)
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? 'The file is too large for storage.' : `Upload failed (${xhr.status}).`)))
      xhr.onerror = () => reject(new Error('NetworkError: upload interrupted'))
      xhr.send(file)
    })
  })
}

export default function AdminMaterials() {
  useDocumentTitle('Learning materials')
  const { toast } = useApp()
  const chapters = useAsync(async () => {
    const { data, error } = await supabase.from('chapters').select('id, position, title, is_published').order('position')
    if (error) throw error
    return data as { id: string; position: number; title: string; is_published: boolean }[]
  }, [])
  const [chapterId, setChapterId] = useState('')
  useEffect(() => {
    if (!chapterId && chapters.data?.length) setChapterId(chapters.data[0].id)
  }, [chapters.data, chapterId])
  const list = useAsync(async () => {
    if (!chapterId) return [] as ChapterMaterial[]
    const { data, error } = await supabase.from('chapter_materials').select('*').eq('chapter_id', chapterId).order('position').order('created_at')
    if (error) throw error
    return data as ChapterMaterial[]
  }, [chapterId])
  const [edit, setEdit] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [err, setErr] = useState('')

  function open(m?: ChapterMaterial) {
    setErr('')
    setProgress(null)
    setEdit(
      m
        ? { id: m.id, type: m.type, title: m.title, description: m.description ?? '', external_url: m.external_url ?? '', storage_path: m.storage_path, position: m.position ?? 1, status: m.status ?? 'draft', is_enabled: m.is_enabled ?? true, file: null }
        : { type: 'pdf', title: '', description: '', external_url: '', storage_path: null, position: (list.data?.reduce((mx, x) => Math.max(mx, x.position ?? 0), 0) ?? 0) + 1, status: 'draft', is_enabled: true, file: null },
    )
  }

  const usesFile = (f: Form) => f.type === 'image' || f.type === 'pdf' || (f.type === 'video' && !f.external_url.trim())

  async function save(publish?: boolean) {
    if (!edit || !chapterId) return
    const status = publish === undefined ? edit.status : publish ? 'published' : 'draft'
    if (edit.title.trim().length < 2) return setErr('Enter a title.')
    let storage_path = edit.storage_path
    let external_url: string | null = null
    if (edit.type === 'url' || (edit.type === 'video' && edit.external_url.trim())) {
      const e = checkExternalUrl(edit.external_url)
      if (e) return setErr(e)
      external_url = edit.external_url.trim()
      storage_path = null
    } else if (edit.file) {
      const e = checkMaterialFile(edit.type, edit.file)
      if (e) return setErr(e)
    } else if (!storage_path) {
      return setErr(`Choose a file (${MATERIAL_RULES[edit.type as Exclude<MaterialType, 'url'>].label}).`)
    }
    setBusy(true)
    setErr('')
    const oldPath = edit.storage_path
    let uploaded: string | null = null
    try {
      if (edit.file && usesFile(edit)) {
        uploaded = materialPath(chapterId, edit.file.name)
        setProgress(0)
        await uploadFile(uploaded, edit.file, setProgress)
        storage_path = uploaded
      }
      const row = {
        chapter_id: chapterId, type: edit.type, title: edit.title.trim(), description: edit.description.trim() || null,
        storage_path, external_url, position: Number(edit.position) || 1, status, is_enabled: edit.is_enabled,
      }
      const { error } = edit.id ? await supabase.from('chapter_materials').update(row).eq('id', edit.id) : await supabase.from('chapter_materials').insert(row)
      if (error) throw error
      // replaced or switched to a link → remove the old file
      if (oldPath && oldPath !== storage_path) await supabase.storage.from(MATERIAL_BUCKET).remove([oldPath])
      toast(status === 'published' ? 'Material published' : 'Material saved as draft')
      setEdit(null)
      list.reload()
    } catch (e) {
      if (uploaded) await supabase.storage.from(MATERIAL_BUCKET).remove([uploaded]) // never leave orphaned uploads
      setErr(friendlyError(e))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  async function remove(m: ChapterMaterial) {
    if (!confirm(`Delete “${m.title}”? Members will no longer see it. This cannot be undone.`)) return
    const { error } = await supabase.from('chapter_materials').delete().eq('id', m.id)
    if (error) return toast(friendlyError(error), 'error')
    if (m.storage_path) await supabase.storage.from(MATERIAL_BUCKET).remove([m.storage_path])
    toast('Material deleted')
    list.reload()
  }

  async function patch(m: ChapterMaterial, changes: Partial<ChapterMaterial>, msg: string) {
    const { error } = await supabase.from('chapter_materials').update(changes).eq('id', m.id)
    if (error) return toast(friendlyError(error), 'error')
    toast(msg)
    list.reload()
  }

  async function move(index: number, dir: -1 | 1) {
    const items = [...(list.data ?? [])]
    const j = index + dir
    if (j < 0 || j >= items.length) return
    ;[items[index], items[j]] = [items[j], items[index]]
    const { error } = await supabase.rpc('admin_reorder_materials', { p_chapter: chapterId, p_ids: items.map((x) => x.id) })
    if (error) return toast(friendlyError(error), 'error')
    list.reload()
  }

  async function preview(m: ChapterMaterial) {
    try {
      window.open(m.storage_path ? await signedUrl(MATERIAL_BUCKET, m.storage_path, 600) : m.external_url!, '_blank', 'noopener')
    } catch (e) {
      toast(friendlyError(e), 'error')
    }
  }

  const chapterOptions = (chapters.data ?? []).map((c) => ({ value: c.id, label: `Chapter ${c.position}: ${c.title}${c.is_published ? '' : ' (unpublished)'}` }))

  return (
    <div>
      <PageHeader
        title="Learning materials"
        subtitle="Videos, images, PDFs and links for each chapter. Members see only published, enabled materials – before they take the chapter test."
        actions={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => open()} disabled={!chapterId}>Add material</Button>}
      />
      <Card className="mb-4 space-y-3 p-4">
        <Select label="Chapter" value={chapterId} onChange={(e) => setChapterId(e.target.value)} options={chapterOptions} />
        <p className="text-xs text-ink-3">
          Files are private and opened by members through short-lived links. Free storage is 1 GB in total, so prefer an <strong>unlisted YouTube link</strong> for
          videos; uploads are limited to images 5 MB, PDFs 20 MB, videos 50 MB.
        </p>
      </Card>
      {(list.loading && !list.data) || chapters.loading ? (
        <SkeletonCards count={3} />
      ) : !list.data?.length ? (
        <EmptyState icon={<Library className="size-6" />} title="No materials for this chapter" action={<Button onClick={() => open()}>Add the first material</Button>} />
      ) : (
        <Card className="divide-y divide-line">
          {list.data.map((m, i) => {
            const Icon = ICONS[m.type]
            return (
              <div key={m.id} data-testid="material-row" className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-maroon-soft text-maroon-ink"><Icon className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{m.title}</p>
                  <p className="text-xs text-ink-3">{TYPE_LABEL[m.type]}{m.size_bytes ? ` · ${fmtBytes(m.size_bytes)}` : ''}{m.external_url ? ' · link' : ''}</p>
                </div>
                {m.status === 'published' ? <Pill tone="success">Published</Pill> : <Pill tone="neutral">Draft</Pill>}
                {!m.is_enabled && <Pill tone="danger">Disabled</Pill>}
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label="Move down" disabled={i === list.data!.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label="Open" onClick={() => preview(m)}><ExternalLink className="size-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => patch(m, { status: m.status === 'published' ? 'draft' : 'published' }, m.status === 'published' ? 'Moved to draft' : 'Published')}>{m.status === 'published' ? 'Unpublish' : 'Publish'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => patch(m, { is_enabled: !m.is_enabled }, m.is_enabled ? 'Disabled' : 'Enabled')}>{m.is_enabled ? 'Disable' : 'Enable'}</Button>
                  <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => open(m)}><Pencil className="size-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => remove(m)}><Trash2 className="size-4 text-danger" /></Button>
                </div>
              </div>
            )
          })}
        </Card>
      )}

      <Modal
        open={!!edit}
        onClose={() => !busy && setEdit(null)}
        title={edit?.id ? 'Edit material' : 'Add material'}
        size="lg"
        footer={<><Button variant="outline" disabled={busy} onClick={() => setEdit(null)}>Cancel</Button><Button variant="outline" loading={busy} onClick={() => save(false)}>Save as draft</Button><Button loading={busy} onClick={() => save(true)}>Publish</Button></>}
      >
        {edit && (
          <div className="space-y-4">
            {err && <Alert tone="danger">{err}</Alert>}
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <Select label="Type" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as MaterialType, file: null })} options={(['video', 'image', 'pdf', 'url'] as MaterialType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
              <Input label="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} maxLength={160} />
            </div>
            <Textarea label="Short description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} rows={3} maxLength={1000} />
            {(edit.type === 'url' || edit.type === 'video') && (
              <Input
                label={edit.type === 'video' ? 'Video link (recommended – e.g. unlisted YouTube)' : 'Link (https://)'}
                value={edit.external_url}
                onChange={(e) => setEdit({ ...edit, external_url: e.target.value })}
                hint={edit.type === 'video' ? 'Leave empty to upload a small video file instead.' : undefined}
              />
            )}
            {edit.type !== 'url' && (edit.type !== 'video' || !edit.external_url.trim()) && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-ink-2" htmlFor="material-file">File ({MATERIAL_RULES[edit.type].label})</label>
                <input
                  id="material-file"
                  type="file"
                  accept={MATERIAL_RULES[edit.type].mimes.join(',')}
                  onChange={(e) => setEdit({ ...edit, file: e.target.files?.[0] ?? null })}
                  className="block w-full text-sm text-ink-2 file:mr-3 file:rounded-xl file:border-0 file:bg-maroon-soft file:px-4 file:py-2 file:font-semibold file:text-maroon-ink"
                />
                {edit.storage_path && !edit.file && <p className="mt-1 text-xs text-ink-3">A file is already attached. Choose a new one only to replace it.</p>}
                {progress !== null && (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full bg-maroon transition-all" style={{ width: `${progress}%` }} />
                  </div>
                )}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
              <Input label="Display order" type="number" min={1} value={edit.position} onChange={(e) => setEdit({ ...edit, position: Number(e.target.value) })} />
              <Toggle checked={edit.is_enabled} onChange={(v) => setEdit({ ...edit, is_enabled: v })} label="Enabled" description="Disabled materials are hidden from members even when published" />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
