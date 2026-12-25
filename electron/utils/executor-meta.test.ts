import { describe, it, expect } from 'vitest'
import {
  withMeta,
  shellMeta,
  httpMeta,
  windowMeta,
  fileMeta,
  splitLines,
} from './executor-meta'

describe('withMeta', () => {
  it('adds durationMs reflecting real elapsed time', async () => {
    const out = await withMeta('test-source', async () => {
      await new Promise((r) => setTimeout(r, 30))
      return { ok: true }
    })
    expect(out.ok).toBe(true)
    expect(out._meta.resolvedSource).toBe('test-source')
    // Generous tolerance: slow CI can easily run 50ms long.
    expect(out._meta.durationMs).toBeGreaterThanOrEqual(25)
    expect(out._meta.durationMs).toBeLessThan(1000)
  })

  it('supports synchronous functions', async () => {
    const out = await withMeta('sync', () => ({ value: 42 }))
    expect(out.value).toBe(42)
    expect(out._meta.resolvedSource).toBe('sync')
    expect(Array.isArray(out._meta.warnings)).toBe(true)
  })

  it('propagates thrown errors without swallowing', async () => {
    await expect(
      withMeta('boom', async () => {
        throw new Error('kaboom')
      }),
    ).rejects.toThrow('kaboom')
  })

  it('wraps non-object return values under value', async () => {
    const out = await withMeta('num', () => 7)
    expect(out).toMatchObject({ value: 7 })
    expect(out._meta.resolvedSource).toBe('num')
  })

  it('applies extraMeta warnings', async () => {
    const out = await withMeta('src', () => ({}), { warnings: ['heads up'] })
    expect(out._meta.warnings).toEqual(['heads up'])
  })
})

describe('splitLines', () => {
  it('splits on LF', () => {
    expect(splitLines('a\nb\nc')).toEqual(['a', 'b', 'c'])
  })

  it('splits on CRLF', () => {
    expect(splitLines('a\r\nb\r\nc')).toEqual(['a', 'b', 'c'])
  })

  it('drops a single trailing newline but preserves empty middles', () => {
    expect(splitLines('a\n\nb\n')).toEqual(['a', '', 'b'])
  })

  it('returns [] for empty / null / undefined', () => {
    expect(splitLines('')).toEqual([])
    expect(splitLines(null)).toEqual([])
    expect(splitLines(undefined)).toEqual([])
  })
})

describe('shellMeta', () => {
  it('splits stdout and stderr into lines', () => {
    const meta = shellMeta('sh', 0, 'hello\nworld\n', 'warn\n', 'echo hi', {})
    expect(meta.stdoutLines).toEqual(['hello', 'world'])
    expect(meta.stderrLines).toEqual(['warn'])
    expect(meta.exitCode).toBe(0)
    expect(meta.command).toBe('echo hi')
  })

  it('handles CRLF line endings', () => {
    const meta = shellMeta('sh', 0, 'a\r\nb\r\n', '', 'cmd')
    expect(meta.stdoutLines).toEqual(['a', 'b'])
  })

  it('handles null exit code with signal (SIGTERM)', () => {
    const meta = shellMeta('sh', null, '', 'terminated', 'long-cmd', {
      signalReceived: 'SIGTERM',
    })
    expect(meta.exitCode).toBeNull()
    expect(meta.signalReceived).toBe('SIGTERM')
    expect(meta.stderrLines).toEqual(['terminated'])
  })

  it('computes durationMs from startedAt', () => {
    const startedAt = Date.now() - 50
    const meta = shellMeta('sh', 0, '', '', 'cmd', { startedAt })
    expect(meta.durationMs).toBeGreaterThanOrEqual(45)
  })

  it('defaults durationMs to 0 when no startedAt is provided', () => {
    const meta = shellMeta('sh', 0, '', '', 'cmd')
    expect(meta.durationMs).toBe(0)
  })
})

describe('httpMeta', () => {
  it('carries status, url, and cookies', () => {
    const meta = httpMeta('http', 200, 123, 'https://a.example.com/x', [
      { name: 'session', value: 'abc', domain: 'a.example.com' },
    ])
    expect(meta.status).toBe(200)
    expect(meta.responseTimeMs).toBe(123)
    expect(meta.finalUrl).toBe('https://a.example.com/x')
    expect(meta.cookies).toHaveLength(1)
    expect(meta.durationMs).toBe(123)
  })

  it('propagates contentType when supplied', () => {
    const meta = httpMeta('http', 200, 10, 'https://x', [], {
      contentType: 'application/json',
    })
    expect(meta.contentType).toBe('application/json')
  })
})

describe('windowMeta', () => {
  it('includes only supplied fields', () => {
    const meta = windowMeta('win', {
      pid: 42,
      processName: 'notepad.exe',
      isMaximized: true,
    })
    expect(meta.pid).toBe(42)
    expect(meta.processName).toBe('notepad.exe')
    expect(meta.isMaximized).toBe(true)
    expect(meta.bounds).toBeUndefined()
    expect(meta.isMinimized).toBeUndefined()
  })
})

describe('fileMeta', () => {
  it('records path and optional size/mime', () => {
    const meta = fileMeta('file', '/tmp/x.txt', {
      size: 100,
      mimeType: 'text/plain',
      overwritten: true,
    })
    expect(meta.path).toBe('/tmp/x.txt')
    expect(meta.size).toBe(100)
    expect(meta.mimeType).toBe('text/plain')
    expect(meta.overwritten).toBe(true)
    expect(meta.mtime).toBeUndefined()
  })
})
