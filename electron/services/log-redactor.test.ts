import { describe, it, expect } from 'vitest'
import { redactSecrets, redactValue, installLogRedactor } from './log-redactor'

describe('redactSecrets', () => {
  it('redacts Bearer tokens', () => {
    const input = 'Authorization: Bearer sk-1234abcdef5678XYZ'
    expect(redactSecrets(input)).not.toContain('sk-1234abcdef5678XYZ')
  })

  it('redacts OpenAI keys', () => {
    const input = 'Error calling https://api.openai.com with key sk-abcdefghij1234567890'
    expect(redactSecrets(input)).not.toContain('sk-abcdefghij1234567890')
    expect(redactSecrets(input)).toContain('***REDACTED***')
  })

  it('redacts keys with dashes, and the second word of an Authorization header', () => {
    expect(redactSecrets('sk-proj-abc_defg-hijklmnop-qrstuv')).not.toMatch(/abc|qrstuv/)
    expect(redactSecrets('Authorization: Basic dXNlcjpwYXNz')).not.toContain('dXNlcjpwYXNz')
  })

  it('redacts OpenAI project keys', () => {
    const input = 'apiKey=sk-proj-abcdefghijklmnopqrstuvwxyz1234567890'
    expect(redactSecrets(input)).not.toContain('sk-proj-')
  })

  it('redacts Anthropic keys', () => {
    const input = 'sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef1234'
    expect(redactSecrets(input)).toContain('***REDACTED***')
  })

  it('redacts GitHub tokens', () => {
    const token = 'ghp_' + 'a'.repeat(36)
    expect(redactSecrets(`token=${token}`)).not.toContain(token)
  })

  it('redacts Slack tokens', () => {
    const token = 'xoxb-12345678-12345678-ABCDEFGHIJKLMNOP'
    expect(redactSecrets(token)).not.toContain('xoxb-')
  })

  it('redacts AWS keys', () => {
    expect(redactSecrets('AKIAIOSFODNN7EXAMPLE')).not.toContain('AKIAIOSFODNN7EXAMPLE')
  })

  it('redacts Stripe keys', () => {
    const liveKey = 'sk_live_' + 'a'.repeat(24)
    const testKey = 'sk_test_' + 'b'.repeat(24)
    expect(redactSecrets(liveKey)).not.toContain('sk_live_')
    expect(redactSecrets(testKey)).not.toContain('sk_test_')
  })

  it('redacts JSON-style apiKey fields', () => {
    const input = '{"apiKey": "my-secret-api-key-12345"}'
    expect(redactSecrets(input)).not.toContain('my-secret-api-key-12345')
  })

  it('redacts JSON-style password fields', () => {
    const input = '{"password": "supersecretpassword"}'
    expect(redactSecrets(input)).not.toContain('supersecretpassword')
  })

  it('redacts query-string secrets', () => {
    const input = 'https://api.example.com/data?api_key=hunter2abcdef&limit=10'
    expect(redactSecrets(input)).not.toContain('hunter2abcdef')
  })

  it('does not mangle non-secret strings', () => {
    const input = 'Executing node: "http-1" (http-request)'
    expect(redactSecrets(input)).toBe(input)
  })

  it('returns non-string input unchanged', () => {
    // @ts-expect-error testing JS runtime behavior
    expect(redactSecrets(null)).toBe(null)
    // @ts-expect-error testing JS runtime behavior
    expect(redactSecrets(42)).toBe(42)
  })
})

describe('redactValue', () => {
  it('redacts Error messages', () => {
    const err = new Error('Auth failed with token sk-abcdefghij1234567890XY')
    const redacted = redactValue(err) as Error
    expect(redacted).toBeInstanceOf(Error)
    expect(redacted.message).not.toContain('sk-abcdefghij1234567890XY')
  })

  it('passes through non-string non-Error values unchanged', () => {
    const obj = { foo: 'bar' }
    expect(redactValue(obj)).toBe(obj)
    expect(redactValue(123)).toBe(123)
  })
})

// Integration test: the redactor transform must match electron-log 5.x's
// contract — given `{ data: [...] }` in the context, it must return the
// new `data` array (not the whole message object). Returning an object
// breaks downstream transforms like `addTemplateColors` / `removeStyles`.
describe('installLogRedactor', () => {
  function makeFakeLogger() {
    return {
      transports: {
        console: { level: 'debug' as const, transforms: [] as Array<(ctx: unknown) => unknown> },
        file:    { level: 'info'  as const, transforms: [] as Array<(ctx: unknown) => unknown> },
      },
    }
  }

  it('installs a transform on every active transport', () => {
    const logger = makeFakeLogger()
    installLogRedactor(logger)
    expect(logger.transports.console.transforms.length).toBe(1)
    expect(logger.transports.file.transforms.length).toBe(1)
  })

  it('returns a redacted array (matching electron-log 5.x transform signature)', () => {
    const logger = makeFakeLogger()
    installLogRedactor(logger)
    const transform = logger.transports.console.transforms[0] as (ctx: unknown) => unknown
    const result = transform({
      data: ['Authorization: Bearer sk-AbCdEfGhIjKlMnOpQrStUvWxYz'],
      logger: {},
      message: {},
      transport: {},
    })
    // Must be an array — returning an object breaks addTemplateColors.
    expect(Array.isArray(result)).toBe(true)
    expect((result as unknown[])[0]).not.toContain('sk-AbCdEfGhIjKlMnOpQrStUvWxYz')
  })

  it('leaves non-string log arguments untouched', () => {
    const logger = makeFakeLogger()
    installLogRedactor(logger)
    const transform = logger.transports.file.transforms[0] as (ctx: unknown) => unknown
    const err = new Error('clean message')
    const obj = { a: 1 }
    const result = transform({
      data: ['tag', 42, obj, err],
      logger: {},
      message: {},
      transport: {},
    }) as unknown[]
    expect(result[0]).toBe('tag')
    expect(result[1]).toBe(42)
    expect(result[2]).toBe(obj)          // object passes through
    expect(result[3]).toBeInstanceOf(Error) // Error stays an Error
  })

  it('skips transports whose level is disabled (level: false)', () => {
    const logger = {
      transports: {
        console: { level: false as const, transforms: [] as Array<(ctx: unknown) => unknown> },
        file:    { level: 'info' as const, transforms: [] as Array<(ctx: unknown) => unknown> },
      },
    }
    installLogRedactor(logger)
    expect(logger.transports.console.transforms.length).toBe(0)
    expect(logger.transports.file.transforms.length).toBe(1)
  })
})
