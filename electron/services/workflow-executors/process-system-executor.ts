import { spawn } from 'child_process'
import { statfs } from 'fs/promises'
import * as os from 'os'
import { psEscapeWildcards, psQuote } from '../../utils/powershell'
import { shellMeta } from '../../utils/executor-meta'
import type { WorkflowExecutorResult } from './types'

const DEFAULT_NODE_TIMEOUT_MS = 30_000

function createResult(output: unknown): WorkflowExecutorResult {
  return { output, activeHandle: undefined }
}

function runPowerShell(
  command: string,
  label: string,
  timeout = DEFAULT_NODE_TIMEOUT_MS,
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', command],
      {
        shell: false,
        windowsHide: true,
        timeout,
      },
    )

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (data) => {
      stdout += data.toString()
    })
    child.stderr?.on('data', (data) => {
      stderr += data.toString()
    })

    child.on('error', (err) => {
      reject(new Error(`${label}: ${err.message}`))
    })

    child.on('close', (code) => {
      resolve({
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        code,
      })
    })
  })
}

export async function executeListProcesses(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filter = String(config.filter ?? '')

  let powerShellCommand = 'Get-Process | Select-Object Name,Id,CPU,WorkingSet64 | ConvertTo-Json -Compress'
  if (filter) {
    powerShellCommand = `Get-Process | Where-Object { $_.Name -like ${psQuote(`*${psEscapeWildcards(filter)}*`)} } | Select-Object Name,Id,CPU,WorkingSet64 | ConvertTo-Json -Compress`
  }

  const result = await runPowerShell(powerShellCommand, 'List processes failed')
  if (result.code !== 0) {
    throw new Error(
      `List processes failed with exit code ${result.code}: ${result.stderr || result.stdout}`,
    )
  }

  try {
    const parsed = JSON.parse(result.stdout)
    const processes: Array<Record<string, unknown>> = Array.isArray(parsed) ? parsed : [parsed]
    const sortBy = { cpu: 'CPU', memory: 'WorkingSet64' }[String(config.sortBy ?? '')]
    if (sortBy) processes.sort((a, b) => Number(b[sortBy] ?? 0) - Number(a[sortBy] ?? 0))
    return createResult(processes.slice(0, Number(config.maxResults) || undefined))
  } catch {
    return createResult(result.stdout)
  }
}

export async function executeKillProcess(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const match = String(config.match ?? '')
  const matchBy = String(config.matchBy ?? 'name')
  const force = Boolean(config.force ?? false)

  if (!match) throw new Error('Kill process failed: no process name or PID specified')

  const forceFlag = force ? ' -Force' : ''
  let powerShellCommand: string

  if (matchBy === 'pid') {
    if (!/^\d+$/.test(match)) {
      throw new Error(`Kill process failed: invalid PID "${match}"`)
    }
    powerShellCommand = `Stop-Process -Id ${match}${forceFlag} -ErrorAction Stop`
  } else {
    powerShellCommand = `Stop-Process -Name ${psQuote(psEscapeWildcards(match))}${forceFlag} -ErrorAction Stop`
  }

  const startedAt = Date.now()
  const result = await runPowerShell(powerShellCommand, 'Kill process failed')
  if (result.code !== 0) {
    throw new Error(`Kill process failed: ${result.stderr || result.stdout}`)
  }

  return createResult({
    ...shellMeta('kill-process', result.code, result.stdout, result.stderr, powerShellCommand, {
      startedAt,
    }),
    // Legacy fields retained for back-compat.
    killed: match,
    matchBy,
    force,
  })
}

export async function executeStartService(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const serviceName = String(config.serviceName ?? '')
  const action = String(config.action ?? 'start')

  if (!serviceName) throw new Error('Service action failed: no service name specified')

  const name = psQuote(psEscapeWildcards(serviceName))
  let powerShellCommand: string

  switch (action) {
    case 'stop':
      powerShellCommand = `Stop-Service -Name ${name} -Force -ErrorAction Stop`
      break
    case 'restart':
      powerShellCommand = `Restart-Service -Name ${name} -Force -ErrorAction Stop`
      break
    case 'start':
      powerShellCommand = `Start-Service -Name ${name} -ErrorAction Stop`
      break
    default:
      throw new Error(`Service action failed: unknown action "${action}"`)
  }

  const result = await runPowerShell(powerShellCommand, `Service ${action} failed`)
  if (result.code !== 0) {
    throw new Error(`Service ${action} failed for "${serviceName}": ${result.stderr || result.stdout}`)
  }

  return createResult({ serviceName, action, success: true })
}

/** Percent of the processor in use, measured over a quarter of a second. */
async function measureCpu(): Promise<number> {
  const read = () =>
    os.cpus().reduce(
      (sum, { times }) => ({
        idle: sum.idle + times.idle,
        total: sum.total + times.user + times.nice + times.sys + times.idle + times.irq,
      }),
      { idle: 0, total: 0 },
    )
  const before = read()
  await new Promise((done) => setTimeout(done, 250))
  const after = read()
  const total = after.total - before.total
  return total > 0 ? Math.round((1 - (after.idle - before.idle) / total) * 100) : 0
}

export async function executeSystemInfo(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const metric = String(config.metric ?? 'all')
  const info: Record<string, unknown> = {}

  if (metric === 'all' || metric === 'cpu') {
    info.cpus = os.cpus()
    info.cpuUsage = await measureCpu()
  }
  if (metric === 'all' || metric === 'memory') {
    const total = os.totalmem()
    const free = os.freemem()
    Object.assign(info, { totalMemory: total, freeMemory: free, memoryTotal: total, memoryUsed: total - free })
  }
  if (metric === 'all' || metric === 'disk') {
    const disk = await statfs(os.homedir())
    info.diskFree = disk.bavail * disk.bsize
  }
  if (metric === 'all' || metric === 'network') {
    info.networkInterfaces = os.networkInterfaces()
  }
  if (metric === 'all') {
    info.uptime = os.uptime()
    info.hostname = os.hostname()
    info.platform = os.platform()
    info.arch = os.arch()
  }

  return createResult(info)
}
