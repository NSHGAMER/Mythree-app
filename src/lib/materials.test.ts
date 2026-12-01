import { describe, expect, it } from 'vitest'
import { checkExternalUrl, checkMaterialFile, embeddableYouTube, fileExtension, fmtBytes, materialPath } from './materials'

describe('chapter material file checks', () => {
  it('accepts the right MIME type, extension and size per type', () => {
    expect(checkMaterialFile('image', { name: 'board.png', type: 'image/png', size: 200_000 })).toBeNull()
    expect(checkMaterialFile('pdf', { name: 'notes.pdf', type: 'application/pdf', size: 3_000_000 })).toBeNull()
    expect(checkMaterialFile('video', { name: 'clip.mp4', type: 'video/mp4', size: 40_000_000 })).toBeNull()
  })
  it('rejects mismatched types, disguised extensions, empty and oversized files', () => {
    expect(checkMaterialFile('image', { name: 'notes.pdf', type: 'application/pdf', size: 1000 })).toMatch(/JPG/)
    expect(checkMaterialFile('pdf', { name: 'virus.exe', type: 'application/pdf', size: 1000 })).toMatch(/PDF/)
    expect(checkMaterialFile('image', { name: 'x.png', type: 'image/png', size: 0 })).toMatch(/empty/)
    expect(checkMaterialFile('image', { name: 'big.jpg', type: 'image/jpeg', size: 6 * 1024 * 1024 })).toMatch(/too large/)
    expect(checkMaterialFile('video', { name: 'long.mp4', type: 'video/mp4', size: 60 * 1024 * 1024 })).toMatch(/too large/)
    expect(checkMaterialFile('url', { name: 'a', type: '', size: 1 })).toMatch(/do not take a file/)
  })
  it('builds storage paths inside the chapter folder with the original extension', () => {
    const p = materialPath('11111111-2222-3333-4444-555555555555', 'Lesson Notes.PDF')
    expect(p).toMatch(/^11111111-2222-3333-4444-555555555555\/[0-9a-f-]{36}\.pdf$/)
    expect(fileExtension('a.b.JPEG')).toBe('jpeg')
  })
  it('validates external links and recognises YouTube', () => {
    expect(checkExternalUrl('https://example.org/lesson')).toBeNull()
    expect(checkExternalUrl('http://example.org')).toMatch(/https/)
    expect(checkExternalUrl('javascript:alert(1)')).toMatch(/https/)
    expect(embeddableYouTube('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(embeddableYouTube('https://example.org/video.mp4')).toBeNull()
  })
  it('formats sizes', () => {
    expect(fmtBytes(512)).toBe('1 KB')
    expect(fmtBytes(5 * 1048576)).toBe('5.0 MB')
    expect(fmtBytes(null)).toBe('')
  })
})
