#!/usr/bin/env node
// ---------------------------------------------------------------------------
// FrostDeck MCP server (bin/frostdeck-mcp.mjs)
// ---------------------------------------------------------------------------
// Serves FrostDeck to AI agents as Model Context Protocol tools over stdio, so
// an MCP client (Claude Desktop, Claude Code, any MCP-capable agent) can call
// list_nodes / describe_node / validate_workflow / create_workflow /
// run_workflow / … as native tools.
//
// The MCP JSON-RPC loop runs here in Node (reliable stdio) and bridges each
// tool to the headless app via `frostdeck --cli <command> --json`, reusing the
// exact same registry, schemas, database, and engine as the app. Inline
// workflow documents are passed to the CLI through a temp file (the app's
// main-process stdin is not a reliable channel on all platforms).
//
// Configure a client to launch: `node /path/to/frostdeck/bin/frostdeck-mcp.mjs`
// (requires a built app: `npm run build`).
// ---------------------------------------------------------------------------

import { spawn } from 'node:child_process'
import { existsSync, writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = join(__dirname, '..')
const builtMain = join(projectRoot, 'out', 'main', 'index.js')
const PROTOCOL_VERSION = '2024-11-05'

let electronPath = null
async function resolveElectron() {
  if (electronPath) return electronPath
  try {
    const mod = await import('electron')
    if (typeof mod.default === 'string' && existsSync(mod.default)) electronPath = mod.default
  } catch { /* ignore */ }
  return electronPath
}

// --- Bridge to `frostdeck --cli` -------------------------------------------

/** Run a CLI command and parse its JSON stdout. */
function runCli(args) {
  return new Promise((resolve) => {
    const child = spawn(electronPath, [projectRoot, '--cli', ...args], {
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
      windowsHide: true,
    })
    let out = ''
    child.stdout.on('data', (c) => (out += c))
    child.on('exit', (code) => {
      let data
      try { data = JSON.parse(out) } catch { data = { ok: false, error: 'CLI produced non-JSON output', raw: out.slice(0, 400) } }
      resolve({ code: code ?? 0, data })
    })
    child.on('error', (e) => resolve({ code: 1, data: { ok: false, error: e.message } }))
  })
}

/** Write an object to a temp JSON file, run the CLI on it, then clean up. */
async function runCliWithDoc(argsBefore, doc, argsAfter = []) {
  const dir = mkdtempSync(join(tmpdir(), 'frostdeck-mcp-'))
  const file = join(dir, 'workflow.json')
  writeFileSync(file, JSON.stringify(doc), 'utf8')
  try {
    return await runCli([...argsBefore, file, ...argsAfter])
  } finally {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

// Cache discovery results for the session (the node set doesn't change).
const cache = new Map()
async function cachedCli(key, args) {
  if (cache.has(key)) return cache.get(key)
  const r = await runCli(args)
  if (r.code === 0) cache.set(key, r)
  return r
}

// --- Tools ------------------------------------------------------------------

const obj = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) })

