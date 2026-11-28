import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const demoAdmin = args.includes('--demo-admin')
if (args.some(arg => arg !== '--demo' && arg !== '--demo-admin') || (demoAdmin && !args.includes('--demo'))) {
  console.error('Usage: npm run setup [-- --demo [--demo-admin]]')
  process.exit(1)
}

if (!existsSync('.env')) {
  const template = readFileSync('.env.example', 'utf8')
  const settings = template.replace(/^PAYLOAD_SECRET=$/m, 'PAYLOAD_SECRET=' + randomBytes(48).toString('base64url'))
  writeFileSync('.env', settings, { flag: 'wx', mode: 0o600 })
  console.log('Created .env with a unique Payload secret.')
}

function run(args) {
  const result = spawnSync(process.execPath, ['--env-file-if-exists=.env', ...args], { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run(['node_modules/payload/bin.js', 'migrate'])
run(['--import', 'tsx', 'scripts/seed.ts', ...args])
console.log(demoAdmin
  ? 'Start the CMS and sign in at /admin.'
  : 'Start the CMS and open /admin to create your first administrator account.')
