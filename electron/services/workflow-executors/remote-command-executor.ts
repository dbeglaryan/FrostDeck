import { spawn } from 'child_process'
import { stat } from 'fs/promises'
import {
  assertSafeWorkflowPath,
  assertSafeWorkflowUrl,
} from '../workflow-execution-guards'
import { shellMeta } from '../../utils/executor-meta'
import type { WorkflowExecutorResult } from './types'

const DEFAULT_NODE_TIMEOUT_MS = 30_000

type ProcessRunResult = {
  stdout: string
  stderr: string
  exitCode: number | null
  pid: number | undefined
}

function createResult(output: unknown): WorkflowExecutorResult {
  return { output, activeHandle: undefined }
}

function splitCommandString(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String)
  }

  if (typeof value !== 'string' || !value.trim()) {
    return []
  }

  const tokens = value.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? []
  return tokens.map((token) => token.replace(/^['"]|['"]$/g, ''))
}

function validateRemoteHost(
  protocol: 'ssh' | 'sftp' | 'ftp',
  host: string,
  port: number,
  label: string,
): string {
  const validated = new URL(
    assertSafeWorkflowUrl(`${protocol}://${host}:${port}/`, label, [`${protocol}:`]),
  )
  return validated.hostname
}

function runProcess(
  executable: string,
  args: string[],
  options: Parameters<typeof spawn>[2],
  label: string,
): Promise<ProcessRunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, options)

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
        exitCode: code,
        pid: child.pid,
      })
    })
  })
}

export async function executeRunCli(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const command = String(config.command ?? '')
  const cwd = config.cwd
    ? assertSafeWorkflowPath(String(config.cwd), 'CLI working directory')
    : undefined
  const timeout = Number(config.timeout ?? DEFAULT_NODE_TIMEOUT_MS)
  const useShell = config.shell === true

  if (!command) throw new Error('Run CLI failed: no command configured')

  const args = splitCommandString(config.args)
  const envRaw = config.env
  const env =
    typeof envRaw === 'object' && envRaw !== null
      ? {
          ...process.env,
          ...Object.fromEntries(
            Object.entries(envRaw as Record<string, unknown>).map(([key, value]) => [key, String(value)]),
          ),
        }
      : undefined

  const startTime = Date.now()
  const result = await runProcess(
    command,
    args,
    {
      cwd,
      env,
      shell: useShell,
      windowsHide: true,
      timeout,
    },
    `Run CLI failed for "${command}"`,
  )

  if (result.exitCode !== 0) {
    throw new Error(
      `Run CLI failed for "${command}" with exit code ${result.exitCode}: ${result.stderr || result.stdout}`,
    )
  }

  const fullCommand = [command, ...args].join(' ')
  return createResult({
    ...shellMeta('run-cli', result.exitCode, result.stdout, result.stderr, fullCommand, {
      startedAt: startTime,
    }),
    // Legacy fields — keep for back-compat with workflows referencing {{node.stdout}} etc.
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    duration: Date.now() - startTime,
    pid: result.pid,
  })
}

export async function executeDockerExec(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const action = String(config.action ?? 'run')
  const image = String(config.image ?? '')
  const detached = Boolean(config.detached ?? false)
  const flagArgs = splitCommandString(config.flags)
  const commandArgs = splitCommandString(config.command)

  const dockerArgs: string[] = []

  switch (action) {
    case 'run':
      if (!image) throw new Error('Docker exec failed: no image specified for docker run')
      dockerArgs.push('run')
      if (detached) dockerArgs.push('-d')
      dockerArgs.push(...flagArgs, image, ...commandArgs)
      break
    case 'build':
      dockerArgs.push('build')
      dockerArgs.push(...flagArgs, ...commandArgs)
      break
    case 'compose':
      dockerArgs.push('compose')
      dockerArgs.push(...flagArgs, ...commandArgs)
      break
    case 'stop':
      if (commandArgs.length === 0) {
        throw new Error('Docker exec failed: no container specified for docker stop')
      }
      dockerArgs.push('stop')
      dockerArgs.push(...flagArgs, ...commandArgs)
      break
    case 'rm':
      if (commandArgs.length === 0) {
        throw new Error('Docker exec failed: no container specified for docker rm')
      }
      dockerArgs.push('rm')
      dockerArgs.push(...flagArgs, ...commandArgs)
      break
    case 'exec':
      if (commandArgs.length === 0) {
        throw new Error('Docker exec failed: no container/command specified for docker exec')
      }
      dockerArgs.push('exec')
      dockerArgs.push(...flagArgs, ...commandArgs)
      break
    case 'pull':
      if (!image) throw new Error('Docker exec failed: no image specified for docker pull')
      dockerArgs.push('pull')
      dockerArgs.push(...flagArgs, image)
      break
    default:
      dockerArgs.push(action)
      if (image) dockerArgs.push(...flagArgs, image, ...commandArgs)
      else dockerArgs.push(...flagArgs, ...commandArgs)
      break
  }

  const dockerStartedAt = Date.now()
  const result = await runProcess(
    'docker',
    dockerArgs,
    {
      shell: false,
      windowsHide: true,
      timeout: DEFAULT_NODE_TIMEOUT_MS,
    },
    `Docker exec failed (${action})`,
  )

  if (result.exitCode !== 0) {
    throw new Error(
      `Docker exec failed (${action}) with exit code ${result.exitCode}: ${result.stderr || result.stdout}`,
    )
  }

  const fullCommand = ['docker', ...dockerArgs].join(' ')
  return createResult({
    ...shellMeta('docker-exec', result.exitCode, result.stdout, result.stderr, fullCommand, {
      startedAt: dockerStartedAt,
    }),
    // Legacy fields retained for back-compat.
    output: result.stdout,
    containerId: detached && action === 'run' ? result.stdout.slice(0, 12) : undefined,
    exitCode: result.exitCode,
  })
}

