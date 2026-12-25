#!/usr/bin/env node
// ---------------------------------------------------------------------------
// FrostDeck CLI entry (bin/frostdeck.mjs)
// ---------------------------------------------------------------------------
// A thin Node wrapper that runs the FrostDeck app headlessly (`--cli`) so the
// command reuses the exact same node registry, schemas, database and workflow
// engine as the desktop app. Built so AI agents can discover node types,
// generate a workflow, validate it, save it, and run it — all over stdio JSON.
//
//   frostdeck nodes --json
//   cat workflow.json | frostdeck create - --json
//   frostdeck run wf_ab12 --json
//
// Requires a built app (`npm run build`) or an installed FrostDeck binary.
// ---------------------------------------------------------------------------

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = join(__dirname, '..')
const builtMain = join(projectRoot, 'out', 'main', 'index.js')

async function resolveElectron() {
  try {
    const mod = await import('electron')
    const p = mod.default
    if (typeof p === 'string' && existsSync(p)) return p
  } catch {
    /* fall through */
  }
  return null
}

async function main() {
  const args = process.argv.slice(2)

  if (!existsSync(builtMain)) {
    process.stderr.write(
      'frostdeck: the app is not built yet.\n' +
        `Run "npm run build" in ${projectRoot} first, then retry.\n`,
    )
    process.exit(1)
  }

  const electronPath = await resolveElectron()
  if (!electronPath) {
    process.stderr.write('frostdeck: could not locate the Electron runtime. Run "npm install" first.\n')
    process.exit(1)
  }

  // Run the built app in CLI mode. No window is created; stdout carries the
  // command's output (machine JSON with --json), stderr carries diagnostics.
  const child = spawn(electronPath, [projectRoot, '--cli', ...args], {
    stdio: 'inherit',
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
    windowsHide: true,
  })

  child.on('exit', (code, signal) => {
    if (signal) { process.kill(process.pid, signal); return }
    process.exit(code ?? 0)
  })
  child.on('error', (err) => {
    process.stderr.write(`frostdeck: failed to start (${err.message})\n`)
    process.exit(1)
  })
}

main()
