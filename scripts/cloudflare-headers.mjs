// Writes dist/_headers for Cloudflare Pages from the "headers" in vercel.json, so both hosts send the same security headers.
//   node scripts/cloudflare-headers.mjs   (runs after `vite build` in build:cloudflare)
import { readFileSync, writeFileSync } from 'node:fs'
const cfg = JSON.parse(readFileSync('vercel.json', 'utf8'))
// vercel "source" patterns used here → Cloudflare Pages path patterns
const toPath = (src) => {
  if (src === '/(.*)') return ['/*']
  const m = src.match(/^\/(\w+)\/\(\.\*\)$/)
  if (m) return [`/${m[1]}/*`]
  const alt = src.match(/^\/\((.+)\)$/)
  if (alt) return alt[1].split('|').map((x) => '/' + x.split(String.fromCharCode(92)).join(''))
  throw new Error(`unsupported header source ${src}`)
}
let out = '# GENERATED from vercel.json by scripts/cloudflare-headers.mjs – edit vercel.json instead.\n'
for (const h of cfg.headers) for (const path of toPath(h.source)) {
  out += `${path}\n${h.headers.map((x) => `  ${x.key}: ${x.value}`).join('\n')}\n`
}
writeFileSync('dist/_headers', out)
console.log('wrote dist/_headers')
