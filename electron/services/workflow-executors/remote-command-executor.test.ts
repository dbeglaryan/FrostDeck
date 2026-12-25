import { EventEmitter } from 'events'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { spawnMock } = vi.hoisted(() => ({
  spawnMock: vi.fn(),
}))

vi.mock('child_process', () => ({
  spawn: spawnMock,
}))

import {
  executeDockerExec,
  executeFtpTransfer,
  executeRunCli,
  executeSshExec,
} from './remote-command-executor'

type MockChildProcess = EventEmitter & {
  stdout: EventEmitter
  stderr: EventEmitter
  pid: number
}

let tempDir: string | undefined

function queueSpawnResult(result: {
  stdout?: string
  stderr?: string
  exitCode?: number | null
  pid?: number
  error?: Error
}): void {
  spawnMock.mockImplementationOnce(() => {
    const child = new EventEmitter() as MockChildProcess
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.pid = result.pid ?? 4321

    queueMicrotask(() => {
      if (result.stdout) {
        child.stdout.emit('data', Buffer.from(result.stdout))
      }
      if (result.stderr) {
        child.stderr.emit('data', Buffer.from(result.stderr))
      }

      if (result.error) {
        child.emit('error', result.error)
      } else {
        child.emit('close', result.exitCode ?? 0)
      }
    })

    return child
  })
}

async function makeTempDir(): Promise<string> {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'frostdeck-remote-command-executor-'))
  return tempDir
}

beforeEach(() => {
  spawnMock.mockReset()
})

afterEach(async () => {
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true })
    tempDir = undefined
  }
})

describe('remote command executor', () => {
  it('runs CLI commands with parsed args and shell disabled by default', async () => {
    const dir = await makeTempDir()
    queueSpawnResult({ stdout: 'done\n', stderr: 'warn\n', exitCode: 0, pid: 9001 })

    const result = await executeRunCli({
      command: 'node',
      args: '--msg "hello world" --count 2',
      cwd: dir,
    })

    expect(spawnMock).toHaveBeenCalledWith(
      'node',
      ['--msg', 'hello world', '--count', '2'],
      expect.objectContaining({
        cwd: dir,
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toMatchObject({
      stdout: 'done',
      stderr: 'warn',
      exitCode: 0,
      pid: 9001,
      duration: expect.any(Number),
    })
  })

  it('runs docker without shell-string assembly', async () => {
    queueSpawnResult({ stdout: '1234567890abcdef\n', exitCode: 0 })

    const result = await executeDockerExec({
      action: 'run',
      image: 'node:20',
      flags: '--rm --env NODE_ENV=test',
      command: 'echo hello',
      detached: true,
    })

    expect(spawnMock).toHaveBeenCalledWith(
      'docker',
      ['run', '-d', '--rm', '--env', 'NODE_ENV=test', 'node:20', 'echo', 'hello'],
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toMatchObject({
      output: '1234567890abcdef',
      containerId: '1234567890ab',
      exitCode: 0,
      stdoutLines: ['1234567890abcdef'],
      stderrLines: [],
      command: expect.stringContaining('docker run'),
      durationMs: expect.any(Number),
      resolvedSource: 'docker-exec',
    })
  })

  it('guards SSH hosts and key paths before spawn', async () => {
    const dir = await makeTempDir()
    const keyPath = path.join(dir, 'id_ed25519')
    await writeFile(keyPath, 'private-key', 'utf-8')
    queueSpawnResult({ stdout: 'up 1 day\n', exitCode: 0 })

    const result = await executeSshExec({
      host: 'example.com',
      port: 2222,
      username: 'dan',
      authMethod: 'key',
      keyPath,
      command: 'uptime',
    })

    expect(spawnMock).toHaveBeenCalledWith(
      'ssh',
      [
        '-o',
        'StrictHostKeyChecking=accept-new',
        '-o',
        'BatchMode=yes',
        '-p',
        '2222',
        '-i',
        keyPath,
        'dan@example.com',
        'uptime',
      ],
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toMatchObject({
      stdout: 'up 1 day',
      stderr: '',
      exitCode: 0,
      stdoutLines: ['up 1 day'],
      stderrLines: [],
      command: expect.stringContaining('ssh'),
      durationMs: expect.any(Number),
      resolvedSource: 'ssh-exec',
    })

    await expect(
      executeSshExec({
        host: '169.254.169.254',
        username: 'dan',
        command: 'uptime',
      }),
    ).rejects.toThrow(/blocked metadata host/)
    expect(spawnMock).toHaveBeenCalledTimes(1)
  })

  it('transfers files through scp argument arrays and reports bytes', async () => {
    const dir = await makeTempDir()
    const localPath = path.join(dir, 'payload.txt')
    await writeFile(localPath, 'payload', 'utf-8')
    queueSpawnResult({ exitCode: 0 })

    const result = await executeFtpTransfer({
      protocol: 'sftp',
      host: 'example.com',
      port: 2222,
      username: 'dan',
      remotePath: '/remote/payload.txt',
      localPath,
      direction: 'upload',
    })

    expect(spawnMock).toHaveBeenCalledWith(
      'scp',
      ['-P', '2222', localPath, 'dan@example.com:/remote/payload.txt'],
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toEqual({
      success: true,
      bytesTransferred: 7,
      remotePath: '/remote/payload.txt',
      localPath,
    })
  })
})
