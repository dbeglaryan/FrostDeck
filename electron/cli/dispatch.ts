// ---------------------------------------------------------------------------
// FrostDeck CLI — command dispatcher (runs headless in the Electron main proc)
// ---------------------------------------------------------------------------
// A thin, scriptable frontend to the SAME registry, schemas, database and
// workflow engine the GUI uses. Built for AI agents: every command speaks JSON
// with `--json`, so an agent can discover node types, generate a workflow,
// validate it, save it, run it, and read the result — all without the UI.
//
// Invoked from electron/main.ts when the process is started with `--cli`.
// ---------------------------------------------------------------------------

import { app } from 'electron'
import { readFileSync } from 'fs'
import { nodeCatalog, nodeCategories, describeNode, workflowJsonSchema } from './catalog'
import { validateWorkflowDocument } from './validate'
import { buildWorkflow } from './build'
import { parseCliArgs } from './args'
import type { Workflow } from '@shared/workflow.types'

// ---------------------------------------------------------------------------
// I/O helpers
// ---------------------------------------------------------------------------

function write(s: string): void { process.stdout.write(s.endsWith('\n') ? s : s + '\n') }
function emit(json: boolean, data: unknown, human: () => string): void {
  write(json ? JSON.stringify(data, null, 2) : human())
}
function fail(json: boolean, message: string, extra: Record<string, unknown> = {}): number {
  if (json) write(JSON.stringify({ ok: false, error: message, ...extra }, null, 2))
  else process.stderr.write(`frostdeck: ${message}\n`)
  return 1
}

/** Open the database on demand — only commands that read/write workflows call this. */
async function ensureDb(): Promise<void> {
  const { initDatabase } = await import('../db/database')
  initDatabase()
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (c) => (data += c))
    process.stdin.on('end', () => resolve(data))
    process.stdin.on('error', reject)
    process.stdin.resume()
  })
}

/** Resolve document input from --file <path>, a positional path, or stdin (`-`). */
async function readDocument(flags: Record<string, string | boolean>, positional?: string): Promise<string> {
  const file = (flags.file ?? flags.f ?? positional) as string | undefined
  if (!file || file === '-') return readStdin()
  return readFileSync(file, 'utf8')
}

const HELP = `FrostDeck CLI — drive automations from the terminal or an AI agent.

USAGE
  frostdeck <command> [options]

DISCOVERY
  nodes [--category <c>]      List every node type (add --json for machine output)
  nodes <type>                Full detail + config shape for one node type
  categories                  List node categories
  schema                      JSON Schema for a workflow document (for generation)

AUTHORING
  validate [<file>|-]         Validate a workflow JSON (stdin with -). Reports every problem
  create   [<file>|-]         Validate then save a workflow to the app database
  list                        List saved workflows
  show     <id>               Print a saved workflow as JSON
  delete   <id>               Delete a saved workflow

EXECUTION
  run <id> | run --file <f>   Run a workflow headlessly; prints the result

GLOBAL
  --json                      Emit machine-readable JSON (recommended for agents)
  --version, --help

EXAMPLES
  frostdeck nodes --json
  frostdeck nodes http-request --json
  frostdeck schema --json
  cat my-workflow.json | frostdeck validate - --json
  cat my-workflow.json | frostdeck create - --json
  frostdeck run wf_ab12 --json`

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

