import { ExternalLink, FileText, Film, Image as ImageIcon, Library, Link2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAsync } from '../hooks/useAsync'
import { api } from '../lib/api'
import { friendlyError } from '../lib/errors'
import { signedUrl } from '../lib/exam'
import { embeddableYouTube, fmtBytes, MATERIAL_BUCKET, TYPE_LABEL, type ChapterMaterial, type MaterialType } from '../lib/materials'
import { Button, Pill } from './ui'

const ICONS: Record<MaterialType, typeof Film> = { video: Film, image: ImageIcon, pdf: FileText, url: Link2 }

/** Private files are shown through short-lived signed links (the storage policy re-checks the member's access). */
function useSigned(path: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    if (path) signedUrl(MATERIAL_BUCKET, path, 3600).then((u) => alive && setUrl(u)).catch((e) => alive && setError(friendlyError(e)))
    return () => {
      alive = false
    }
  }, [path])
  return { url, error }
}

function Material({ m }: { m: ChapterMaterial }) {
  const Icon = ICONS[m.type]
  const yt = m.type === 'video' ? embeddableYouTube(m.external_url) : null
  const needsInline = !!m.storage_path && (m.type === 'image' || m.type === 'video')
  const signed = useSigned(needsInline ? m.storage_path : null)
  const [opening, setOpening] = useState(false)

  async function openPdf() {
    setOpening(true)
    try {
      window.open(await signedUrl(MATERIAL_BUCKET, m.storage_path!, 600), '_blank', 'noopener')
    } finally {
      setOpening(false)
    }
  }

  return (
    <li className="rounded-2xl border border-line p-4" data-testid="chapter-material">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-maroon-soft text-maroon-ink"><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink">{m.title}</p>
            <Pill tone="neutral">{TYPE_LABEL[m.type]}</Pill>
            {m.size_bytes ? <span className="text-xs text-ink-3">{fmtBytes(m.size_bytes)}</span> : null}
          </div>
          {m.description && <p className="mt-1 text-sm text-ink-2">{m.description}</p>}
        </div>
      </div>
      <div className="mt-3">
        {yt ? (
          <div className="aspect-video overflow-hidden rounded-xl bg-black">
            <iframe className="size-full" src={`https://www.youtube-nocookie.com/embed/${yt}?rel=0`} title={m.title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        ) : m.type === 'video' && m.storage_path ? (
          signed.url ? <video className="w-full rounded-xl bg-black" src={signed.url} controls preload="metadata" controlsList="nodownload" /> : <p className="text-sm text-ink-3">{signed.error || 'Loading video…'}</p>
        ) : m.type === 'image' ? (
          signed.url ? <img className="max-h-[28rem] w-full rounded-xl object-contain bg-surface-2" src={signed.url} alt={m.title} loading="lazy" /> : <p className="text-sm text-ink-3">{signed.error || 'Loading image…'}</p>
        ) : m.type === 'pdf' ? (
          <Button size="sm" variant="outline" loading={opening} icon={<FileText className="size-4" />} onClick={openPdf}>Open PDF</Button>
        ) : m.external_url ? (
          <a href={m.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-maroon-ink hover:underline">
            Open {m.type === 'video' ? 'video' : 'link'} <ExternalLink className="size-4" />
          </a>
        ) : null}
      </div>
    </li>
  )
}

/** "Chapter Learning Materials" – shown on the chapter page before the test. Renders nothing when there are none. */
export function ChapterMaterials({ chapterId }: { chapterId: string }) {
  const { data, error } = useAsync(() => api.chapterMaterials(chapterId), [chapterId])
  if (error || !data?.length) return null
  return (
    <section aria-labelledby="chapter-materials-heading">
      <h2 id="chapter-materials-heading" className="mb-3 flex items-center gap-2 text-lg text-ink"><Library className="size-5 text-maroon" /> Chapter Learning Materials</h2>
      <ul className="space-y-3">
        {data.map((m) => <Material key={m.id} m={m} />)}
      </ul>
    </section>
  )
}
