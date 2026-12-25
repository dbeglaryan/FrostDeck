// ---------------------------------------------------------------------------
// FrostDeck  -  Developer Tool Nodes Executor
// ---------------------------------------------------------------------------
// 7 nodes: run-npm, run-docker-compose, git-status, env-get, env-set,
//          kill-port, wait-for-port
// ---------------------------------------------------------------------------

import * as net from 'net'
import { promises as fs } from 'fs'
import * as path from 'path'
import { spawn, execFile } from 'child_process'
import { promisify } from 'util'
import { assertSafeWorkflowPath } from '../workflow-execution-guards'
import { expandPath } from '../path-templates'
import { shellMeta, withMeta } from '../../utils/executor-meta'

const execFileAsync = promisify(execFile)

export interface WorkflowExecutorResult {
  output: unknown
  activeHandle?: string
}

function createResult(output: unknown, activeHandle?: string): WorkflowExecutorResult {
  return { output, activeHandle }
}

function resolveCwd(input: unknown): string {
  const raw = String(input ?? '').trim()
  if (!raw) return process.cwd()
  return assertSafeWorkflowPath(expandPath(raw), 'Working directory')
}

async function fileExists(p: string): Promise<boolean> {
  try { await fs.access(p); return true } catch { return false }
}

function spawnCollect(
  cmd: string,
  args: string[],
  opts: { cwd: string; env?: NodeJS.ProcessEnv; timeoutMs?: number; shell?: boolean } = { cwd: process.cwd() },
): Promise<{ stdout: string; stderr: string; exitCode: number; durationMs: number }> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const proc = spawn(cmd, args, {
      cwd: opts.cwd,
      env: { ...process.env, ...(opts.env ?? {}) },
      shell: opts.shell ?? (process.platform === 'win32'),
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    let killed = false
    const timer = opts.timeoutMs ? setTimeout(() => {
      killed = true
      try { proc.kill() } catch { /* ignore */ }
    }, opts.timeoutMs) : null
    proc.stdout?.on('data', (d) => { stdout += d.toString() })
    proc.stderr?.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (timer) clearTimeout(timer)
      if (killed) return reject(new Error(`Timed out after ${opts.timeoutMs}ms`))
      resolve({ stdout, stderr, exitCode: code ?? 0, durationMs: Date.now() - started })
    })
    proc.on('error', (err) => {
      if (timer) clearTimeout(timer)
      reject(err)
    })
  })
}

// ---------------------------------------------------------------------------
// run-npm — auto-detect package manager (npm/yarn/pnpm/bun)
// ---------------------------------------------------------------------------

async function detectPackageManager(cwd: string): Promise<'npm' | 'yarn' | 'pnpm' | 'bun'> {
  if (await fileExists(path.join(cwd, 'bun.lockb'))) return 'bun'
  if (await fileExists(path.join(cwd, 'pnpm-lock.yaml'))) return 'pnpm'
  if (await fileExists(path.join(cwd, 'yarn.lock'))) return 'yarn'
  return 'npm'
}

