// Refuses a "staging" build that would talk to the production database (e.g. when .env.local holds production values).
import { readdirSync, readFileSync } from 'node:fs'
const STAGING = 'mxxkpcincouaniqryzfy', PRODUCTION = 'yflxqluyvueftocfzqzm'
const files = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n')
if (process.argv[2] === 'staging' && (files.includes(PRODUCTION) || !files.includes(STAGING))) {
  console.error('✗ This build is NOT connected to staging – do not serve it. Check .env.staging (VITE_SUPABASE_URL).')
  process.exit(1)
}
console.log('✓ build connected to staging')
