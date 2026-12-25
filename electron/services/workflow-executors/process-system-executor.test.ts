import { EventEmitter } from 'events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { spawnMock, osMocks } = vi.hoisted(() => ({
  spawnMock: vi.fn(),
  osMocks: {
    cpus: vi.fn(() => [{ model: 'Test CPU', speed: 3200, times: { user: 1, nice: 0, sys: 1, idle: 10, irq: 0 } }]),
    totalmem: vi.fn(() => 1024),
    freemem: vi.fn(() => 256),
    networkInterfaces: vi.fn(() => ({ Ethernet: [{ address: '10.0.0.5', family: 'IPv4' }] })),
    uptime: vi.fn(() => 3600),
    hostname: vi.fn(() => 'frostdeck-host'),
    platform: vi.fn(() => 'win32'),
    arch: vi.fn(() => 'x64'),
  },
}))

vi.mock('child_process', () => ({
  spawn: spawnMock,
}))

vi.mock('os', () => osMocks)

import {
  executeKillProcess,
  executeListProcesses,
  executeStartService,
  executeSystemInfo,
} from './process-system-executor'

type MockChildProcess = EventEmitter & {
  stdout: EventEmitter
  stderr: EventEmitter
}

function queueSpawnResult(result: {
  stdout?: string
  stderr?: string
  exitCode?: number | null
  error?: Error
}): void {
  spawnMock.mockImplementationOnce(() => {
    const child = new EventEmitter() as MockChildProcess
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()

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

beforeEach(() => {
  spawnMock.mockReset()
  Object.values(osMocks).forEach((mockFn) => mockFn.mockClear())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('process/system executor', () => {
  it('lists processes and parses json output', async () => {
    queueSpawnResult({
      stdout: '[{"Name":"node","Id":1234,"CPU":1.2,"WorkingSet64":4096}]',
    })

    const result = await executeListProcesses({ filter: 'node' })

    expect(spawnMock).toHaveBeenCalledWith(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Get-Process | Where-Object { $_.Name -like '*node*' } | Select-Object Name,Id,CPU,WorkingSet64 | ConvertTo-Json -Compress",
      ],
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toEqual([
      { Name: 'node', Id: 1234, CPU: 1.2, WorkingSet64: 4096 },
    ])
  })

  it('kills processes by pid with validated numeric ids', async () => {
    queueSpawnResult({ stdout: '', exitCode: 0 })

    const result = await executeKillProcess({
      match: '4321',
      matchBy: 'pid',
      force: true,
    })

    expect(spawnMock).toHaveBeenCalledWith(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Stop-Process -Id 4321 -Force -ErrorAction Stop',
      ],
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toMatchObject({
      killed: '4321',
      matchBy: 'pid',
      force: true,
      exitCode: 0,
      stdoutLines: [],
      stderrLines: [],
      command: 'Stop-Process -Id 4321 -Force -ErrorAction Stop',
      durationMs: expect.any(Number),
      resolvedSource: 'kill-process',
    })

    await expect(
      executeKillProcess({ match: '12; Remove-Item', matchBy: 'pid' }),
    ).rejects.toThrow(/invalid PID/)
    expect(spawnMock).toHaveBeenCalledTimes(1)
  })

  it('starts and restarts services with escaped single-quoted names', async () => {
    queueSpawnResult({ exitCode: 0 })

    const result = await executeStartService({
      serviceName: "FrostDeck's Agent",
      action: 'restart',
    })

    expect(spawnMock).toHaveBeenCalledWith(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Restart-Service -Name 'FrostDeck''s Agent' -Force -ErrorAction Stop",
      ],
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 30000,
      }),
    )
    expect(result.output).toEqual({
      serviceName: "FrostDeck's Agent",
      action: 'restart',
      success: true,
    })
  })

  it('returns scoped system metrics', async () => {
    const result = await executeSystemInfo({ metric: 'memory' })

    expect(result.output).toMatchObject({
      totalMemory: 1024,
      freeMemory: 256,
    })
    expect(osMocks.totalmem).toHaveBeenCalledTimes(1)
    expect(osMocks.freemem).toHaveBeenCalledTimes(1)
    expect(osMocks.cpus).not.toHaveBeenCalled()
    expect(osMocks.networkInterfaces).not.toHaveBeenCalled()
  })
})
