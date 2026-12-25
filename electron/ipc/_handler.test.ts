import { describe, expect, it, vi, beforeEach } from 'vitest'

// Capture the wrapped listeners ipcMain.handle registers so we can invoke them
// with synthetic events.
const registered = new Map<string, (...args: unknown[]) => unknown>()

vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, listener: (...args: unknown[]) => unknown) => {
      registered.set(channel, listener)
    }),
  },
}))

import { defineTrustedHandler } from './_handler'

const trustedEvent = { senderFrame: { url: 'file:///app/index.html' } }
const localhostEvent = { senderFrame: { url: 'http://localhost:5173/' } }
const untrustedEvent = { senderFrame: { url: 'https://evil.example.com/' } }
const noFrameEvent = {}

describe('defineTrustedHandler', () => {
  beforeEach(() => registered.clear())

  it('runs the handler for a trusted file:// sender and passes args through', () => {
    const inner = vi.fn(() => 'ok')
    defineTrustedHandler('demo:channel', (_event, ...args) => inner(...args))

    const listener = registered.get('demo:channel')!
    const result = listener(trustedEvent, 'a', 42)

    expect(result).toBe('ok')
    expect(inner).toHaveBeenCalledWith('a', 42)
  })

  it('runs the handler for a trusted http://localhost sender', () => {
    const inner = vi.fn(() => 'ok')
    defineTrustedHandler('demo:channel', () => inner())

    const listener = registered.get('demo:channel')!
    expect(listener(localhostEvent)).toBe('ok')
    expect(inner).toHaveBeenCalledOnce()
  })

  it('throws and never calls the handler for a remote (untrusted) sender', () => {
    const inner = vi.fn()
    defineTrustedHandler('demo:channel', () => inner())

    const listener = registered.get('demo:channel')!
    expect(() => listener(untrustedEvent)).toThrow(/Untrusted sender/)
    expect(inner).not.toHaveBeenCalled()
  })

  it('throws when the event has no sender frame', () => {
    const inner = vi.fn()
    defineTrustedHandler('demo:channel', () => inner())

    const listener = registered.get('demo:channel')!
    expect(() => listener(noFrameEvent)).toThrow(/Untrusted sender/)
    expect(inner).not.toHaveBeenCalled()
  })
})
