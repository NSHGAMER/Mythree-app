// Refuses a "staging" build that would talk to the production database (e.g. when .env.local holds production values).
import { readdirSync, readFileSync } from 'node:fs'
const STAGING = 'mxxkpcincouaniqryzfy', PRODUCTION = 'yflxqluyvueftocfzqzm'
const files = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n')
// 'demo': a demonstration build (VITE_DEMO_MODE=true) must be connected to staging; other builds are not checked.
const mustBeStaging = process.argv[2] === 'staging' || (process.argv[2] === 'demo' && process.env.VITE_DEMO_MODE === 'true')
if (mustBeStaging && (files.includes(PRODUCTION) || !files.includes(STAGING))) {
  console.error('✗ This build is NOT connected to staging – do not serve it. Check .env.staging (VITE_SUPABASE_URL).')
  process.exit(1)
}
console.log(mustBeStaging ? '✓ build connected to staging' : '– build target not checked (not a demo build)')