export async function executeRunNpm(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const cwd = resolveCwd(config.cwd)
  const command = String(config.command ?? 'install').trim()
  if (!command) throw new Error('run-npm: command is required')
  const scriptName = String(config.script ?? '').trim()
  const pmOption = String(config.packageManager ?? 'auto').toLowerCase()
  const pm = pmOption === 'auto'
    ? await detectPackageManager(cwd)
    : (['npm', 'yarn', 'pnpm', 'bun'].includes(pmOption) ? (pmOption as 'npm' | 'yarn' | 'pnpm' | 'bun') : 'npm')
  const timeoutMs = Math.max(0, Number(config.timeout ?? 0)) || undefined

  // Build the args:
  //   run-npm install             → `<pm> install`
  //   run-npm run <script>        → `<pm> run <script>`
  //   run-npm test / build        → `<pm> run test`
  const args: string[] = []
  const looksLikeScript = command === 'run' || command === 'start' || command === 'test' || command === 'build' || command === 'dev' || scriptName
  if (looksLikeScript) {
    if (pm === 'yarn' || pm === 'bun') {
      // yarn test / yarn build run scripts directly
      args.push(scriptName || command)
    } else {
      args.push('run', scriptName || command)
    }
  } else {
    args.push(command)
  }
  const startedAt = Date.now()
  const { stdout, stderr, exitCode, durationMs } = await spawnCollect(pm, args, { cwd, timeoutMs })
  if (exitCode !== 0) {
    throw new Error(`${pm} ${args.join(' ')} exited ${exitCode}\n${stderr || stdout}`)
  }
  const fullCommand = `${pm} ${args.join(' ')}`
  return createResult({
    ...shellMeta('run-npm', exitCode, stdout, stderr, fullCommand, { startedAt }),
    // Legacy fields retained for back-compat with workflows referencing {{node.stdout}} etc.
    packageManager: pm,
    command: fullCommand,
    cwd,
    stdout,
    stderr,
    exitCode,
    durationMs,
  })
}

// ---------------------------------------------------------------------------
// run-docker-compose — docker compose up/down/restart/logs/ps
// ---------------------------------------------------------------------------

export async function executeRunDockerCompose(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const cwd = resolveCwd(config.cwd)
  const action = String(config.action ?? 'up').toLowerCase()
  const detached = config.detached !== false
  const build = config.build === true
  const services = Array.isArray(config.services) ? (config.services as unknown[]).map(String) : []
  const timeoutMs = Math.max(0, Number(config.timeout ?? 0)) || undefined

  if (!['up', 'down', 'restart', 'logs', 'ps', 'build', 'pull', 'stop', 'start'].includes(action)) {
    throw new Error(`run-docker-compose: unknown action "${action}"`)
  }

  const args: string[] = ['compose', action]
  if (action === 'up') {
    if (detached) args.push('-d')
    if (build) args.push('--build')
  }
  if (action === 'logs') args.push('--tail=200')
  if (services.length > 0) args.push(...services)

  const startedAt = Date.now()
  const { stdout, stderr, exitCode, durationMs } = await spawnCollect('docker', args, { cwd, timeoutMs })
  if (exitCode !== 0 && action !== 'logs' && action !== 'ps') {
    throw new Error(`docker compose ${action} exited ${exitCode}\n${stderr || stdout}`)
  }
  const fullCommand = `docker ${args.join(' ')}`
  return createResult({
    ...shellMeta('run-docker-compose', exitCode, stdout, stderr, fullCommand, { startedAt }),
    // Legacy fields retained for back-compat.
    action,
    cwd,
    stdout,
    stderr,
    exitCode,
    durationMs,
    services: services.length > 0 ? services : undefined,
  })
}

// ---------------------------------------------------------------------------
// git-status — parsed `git status --porcelain=v2 --branch`
// ---------------------------------------------------------------------------

interface GitStatusResult {
  cwd: string
  branch: string
  upstream: string
  ahead: number
  behind: number
  staged: string[]
  modified: string[]
  untracked: string[]
  conflicts: string[]
  clean: boolean
}

