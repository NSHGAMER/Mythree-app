// Chapter learning materials – shared rules. The database repeats every check (trigger validate_chapter_material),
// so these are for clear, early messages in the browser, not for security.
import { youtubeId } from './video'

export type MaterialType = 'video' | 'image' | 'pdf' | 'url'

export interface ChapterMaterial {
  id: string
  chapter_id?: string
  type: MaterialType
  title: string
  description: string | null
  storage_path: string | null
  external_url: string | null
  mime_type: string | null
  size_bytes: number | null
  position?: number
  status?: 'draft' | 'published'
  is_enabled?: boolean
}

export const MATERIAL_BUCKET = 'chapter-materials'

export const MATERIAL_RULES: Record<Exclude<MaterialType, 'url'>, { mimes: string[]; exts: string[]; maxBytes: number; label: string }> = {
  image: { mimes: ['image/jpeg', 'image/png', 'image/webp'], exts: ['jpg', 'jpeg', 'png', 'webp'], maxBytes: 5 * 1024 * 1024, label: 'JPG, PNG or WebP up to 5 MB' },
  pdf: { mimes: ['application/pdf'], exts: ['pdf'], maxBytes: 20 * 1024 * 1024, label: 'PDF up to 20 MB' },
  video: { mimes: ['video/mp4', 'video/webm'], exts: ['mp4', 'webm'], maxBytes: 50 * 1024 * 1024, label: 'MP4 or WebM up to 50 MB (use a link for longer videos)' },
}

export const TYPE_LABEL: Record<MaterialType, string> = { video: 'Video', image: 'Image', pdf: 'PDF document', url: 'External link' }

export const fileExtension = (name: string) => (name.match(/\.([A-Za-z0-9]+)$/)?.[1] ?? '').toLowerCase()

/** Returns an error message, or null when the file is acceptable for the chosen type. */
export function checkMaterialFile(type: MaterialType, file: { name: string; type: string; size: number }): string | null {
  if (type === 'url') return 'External links do not take a file.'
  const rule = MATERIAL_RULES[type]
  if (!rule.mimes.includes(file.type) || !rule.exts.includes(fileExtension(file.name))) return `Choose a ${rule.label.split(' up to')[0]} file.`
  if (file.size <= 0) return 'The file is empty.'
  if (file.size > rule.maxBytes) return `The file is too large – ${rule.label}.`
  return null
}

/** Object name inside the private bucket: <chapter id>/<random id>.<ext>. */
export const materialPath = (chapterId: string, fileName: string) => `${chapterId}/${crypto.randomUUID()}.${fileExtension(fileName)}`

export function checkExternalUrl(url: string): string | null {
  const u = url.trim()
  if (!/^https:\/\/[^\s]+$/.test(u)) return 'Links must start with https://'
  try {
    new URL(u)
  } catch {
    return 'Enter a valid link.'
  }
  return null
}

/** YouTube links are embedded privacy-friendly; other video links open in a new tab. */
export const embeddableYouTube = (url: string | null) => (url ? youtubeId(url) : null)

export const fmtBytes = (n: number | null | undefined) =>
  !n ? '' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
