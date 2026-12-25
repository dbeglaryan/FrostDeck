import { EventEmitter } from 'events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { spawnMock } = vi.hoisted(() => ({
  spawnMock: vi.fn(),
}))

vi.mock('../input-simulator', () => ({ resolveCoords: (x: number, y: number) => ({ x, y }) }))

vi.mock('child_process', () => ({
  spawn: spawnMock,
}))

import {
  executeClickHold,
  executeDragDrop,
  executeHotkey,
  executeMouseAction,
  executeRunMacro,
  executeScroll,
} from './input-automation-executor'

type MockChildProcess = EventEmitter & {
  stdout: EventEmitter
  stderr: EventEmitter
}

function queueSpawnResult(result: { exitCode?: number | null; error?: Error }): void {
  spawnMock.mockImplementationOnce(() => {
    const child = new EventEmitter() as MockChildProcess
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()

    queueMicrotask(() => {
      if (result.error) {
        child.emit('error', result.error)
      } else {
        child.emit('close', result.exitCode ?? 0)
      }
    })

    return child
  })
}

function createInputSimulator() {
  return {
    mouseClick: vi.fn().mockResolvedValue(undefined),
    mouseMove: vi.fn().mockResolvedValue(undefined),
    mouseScroll: vi.fn().mockResolvedValue(undefined),
    typeText: vi.fn().mockResolvedValue(undefined),
    sendKeys: vi.fn().mockResolvedValue(undefined),
  }
}

beforeEach(() => {
  spawnMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('input automation executor', () => {
  it('executes click actions through the input simulator', async () => {
    const inputSimulator = createInputSimulator()

    const result = await executeMouseAction(
      'click',
      { x: 10, y: 20, button: 'right', clicks: 2 },
      { inputSimulator },
    )

    expect(inputSimulator.mouseClick).toHaveBeenCalledWith(10, 20, 'right', 2)
    expect(result.output).toEqual({ action: 'click', x: 10, y: 20 })
  })

  it('normalizes missing simulator errors for keyboard and hotkey actions', async () => {
    const inputSimulator = createInputSimulator()
    inputSimulator.sendKeys.mockRejectedValueOnce(new Error('MODULE_NOT_FOUND: input simulator'))

    await expect(
      executeHotkey({ keys: 'ctrl+s' }, { inputSimulator }),
    ).rejects.toThrow(/could not find input-simulator module/)
  })

  it('executes drag-drop and click-hold through powershell scripts', async () => {
    const inputSimulator = createInputSimulator()
    queueSpawnResult({ exitCode: 0 })
    queueSpawnResult({ exitCode: 0 })

    const dragResult = await executeDragDrop(
      { fromX: 1, fromY: 2, toX: 10, toY: 20, duration: 320 },
      { inputSimulator },
    )
    const holdResult = await executeClickHold(
      { x: 11, y: 22, button: 'middle', holdMs: 400 },
      { inputSimulator },
    )

    expect(inputSimulator.mouseMove).toHaveBeenCalledWith(1, 2, 0)
    expect(spawnMock).toHaveBeenNthCalledWith(
      1,
      'powershell',
      expect.arrayContaining(['-NoProfile', '-NonInteractive', '-Command']),
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 10320,
      }),
    )
    expect(spawnMock).toHaveBeenNthCalledWith(
      2,
      'powershell',
      expect.arrayContaining(['-NoProfile', '-NonInteractive', '-Command']),
      expect.objectContaining({
        shell: false,
        windowsHide: true,
        timeout: 10400,
      }),
    )
    expect(dragResult.output).toEqual({
      action: 'drag-drop',
      fromX: 1,
      fromY: 2,
      toX: 10,
      toY: 20,
      duration: 320,
    })
    expect(holdResult.output).toEqual({
      action: 'click-hold',
      x: 11,
      y: 22,
      button: 'middle',
      holdMs: 400,
    })
  })

  it('replays macro events through the simulator and honors repeats', async () => {
    const inputSimulator = createInputSimulator()
    vi.useFakeTimers()

    const macroPromise = executeRunMacro(
      {
        macroId: 'macro-1',
        speed: 2,
        repeatCount: 2,
        delayBetweenRepeats: 30,
      },
      {
        inputSimulator,
        getMacroById: () => ({
          name: 'Demo Macro',
          eventsJson: JSON.stringify([
            { type: 'click', timestamp: 0, data: { x: 10, y: 20, button: 'left' } },
            { type: 'type-text', timestamp: 20, data: { text: 'abc' } },
            { type: 'scroll', timestamp: 40, data: { direction: 'up', amount: 2 } },
          ]),
        }),
        isAborted: () => false,
      },
    )

    await vi.runAllTimersAsync()
    const result = await macroPromise

    expect(inputSimulator.mouseClick).toHaveBeenCalledTimes(2)
    expect(inputSimulator.typeText).toHaveBeenCalledWith('abc', 15)
    expect(inputSimulator.mouseScroll).toHaveBeenCalledWith('up', 2)
    expect(result.output).toMatchObject({
      success: true,
      macroName: 'Demo Macro',
      iterations: 2,
    })

    vi.useRealTimers()
  })

  it('executes scroll through the simulator', async () => {
    const inputSimulator = createInputSimulator()

    const result = await executeScroll({ direction: 'left', amount: 5 }, { inputSimulator })

    expect(inputSimulator.mouseScroll).toHaveBeenCalledWith('left', 5)
    expect(result.output).toEqual({ action: 'scroll', direction: 'left', amount: 5 })
  })
})