export async function runCli(rawArgv: string[]): Promise<number> {
  const { command, positionals, flags } = parseCliArgs(rawArgv)
  const json = !!(flags.json || flags.j)

  try {
    switch (command) {
      case 'help':
        write(HELP)
        return 0

      case 'version':
        emit(json, { name: 'frostdeck', version: app.getVersion() }, () => `frostdeck ${app.getVersion()}`)
        return 0

      case 'categories':
        emit(json, nodeCategories(), () => nodeCategories().join('\n'))
        return 0

      case 'nodes': {
        const type = positionals[0]
        if (type) {
          const detail = describeNode(type)
          if (!detail) return fail(json, `unknown node type "${type}"`)
          emit(json, detail, () => {
            const lines = [
              `${detail.type}  (${detail.category})`,
              `  ${detail.description}`,
              detail.hint ? `  hint: ${detail.hint}` : '',
              `  inputs:  ${detail.inputs.join(', ') || '—'}`,
              `  outputs: ${detail.outputs.join(', ') || '—'}`,
            ]
            if (detail.fields?.length) {
              lines.push('  fields:')
              for (const f of detail.fields) {
                lines.push(`    ${f.key}${f.required ? '*' : ''} (${f.type})${f.help ? ' — ' + f.help : ''}`)
              }
            } else {
              lines.push(`  config:  ${JSON.stringify(detail.defaultConfig)}`)
            }
            if (detail.example) lines.push(`  example: ${JSON.stringify(detail.example)}`)
            return lines.filter(Boolean).join('\n')
          })
          return 0
        }
        const cat = (flags.category ?? flags.c) as string | undefined
        const all = nodeCatalog().filter((n) => !cat || n.category === cat)
        emit(json, all, () =>
          all.map((n) => `${n.type.padEnd(28)} ${n.category.padEnd(16)} ${n.description}`).join('\n') +
          `\n\n${all.length} node types` + (cat ? ` in "${cat}"` : ''),
        )
        return 0
      }

      case 'schema':
        emit(json, workflowJsonSchema(), () => JSON.stringify(workflowJsonSchema(), null, 2))
        return 0

      case 'validate': {
        const raw = await readDocument(flags, positionals[0])
        let doc: unknown
        try { doc = JSON.parse(raw) } catch (e) { return fail(json, `invalid JSON: ${e instanceof Error ? e.message : String(e)}`) }
        const result = validateWorkflowDocument(doc)
        emit(json, result, () =>
          (result.ok ? '✓ valid' : '✗ invalid') +
          `  (${result.nodeCount} nodes, ${result.edgeCount} edges)` +
          (result.errors.length ? '\n\nErrors:\n  - ' + result.errors.join('\n  - ') : '') +
          (result.warnings.length ? '\n\nWarnings:\n  - ' + result.warnings.join('\n  - ') : ''),
        )
        return result.ok ? 0 : 1
      }

      case 'list': {
        await ensureDb()
        const { getAllWorkflows } = await import('../db/repositories/workflows.repo')
        const rows = getAllWorkflows().map((w) => ({
          id: w.id, name: w.name, nodes: w.nodes.length, updatedAt: w.updatedAt, runCount: w.runCount,
        }))
        emit(json, rows, () =>
          rows.length
            ? rows.map((r) => `${r.id.padEnd(14)} ${String(r.nodes).padStart(3)} nodes  ${r.name}`).join('\n')
            : 'No workflows saved.',
        )
        return 0
      }

      case 'show': {
        const id = positionals[0]
        if (!id) return fail(json, 'usage: frostdeck show <id>')
        await ensureDb()
        const { getWorkflowById } = await import('../db/repositories/workflows.repo')
        const wf = getWorkflowById(id)
        if (!wf) return fail(json, `workflow "${id}" not found`)
        write(JSON.stringify(wf, null, 2))
        return 0
      }

      case 'delete': {
        const id = positionals[0]
        if (!id) return fail(json, 'usage: frostdeck delete <id>')
        await ensureDb()
        const { getWorkflowById, deleteWorkflow } = await import('../db/repositories/workflows.repo')
        if (!getWorkflowById(id)) return fail(json, `workflow "${id}" not found`)
        deleteWorkflow(id)
        emit(json, { ok: true, id }, () => `Deleted ${id}`)
        return 0
      }

      case 'create': {
        const raw = await readDocument(flags, positionals[0])
        let doc: Record<string, unknown>
        try { doc = JSON.parse(raw) } catch (e) { return fail(json, `invalid JSON: ${e instanceof Error ? e.message : String(e)}`) }
        const check = validateWorkflowDocument(doc)
        if (!check.ok) return fail(json, 'workflow is invalid; fix these first', { errors: check.errors, warnings: check.warnings })
        await ensureDb()
        const { createWorkflow } = await import('../db/repositories/workflows.repo')
        const workflow = buildWorkflow(doc)
        createWorkflow(workflow)
        emit(json, { ok: true, id: workflow.id, name: workflow.name, nodes: workflow.nodes.length }, () => `Created ${workflow.id} ("${workflow.name}")`)
        return 0
      }

      case 'run': {
        const idOrFile = positionals[0]
        await ensureDb()
        const { getWorkflowById } = await import('../db/repositories/workflows.repo')
        let workflow: Workflow | null = null
        if (flags.file || flags.f || (idOrFile === '-')) {
          const raw = await readDocument(flags, idOrFile === '-' ? '-' : undefined)
          let doc: Record<string, unknown>
          try { doc = JSON.parse(raw) } catch (e) { return fail(json, `invalid JSON: ${e instanceof Error ? e.message : String(e)}`) }
          const check = validateWorkflowDocument(doc)
          if (!check.ok) return fail(json, 'workflow is invalid', { errors: check.errors })
          workflow = buildWorkflow(doc, { id: 'wf_cli_run' })
        } else if (idOrFile) {
          workflow = getWorkflowById(idOrFile)
          if (!workflow) return fail(json, `workflow "${idOrFile}" not found`)
        } else {
          return fail(json, 'usage: frostdeck run <id>  |  frostdeck run --file <path>')
        }
        const { WorkflowRunner } = await import('../services/workflow-runner')
        const runner = new WorkflowRunner(null)
        const result = await runner.execute(workflow)
        emit(json, result, () =>
          `${result.status === 'success' ? '✓' : '✗'} ${result.status}` +
          `  (${result.durationMs} ms)` +
          (result.error ? `\n  error: ${result.error}` : '') +
          (result.failedNodeLabel ? `\n  failed at: ${result.failedNodeLabel}` : ''),
        )
        return result.status === 'success' ? 0 : 1
      }

      default:
        return fail(json, `unknown command "${command}". Run \`frostdeck help\`.`)
    }
  } catch (err) {
    return fail(json, err instanceof Error ? err.message : String(err))
  }
}
