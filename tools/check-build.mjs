// Checks what "npm run build" and "npm run dist" made.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

// 1. The bundler leaves a plain require('../some/module') as it is, so a mistake
//    like that shows up only when somebody uses the feature.
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  )

const missing = []
for (const file of files('out/main').filter((name) => name.endsWith('.js'))) {
  for (const [, wanted] of readFileSync(file, 'utf8').matchAll(/require\(["'](\.\.?\/[^"']+)["']\)/g)) {
    const path = resolve(dirname(file), wanted)
    if (![path, `${path}.js`, join(path, 'index.js')].some((name) => existsSync(name))) missing.push(`${file}: ${wanted}`)
  }
}
if (missing.length > 0) {
  console.error(`Not in the build:\n${missing.join('\n')}`)
  process.exit(1)
}
console.log('Every file the main process asks for is in the build.')

// 2. The packed program starts, opens its database and runs a workflow.
const program = resolve('dist/win-unpacked/FrostDeck.exe')
if (!existsSync(program)) {
  console.log('There is no packed program in dist, so only the build was checked.')
  process.exit(0)
}
const folder = mkdtempSync(join(tmpdir(), 'frostdeck-check-'))
const run = (...args) => {
  const { stdout, stderr, error } = spawnSync(program, [`--user-data-dir=${folder}`, '--cli', ...args, '--json'], {
    encoding: 'utf8',
    timeout: 60_000,
  })
  try {
    return JSON.parse(stdout)
  } catch {
    console.error(`"${args.join(' ')}" gave no answer. ${error?.message ?? ''}\n${stderr}`)
    process.exit(1)
  }
}
try {
  const workflows = run('list')
  const result = run('run', '--file', resolve('tools/check-build.workflow.json'))
  if (result.status !== 'success' || result.outputs?.loud !== 'FROSTDECK') {
    console.error('The packed program did not run the test workflow:', result)
    process.exit(1)
  }
  console.log(`The packed program starts, opens its database (${JSON.stringify(workflows)}) and runs a workflow.`)
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