export async function executeGitStatus(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const cwd = resolveCwd(config.cwd)
  const startedAt = Date.now()
  const { stdout, stderr } = await execFileAsync('git', ['status', '--porcelain=v2', '--branch'], { cwd })
  const res: GitStatusResult = {
    cwd,
    branch: '',
    upstream: '',
    ahead: 0,
    behind: 0,
    staged: [],
    modified: [],
    untracked: [],
    conflicts: [],
    clean: true,
  }
  for (const line of stdout.split(/\r?\n/)) {
    if (line.startsWith('# branch.head ')) res.branch = line.slice('# branch.head '.length).trim()
    else if (line.startsWith('# branch.upstream ')) res.upstream = line.slice('# branch.upstream '.length).trim()
    else if (line.startsWith('# branch.ab ')) {
      const m = line.match(/\+(\d+)\s-(\d+)/)
      if (m) { res.ahead = Number(m[1]); res.behind = Number(m[2]) }
    } else if (line.startsWith('1 ') || line.startsWith('2 ')) {
      // Changed tracked entry: `1 XY N... <path>`
      // XY is two status chars, e.g. 'M.' staged-modified-and-no-worktree-change
      const parts = line.split(' ')
      const xy = parts[1] ?? ''
      const fileField = parts.slice(8).join(' ')
      const filePath = line.startsWith('2 ')
        ? (fileField.split('\t')[0] ?? '')
        : fileField
      if (xy[0] !== '.') res.staged.push(filePath)
      if (xy[1] !== '.') res.modified.push(filePath)
      res.clean = false
    } else if (line.startsWith('u ')) {
      // Unmerged (conflict)
      const parts = line.split(' ')
      const filePath = parts.slice(10).join(' ')
      res.conflicts.push(filePath)
      res.clean = false
    } else if (line.startsWith('? ')) {
      res.untracked.push(line.slice(2))
      res.clean = false
    }
  }
  return createResult({
    ...shellMeta('git-status', 0, typeof stdout === 'string' ? stdout : String(stdout ?? ''), typeof stderr === 'string' ? stderr : String(stderr ?? ''), 'git status --porcelain=v2 --branch', {
      startedAt,
    }),
    ...res,
  })
}

// ---------------------------------------------------------------------------
// env-get — read a process env variable (or user/system on Windows)
// ---------------------------------------------------------------------------

export async function executeEnvGet(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const name = String(config.name ?? '').trim()
  const scope = String(config.scope ?? 'process').toLowerCase()
  if (!name) throw new Error('env-get: name is required')

  if (scope === 'process') {
    return createResult({ name, scope, value: process.env[name] ?? '' })
  }

  if (process.platform === 'win32' && (scope === 'user' || scope === 'system')) {
    const key = scope === 'user' ? 'HKEY_CURRENT_USER\\Environment' : 'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'
    try {
      const { stdout } = await execFileAsync('reg', ['query', key, '/v', name])
      // Parse output: "    NAME    REG_SZ    value"
      const match = stdout.match(new RegExp(`\\s+${name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}\\s+REG_\\w+\\s+(.+)`, 'i'))
      return createResult({ name, scope, value: match ? match[1].trim() : '' })
    } catch {
      return createResult({ name, scope, value: '' })
    }
  }

  // POSIX user/system scopes aren't well-defined — fall back to process
  return createResult({ name, scope: 'process', value: process.env[name] ?? '', note: 'User/system scopes are Windows-only' })
}

// ---------------------------------------------------------------------------
// env-set — set an env variable for current process (or user on Windows)
// ---------------------------------------------------------------------------

export async function executeEnvSet(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const name = String(config.name ?? '').trim()
  const value = String(config.value ?? '')
  const scope = String(config.scope ?? 'process').toLowerCase()
  if (!name) throw new Error('env-set: name is required')
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error('env-set: invalid env variable name')
  }

  const previous = process.env[name] ?? ''

  if (scope === 'process') {
    process.env[name] = value
    return createResult({ name, scope, value, previous })
  }

  if (process.platform === 'win32' && scope === 'user') {
    // Use setx for user-scope persistence (takes effect in new processes)
    await execFileAsync('setx', [name, value])
    process.env[name] = value
    return createResult({ name, scope: 'user', value, previous, note: 'Takes effect in new processes' })
  }

  // System scope and POSIX persistence aren't supported here — set in-process.
  process.env[name] = value
  return createResult({ name, scope: 'process', value, previous, note: 'Persistent scope not supported here' })
}

// ---------------------------------------------------------------------------
// kill-port — find + kill process bound to a TCP port
// ---------------------------------------------------------------------------

interface PortProcess {
  pid: number
  name?: string
}