export async function executeSshExec(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const host = String(config.host ?? '')
  const port = Number(config.port ?? 22)
  const username = String(config.username ?? '')
  const authMethod = String(config.authMethod ?? 'key')
  const keyPath = String(config.keyPath ?? '')
  const command = String(config.command ?? '')

  if (!host) throw new Error('SSH exec failed: no host configured')
  if (!username) throw new Error('SSH exec failed: no username configured')
  if (!command) throw new Error('SSH exec failed: no command configured')

  const safeHost = validateRemoteHost('ssh', host, port, 'SSH host')
  const sshArgs: string[] = ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'BatchMode=yes']

  if (port !== 22) {
    sshArgs.push('-p', String(port))
  }

  if (authMethod === 'key' && keyPath) {
    sshArgs.push('-i', assertSafeWorkflowPath(keyPath, 'SSH key path'))
  }

  sshArgs.push(`${username}@${safeHost}`, command)

  const sshStartedAt = Date.now()
  const result = await runProcess(
    'ssh',
    sshArgs,
    {
      shell: false,
      windowsHide: true,
      timeout: DEFAULT_NODE_TIMEOUT_MS,
    },
    'SSH exec failed',
  )

  if (result.exitCode !== 0) {
    throw new Error(
      `SSH exec failed with exit code ${result.exitCode}: ${result.stderr || result.stdout}`,
    )
  }

  const fullCommand = ['ssh', ...sshArgs].join(' ')
  return createResult({
    ...shellMeta('ssh-exec', result.exitCode, result.stdout, result.stderr, fullCommand, {
      startedAt: sshStartedAt,
    }),
    // Legacy fields retained for back-compat.
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
  })
}

export async function executeFtpTransfer(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const protocol = String(config.protocol ?? 'sftp')
  const host = String(config.host ?? '')
  const port = Number(config.port ?? (protocol === 'ftp' ? 21 : 22))
  const username = String(config.username ?? '')
  const remotePath = String(config.remotePath ?? '')
  const localPath = String(config.localPath ?? '')
  const direction = String(config.direction ?? 'download')

  if (!host) throw new Error('FTP transfer failed: no host configured')
  if (!remotePath) throw new Error('FTP transfer failed: no remote path configured')
  if (!localPath) throw new Error('FTP transfer failed: no local path configured')
  if (direction !== 'upload' && direction !== 'download') {
    throw new Error(`FTP transfer failed: unknown direction "${direction}"`)
  }

  const safeLocalPath = assertSafeWorkflowPath(localPath, 'FTP local path')

  let executable: string
  let args: string[]

  if (protocol === 'sftp') {
    const safeHost = validateRemoteHost('sftp', host, port, 'SFTP host')
    const userHost = username ? `${username}@${safeHost}` : safeHost
    executable = 'scp'
    args = []
    if (port !== 22) {
      args.push('-P', String(port))
    }

    if (direction === 'upload') {
      args.push(safeLocalPath, `${userHost}:${remotePath}`)
    } else {
      args.push(`${userHost}:${remotePath}`, safeLocalPath)
    }
  } else if (protocol === 'ftp') {
    const baseUrl = new URL(
      assertSafeWorkflowUrl(`ftp://${host}:${port}/`, 'FTP host', ['ftp:']),
    )
    const ftpUrl = new URL(
      remotePath.startsWith('/') ? remotePath : `/${remotePath}`,
      baseUrl,
    ).toString()

    executable = 'curl'
    args = []
    if (username) {
      args.push('-u', username)
    }

    if (direction === 'upload') {
      args.push('-T', safeLocalPath, ftpUrl)
    } else {
      args.push('-o', safeLocalPath, ftpUrl)
    }
  } else {
    throw new Error(`FTP transfer failed: unsupported protocol "${protocol}"`)
  }

  const result = await runProcess(
    executable,
    args,
    {
      shell: false,
      windowsHide: true,
      timeout: DEFAULT_NODE_TIMEOUT_MS,
    },
    'FTP transfer failed',
  )

  if (result.exitCode !== 0) {
    throw new Error(
      `FTP transfer failed with exit code ${result.exitCode}: ${result.stderr || result.stdout}`,
    )
  }

  let bytesTransferred = 0
  try {
    const fileStat = await stat(safeLocalPath)
    bytesTransferred = fileStat.size
  } catch {
    // Ignore stat failures for remote or ephemeral paths.
  }

  return createResult({
    success: true,
    bytesTransferred,
    remotePath,
    localPath: safeLocalPath,
  })
}