const TOOLS = [
  { name: 'list_nodes', description: 'List every FrostDeck node type (type, category, description, inputs/outputs). Optionally filter by category.',
    inputSchema: obj({ category: { type: 'string', description: 'Optional category filter (e.g. "integrations", "flow-control").' } }),
    run: (a) => (a.category ? runCli(['nodes', '--category', String(a.category), '--json']) : cachedCli('nodes', ['nodes', '--json'])) },
  { name: 'list_categories', description: 'List the node categories.',
    inputSchema: obj({}), run: () => cachedCli('categories', ['categories', '--json']) },
  { name: 'describe_node', description: 'Full detail for one node type: config default, a worked example, per-field metadata (required/type/options/help), the outputs it emits, and handle/loop hints. Read this before generating a node.',
    inputSchema: obj({ type: { type: 'string', description: 'The node type, e.g. "http-request".' } }, ['type']),
    run: (a) => cachedCli('node:' + a.type, ['nodes', String(a.type ?? ''), '--json']) },
  { name: 'workflow_schema', description: 'JSON Schema for a FrostDeck workflow document (the exact shape to generate).',
    inputSchema: obj({}), run: () => cachedCli('schema', ['schema', '--json']) },
  { name: 'validate_workflow', description: 'Validate a workflow document against the engine. Returns every problem at once. Always validate before create_workflow.',
    inputSchema: obj({ workflow: { type: 'object', description: 'The workflow document { name, nodes, edges }.' } }, ['workflow']),
    run: (a) => runCliWithDoc(['validate'], a.workflow, ['--json']) },
  { name: 'create_workflow', description: 'Validate then save a workflow document to the app. Returns the new workflow id.',
    inputSchema: obj({ workflow: { type: 'object', description: 'The workflow document { name, nodes, edges }.' } }, ['workflow']),
    run: (a) => runCliWithDoc(['create'], a.workflow, ['--json']) },
  { name: 'list_workflows', description: 'List saved workflows (id, name, node count, last updated).',
    inputSchema: obj({}), run: () => runCli(['list', '--json']) },
  { name: 'get_workflow', description: 'Get a saved workflow as JSON by id.',
    inputSchema: obj({ id: { type: 'string' } }, ['id']), run: (a) => runCli(['show', String(a.id ?? ''), '--json']) },
  { name: 'run_workflow', description: 'Run a workflow headlessly and return the result (status, per-node outputs, duration). Pass a saved id, or an inline workflow document.',
    inputSchema: obj({ id: { type: 'string', description: 'A saved workflow id.' }, workflow: { type: 'object', description: 'An inline workflow document to run without saving.' } }),
    run: (a) => (a.workflow ? runCliWithDoc(['run', '--file'], a.workflow, ['--json']) : runCli(['run', String(a.id ?? ''), '--json'])) },
  { name: 'delete_workflow', description: 'Delete a saved workflow by id.',
    inputSchema: obj({ id: { type: 'string' } }, ['id']), run: (a) => runCli(['delete', String(a.id ?? ''), '--json']) },
]

// --- JSON-RPC over stdio ----------------------------------------------------

function send(msg) { process.stdout.write(JSON.stringify(msg) + '\n') }
function toolText(data, isError = false) {
  return { content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }], isError }
}

async function handle(msg) {
  const { id, method, params } = msg
  const isRequest = id !== undefined && id !== null
  switch (method) {
    case 'initialize':
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: 'frostdeck', version: readVersion() } } })
    case 'notifications/initialized':
    case 'initialized':
      return
    case 'ping':
      return isRequest && send({ jsonrpc: '2.0', id, result: {} })
    case 'tools/list':
      return send({ jsonrpc: '2.0', id, result: { tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) } })
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params?.name)
      if (!tool) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } })
      try {
        const { code, data } = await tool.run(params?.arguments ?? {})
        const isError = code !== 0 || (data && data.ok === false)
        send({ jsonrpc: '2.0', id, result: toolText(data, isError) })
      } catch (err) {
        send({ jsonrpc: '2.0', id, result: toolText(`Error: ${err?.message ?? err}`, true) })
      }
      return
    }
    default:
      if (isRequest) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
  }
}

function readVersion() {
  try {
    return JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8')).version ?? '0.0.0'
  } catch { return '0.0.0' }
}

async function main() {
  if (!existsSync(builtMain)) {
    process.stderr.write(`frostdeck-mcp: app not built. Run "npm run build" in ${projectRoot} first.\n`)
    process.exit(1)
  }
  if (!(await resolveElectron())) {
    process.stderr.write('frostdeck-mcp: could not locate the Electron runtime. Run "npm install" first.\n')
    process.exit(1)
  }

  let buffer = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => {
    buffer += chunk
    let nl
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line) continue
      let msg
      try { msg = JSON.parse(line) } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue }
      handle(msg).catch((e) => process.stderr.write(`[mcp] handler error: ${e}\n`))
    }
  })
  process.stdin.on('end', () => process.exit(0))
  process.stderr.write('[frostdeck-mcp] ready\n')
}

main()