async function findProcessesOnPort(port: number): Promise<PortProcess[]> {
  if (process.platform === 'win32') {
    try {
      const { stdout } = await execFileAsync('netstat', ['-ano', '-p', 'tcp'])
      const pids = new Set<number>()
      for (const line of stdout.split(/\r?\n/)) {
        const m = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+(LISTENING|ESTABLISHED)\s+(\d+)/)
        if (m && Number(m[1]) === port) pids.add(Number(m[3]))
      }
      return [...pids].map((pid) => ({ pid }))
    } catch { return [] }
  }
  // POSIX
  try {
    const { stdout } = await execFileAsync('lsof', ['-i', `:${port}`, '-sTCP:LISTEN', '-nP'])
    const pids = new Set<number>()
    for (const line of stdout.split(/\r?\n/).slice(1)) {
      const parts = line.split(/\s+/)
      if (parts.length >= 2) {
        const pid = Number(parts[1])
        if (Number.isFinite(pid)) pids.add(pid)
      }
    }
    return [...pids].map((pid) => ({ pid }))
  } catch { return [] }
}

async function killPid(pid: number, force: boolean): Promise<void> {
  if (process.platform === 'win32') {
    const args = force ? ['/F', '/PID', String(pid)] : ['/PID', String(pid)]
    await execFileAsync('taskkill', args)
  } else {
    process.kill(pid, force ? 'SIGKILL' : 'SIGTERM')
  }
}

export async function executeKillPort(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const port = Math.max(1, Math.min(65535, Math.round(Number(config.port ?? 0))))
  const force = config.force !== false
  if (!port) throw new Error('kill-port: port is required')
  const startedAt = Date.now()
  const procs = await findProcessesOnPort(port)
  const killed: PortProcess[] = []
  const failed: { pid: number; error: string }[] = []
  for (const p of procs) {
    try {
      await killPid(p.pid, force)
      killed.push(p)
    } catch (err) {
      failed.push({ pid: p.pid, error: err instanceof Error ? err.message : String(err) })
    }
  }
  const command = force
    ? `kill-port --port ${port} --force`
    : `kill-port --port ${port}`
  const stdout = killed.map((p) => `killed pid ${p.pid}`).join('\n')
  const stderr = failed.map((f) => `pid ${f.pid}: ${f.error}`).join('\n')
  return createResult({
    ...shellMeta('kill-port', failed.length > 0 && killed.length === 0 ? 1 : 0, stdout, stderr, command, {
      startedAt,
    }),
    port,
    killed,
    failed,
    count: killed.length,
  })
}

// ---------------------------------------------------------------------------
// wait-for-port — TCP probe loop
// ---------------------------------------------------------------------------

function tryConnect(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    const done = (ok: boolean) => {
      try { socket.destroy() } catch { /* ignore */ }
      resolve(ok)
    }
    socket.setTimeout(timeoutMs, () => done(false))
    socket.once('error', () => done(false))
    socket.once('connect', () => done(true))
    socket.connect(port, host)
  })
}

export async function executeWaitForPort(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const port = Math.max(1, Math.min(65535, Math.round(Number(config.port ?? 0))))
  const host = String(config.host ?? '127.0.0.1').trim() || '127.0.0.1'
  const timeout = Math.max(100, Math.min(600000, Number(config.timeout ?? 60000)))
  const pollInterval = Math.max(50, Math.min(5000, Number(config.pollInterval ?? 500)))
  if (!port) throw new Error('wait-for-port: port is required')
  const wrapped = await withMeta('wait-for-port', async () => {
    const started = Date.now()
    const deadline = started + timeout
    while (Date.now() < deadline) {
      const ok = await tryConnect(host, port, Math.min(1000, pollInterval))
      if (ok) {
        return { host, port, ready: true, readyInMs: Date.now() - started }
      }
      await new Promise((r) => setTimeout(r, pollInterval))
    }
    throw new Error(`wait-for-port: ${host}:${port} did not open within ${timeout}ms`)
  })
  return createResult(wrapped)
}
